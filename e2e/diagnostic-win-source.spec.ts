import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project,Vec3} from '../src/core/project';

test('diagnose an unavailable campaign win source and repair it for offline play',async({page},info)=>{
 const first=treasureTemplate(),second=treasureTemplate();
 const entry=first.entities.find(e=>e.role==='player')!;
 first.entities=first.entities.filter(e=>e.kind==='ground'||e.role==='player'||e.role==='goal').map(e=>e.role==='goal'?{...e,position:[...entry.position] as Vec3}:e);
 const player=second.entities.find(e=>e.role==='player')!;
 const gem=second.entities.find(e=>e.role==='collectible')!;
 second.entities=second.entities.map(e=>e.id===gem.id?{...e,position:[player.position[0],.6,player.position[2]] as Vec3}:e);
 const invalid={id:'finish',event:'collect' as const,sourceId:'removed-gem',minScore:0,action:{kind:'win' as const}};
 const fixture:Project={...first,sceneId:'first',sceneName:'Warehouse',sceneOrder:['first','second'],levels:[
  {id:'second',name:'Warehouse',entities:second.entities,logic:{autoWin:false,rules:[invalid]}}
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'win-diagnostic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const diagnostics=page.getByRole('group',{name:'Project diagnostics',exact:true});
 const message='No usable win rule or automatic goal. Check the win rule’s event objects.';
 const row=diagnostics.getByRole('listitem').filter({hasText:message});
 await expect(row).toHaveCount(1);await expect(row).toContainText('Error · Warehouse');
 const download=async(button:string)=>{
  const next=page.waitForEvent('download');await page.getByRole('button',{name:button,exact:true}).click();
  return (await next).path();
 };
 const report=JSON.parse(await readFile((await download('Download diagnostics JSON'))!,'utf8'));
 expect(report.diagnostics).toContainEqual({severity:'error',level:'Warehouse',levelId:'second',message});
 const open=row.getByRole('button',{name:'Edit level 2 for '+message,exact:true});
 await open.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('group',{name:'Add object',exact:true})).toBeFocused();
 await page.getByRole('toolbar',{name:'Inspector sections',exact:true}).getByRole('button',{name:'Gameplay',exact:true}).click();
 const rule=page.getByRole('group',{name:'Gameplay Studio · Events',exact:true}).getByRole('group',{name:'Rule 1',exact:true});
 const source=rule.getByRole('combobox',{name:'Event object',exact:true});
 await expect(source).toHaveValue('removed-gem');
 await source.selectOption(gem.id);
 await page.getByRole('toolbar',{name:'Workspace sections',exact:true}).getByRole('button',{name:'Projects',exact:true}).click();
 await expect(row).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(row).toHaveCount(1);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(row).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 const saved=JSON.parse(await readFile((await download('Export project'))!,'utf8')) as Project;
 expect(saved.sceneId).toBe('second');
 expect(saved.logic?.rules).toEqual([{...invalid,sourceId:gem.id}]);
 expect(saved.levels?.find(l=>l.id==='first')?.entities).toEqual(first.entities);
 await expect(row).toHaveCount(0);
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Level complete!');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const output=info.outputPath('win-source.html');await copyFile((await download('Export playable HTML'))!,output);
 await page.context().setOffline(true);await page.goto(pathToFileURL(output).href);
 await expect(page.locator('#hud')).toContainText('Level complete!');
 await page.getByRole('button',{name:'Next level',exact:true}).click();
 await expect(page.locator('#hud')).toContainText('Game complete!');
 await expect(page.getByRole('button',{name:'Next level',exact:true})).toBeHidden();
});
