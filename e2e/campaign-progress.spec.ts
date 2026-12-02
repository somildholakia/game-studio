import {expect,test,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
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
 await page.goto('/');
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
});
