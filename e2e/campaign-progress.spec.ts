import {expect,test,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {entity as templateEntity} from '../src/core/project';
import {meshToGlb} from '../src/core/glbExport';
import type {Project,Entity} from '../src/core/project';

function entity(id:string,kind:Entity['kind'],role:Entity['role'],position:Entity['position']):Entity{
 return {id,name:id,kind,role,position,rotation:[0,0,0],scale:[1,1,1],color:'#6088bb'};
}
const fixture:Project={
 version:1,name:'Campaign milestone test',sceneId:'landing',sceneName:'Landing',sceneOrder:['landing','final'],
 entities:[entity('First ground','ground','decoration',[0,0,0]),entity('First player','box','player',[0,.6,0])],
 logic:{autoWin:false,rules:[{id:'advance',event:'start',minScore:0,action:{kind:'win'}}]},
 levels:[{id:'final',name:'Final hill',entities:[
  entity('Final ground','ground','decoration',[0,0,0]),entity('Final player','box','player',[0,.6,0]),entity('Finish','box','goal',[2,.6,0])
 ]}]
};
async function save(page:Page){
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Save progress',exact:true}).click();
 const file=await pending;
 expect(file.suggestedFilename()).toBe('game-studio-progress.json');
 return JSON.parse(await readFile((await file.path())!,'utf8'));
}
async function load(page:Page,data:object){
 await page.getByLabel('Load progress').setInputFiles({name:'progress.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
}

test('offline campaign restores completed history without starting the final replay won',async({page},info)=>{
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'milestone-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('completion-test.html');
 await copyFile((await (await pending).path())!,path);
 await page.goto(pathToFileURL(path).href);

 const hud=page.locator('#hud'),notice=page.locator('#progress-notice');
 await expect(hud).toContainText('Landing');
 await page.getByRole('button',{name:'Next level',exact:true}).click();
 await expect(hud).toContainText('Final hill');
 await expect(hud).not.toContainText('Game complete!');
 const started=await save(page);
 expect(started).toMatchObject({version:2,levelId:'final',completed:false});

 await page.reload();await expect(hud).toContainText('Landing');
 await load(page,{format:started.format,version:1,fingerprint:started.fingerprint,levelId:started.levelId});
 await expect(notice).toHaveText('Loaded level: Final hill');
 await expect(hud).not.toContainText('Game complete!');
 await expect(page.locator('#game')).toBeFocused();
 await page.keyboard.down('d');
 try{await expect(hud).toContainText('Game complete!',{timeout:15000});}
 finally{await page.keyboard.up('d');}
 const won=await save(page);
 expect(won).toMatchObject({version:2,levelId:'final',completed:true,fingerprint:started.fingerprint});
 await expect(notice).toHaveText('Saved completed campaign.');

 await page.reload();await expect(hud).toContainText('Landing');
 await load(page,{...won,levelId:'landing'});
 await expect(notice).toContainText('Invalid campaign completion');
 await expect(hud).toContainText('Landing');

 await load(page,won);
 await expect(notice).toHaveText('Loaded completed campaign. Replay: Final hill');
 await expect(hud).toContainText('Final hill');
 await expect(hud).not.toContainText('Game complete!');
 await page.getByRole('button',{name:'Restart',exact:true}).click();
 await expect(hud).not.toContainText('Game complete!');
 expect(await save(page)).toEqual(won);
 await load(page,{format:won.format,version:1,fingerprint:won.fingerprint,levelId:'landing'});
 await expect(hud).toContainText('Landing');
 const afterOpening=await notice.textContent();
 await expect(page.getByLabel('Unlocked level').locator('option')).toHaveCount(2);
 expect(await save(page)).toEqual(won);
 expect(afterOpening).toBe('Loaded level: Landing. Kept completed campaign.');
});

test('editor playtests a later campaign level and its transition without changing full campaign entry',async({page})=>{
 const project=structuredClone(fixture);
 project.name='Later-level campaign preview';
 project.logic=undefined; // The opening level is not yet ready.
 project.sceneOrder=['landing','middle','final'];
 project.levels!.unshift({
  id:'middle',name:'Middle gate',
  entities:[entity('Middle ground','ground','decoration',[0,0,0]),entity('Middle player','box','player',[0,.6,0])],
  logic:{autoWin:false,rules:[{id:'middle-win',event:'start',minScore:0,action:{kind:'win'}}]},
 });
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'later-level-preview.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('header')).toContainText(project.name);
 const later=page.getByRole('button',{name:'Play campaign from current level',exact:true});
 const full=page.getByRole('button',{name:'Play campaign',exact:true});
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 await expect(later).toHaveCount(0);
 await manager.getByRole('button',{name:'Edit level 2',exact:true}).click();
 await expect(later).toBeEnabled();
 await later.focus();await page.keyboard.press('Enter');
 const hud=page.locator('.game-hud');
 await expect(hud).toContainText('Middle gate · 2/3');
 const next=hud.getByRole('button',{name:'Next level',exact:true});
 await next.focus();await page.keyboard.press('Enter');
 await expect(hud).toContainText('Final hill · 3/3');
 await expect(page.getByLabel('3D game viewport',{exact:true})).toBeFocused();
 const stop=page.getByRole('button',{name:'■ Stop',exact:true});
 await stop.focus();await page.keyboard.press('Enter');
 await expect(later).toBeFocused();
 await expect(manager.getByText('2. Middle gate (editing)',{exact:true})).toBeVisible();
 await full.click();
 await expect(page.getByRole('alert')).toContainText('Add a goal or win rule to Landing');
 await expect(hud).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(manager.getByText('2. Middle gate (editing)',{exact:true})).toBeVisible();
});

test('download just the active level and play it offline without exposing the rest of the campaign',async({page},info)=>{
 const p=structuredClone(fixture);
 p.name='Private campaign draft';
 p.logic=undefined; // The earlier level is still missing its win condition.
 const asset=(name:string,color:string)=>{
  const bytes=Buffer.from(meshToGlb({...templateEntity('mesh'),color}));
  return {id:'sha256:'+createHash('sha256').update(bytes).digest('hex'),name,format:'glb' as const,data:bytes.toString('base64')};
 };
 const first=asset('private-first.glb','#bb4455'),final=asset('public-final.glb','#4499cc'),unused=asset('private-library.glb','#22bb88');
 p.assets=[first,final,unused];
 p.entities.push({...templateEntity('model'),id:'private-model',assetId:first.id});
 p.levels![0].entities.push({...templateEntity('model'),id:'demo-model',assetId:final.id,position:[4,1,4]});

 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'private-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await expect(page.locator('header')).toContainText(p.name);
 await page.getByRole('button',{name:'Edit level 2',exact:true}).click();
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Add a goal or win rule to Landing');

 const demoButton=page.getByRole('button',{name:'Export current level HTML',exact:true});
 await expect(demoButton).toBeEnabled();
 const download=page.waitForEvent('download');
 await demoButton.focus();await page.keyboard.press('Enter');
 const file=await download;
 expect(file.suggestedFilename()).toBe('game-studio-level.html');
 const path=info.outputPath('level-only.html');
 await copyFile((await file.path())!,path);
 await expect(page.locator('header')).toContainText(p.name);
 await expect(page.getByText('1. Landing',{exact:true})).toBeVisible();
 await expect(page.getByText('2. Final hill (editing)',{exact:true})).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(page.getByText('2. Final hill (editing)',{exact:true})).toBeVisible();
 await page.goto(pathToFileURL(path).href);

 await expect(page).toHaveTitle('Final hill');
 const data=JSON.parse((await page.locator('#project').textContent())!);
 expect(data).toMatchObject({name:'Final hill',sceneId:'final',assets:[final]});
 expect(data.levels).toBeUndefined();
 expect(data.sceneOrder).toBeUndefined();
 expect(data.entities.some((entry:Entity)=>entry.id==='demo-model')).toBe(true);
 expect(data.entities.some((entry:Entity)=>entry.id==='private-model')).toBe(false);
 await expect(page.getByRole('button',{name:'Save progress',exact:true})).toBeHidden();
 await expect(page.locator('#game')).toBeFocused();
 await page.keyboard.down('d');
 try{await expect(page.locator('#hud')).toHaveText('Level complete! · Score: 0',{timeout:15000});}
 finally{await page.keyboard.up('d');}
 await expect(page.getByRole('button',{name:'Next level',exact:true})).toBeHidden();
});

test('campaign readiness lists all missing requirements and clears as levels are fixed',async({page})=>{
 const p=structuredClone(fixture);
 p.name='Campaign readiness test';
 p.logic=undefined; // The opening already has a player but no win condition.
 p.levels![0].entities.find(e=>e.role==='player')!.role='decoration';
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'campaign-readiness.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await expect(page.locator('header')).toContainText(p.name);
 const panel=page.getByRole('group',{name:'Level Manager',exact:true});
 const readiness=panel.getByRole('region',{name:'Campaign readiness',exact:true});
 const check=panel.getByRole('button',{name:'Check campaign readiness',exact:true});
 await check.focus();await page.keyboard.press('Enter');
 await expect(check).toHaveAttribute('aria-expanded','true');
 await expect(readiness).toContainText('2 requirements need attention.');
 await expect(readiness).toContainText('Add a goal or win rule to Landing');
 await expect(readiness).toContainText('Add a player to Final hill');

 const edit=readiness.getByRole('button',{name:'Edit level 2 to resolve campaign checks',exact:true});
 await edit.focus();await page.keyboard.press('Enter');
 const finalHill=panel.getByRole('heading',{name:'2. Final hill (editing)',exact:true});
 await expect(finalHill).toBeVisible();
 await expect(finalHill).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(panel.getByRole('button',{name:'Move level 2 up',exact:true})).toBeFocused();
 const objects=page.getByRole('toolbar',{name:'Scene objects',exact:true});
 const role=page.getByRole('complementary',{name:'Inspector',exact:true}).getByRole('combobox',{name:'Gameplay role',exact:true});
 await objects.getByRole('button',{name:'Final player',exact:true}).click();
 await role.selectOption('player');
 await expect(readiness).toContainText('1 requirement needs attention.');
 await expect(readiness).not.toContainText('Add a player to Final hill');

 await readiness.getByRole('button',{name:'Edit level 1 to resolve campaign checks',exact:true}).click();
 await page.getByRole('button',{name:'+ box',exact:true}).click();
 await objects.getByRole('button',{name:'box',exact:true}).click();
 await role.selectOption('goal');
 await expect(readiness).toContainText('All campaign levels meet the player and win requirements.');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.getByRole('button',{name:'Play campaign',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Landing · 1/2');
});

test('single-level readiness shows the real export blocker and accepts a playable goal-free sandbox',async({page},testInfo)=>{
 const sandbox:Project={version:1,name:'One-level sandbox',sceneName:'Practice yard',entities:[
  entity('Ground','ground','decoration',[0,0,0]),
  entity('Learner','box','decoration',[0,.6,0]),
  entity('Practice gem','sphere','collectible',[2,.6,0]),
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'single-readiness.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sandbox))});
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 const check=manager.getByRole('button',{name:'Check campaign readiness',exact:true});
 const readiness=manager.getByRole('region',{name:'Campaign readiness',exact:true});
 const explain='Add a player to Practice yard';
 await check.focus();await page.keyboard.press('Enter');
 await expect(check).toBeFocused();
 await expect(readiness).toContainText(explain);
 const exportButton=page.getByRole('button',{name:'Export playable HTML',exact:true});
 await exportButton.click();await expect(page.getByRole('alert').filter({hasText:explain})).toBeVisible();
 await page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:'Learner',exact:true}).click();
 await page.getByRole('combobox',{name:'Gameplay role',exact:true}).selectOption('player');
 const valid='This level meets the player requirement. A win condition is optional for one level.';
 await expect(readiness).toContainText(valid);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(readiness).toContainText(explain);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(readiness).toContainText(valid);
 const pending=page.waitForEvent('download');await exportButton.click();
 const path=testInfo.outputPath('practice-yard.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 const hud=page.locator('#hud');
 await expect(hud).toContainText('Collectibles 0 / 1');await expect(page.locator('#game')).toBeFocused();
 await page.keyboard.down('d');
 try{await expect(hud).toContainText('Collectibles 1 / 1');}
 finally{await page.keyboard.up('d');}
 await expect(page.getByRole('button',{name:'Next level',exact:true})).toBeHidden();
});
