import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
import type {Logic} from '../src/runtime/rules';

test('start a fresh offline campaign without modifying previously downloaded saves',async({page},info)=>{
 const [ground,player,,,goal]=treasureTemplate().entities;
 const logic:Logic={autoWin:false,rules:[{id:'instant',event:'start',minScore:0,action:{kind:'win'}}]};
 const fixture:Project={version:1,name:'New campaign fixture',sceneId:'main',sceneName:'Walkway',entities:[ground,player,{...goal,position:[0,.6,-3]}],
  levels:[{id:'tower',name:'Tower',entities:[ground,player],logic},{id:'pier',name:'Pier',entities:[ground,player],logic}],sceneOrder:['main','tower','pier']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'new-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('new-campaign.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 const hud=page.locator('#hud'),notice=page.locator('#progress-notice');
 const next=page.getByRole('button',{name:'Next level',exact:true});
 const reset=page.getByRole('button',{name:'Start new campaign',exact:true});
 const choose=page.getByRole('combobox',{name:'Unlocked level',exact:true});
 const save=async()=>{
  const wait=page.waitForEvent('download');await page.getByRole('button',{name:'Save progress',exact:true}).click();
  return readFile((await (await wait).path())!,'utf8');
 };
 await expect(hud).toContainText('Walkway');await expect(reset).toBeDisabled();
 await page.keyboard.down('w');
 try{await expect(next).toBeVisible({timeout:15000});}finally{await page.keyboard.up('w');}
 await next.click();await expect(hud).toContainText('Tower');await next.click();await expect(hud).toContainText('Game complete!');
 const completed=await save();expect(JSON.parse(completed)).toMatchObject({levelId:'pier',completed:true});
 await reset.focus();
 page.once('dialog',async dialog=>{expect(dialog.message()).toContain('Downloaded saves are unchanged');await dialog.dismiss();});
 await page.keyboard.press('Enter');await expect(hud).toContainText('Game complete!');
 await expect(reset).toBeFocused();await expect(choose.getByRole('option')).toHaveCount(3);
 expect(await save()).toBe(completed);
 await reset.focus();page.once('dialog',dialog=>dialog.accept());await page.keyboard.press('Enter');
 await expect(hud).toContainText('Walkway');await expect(hud).not.toContainText('Game complete!');
 await expect(notice).toContainText('New campaign started');await expect(page.locator('#game')).toBeFocused();
 await expect(choose.getByRole('option')).toHaveText(['1. Walkway']);await expect(reset).toBeDisabled();
 expect(JSON.parse(await save())).toMatchObject({levelId:'main',completed:false});
 await page.getByLabel('Load progress').setInputFiles({name:'completed.json',mimeType:'application/json',buffer:Buffer.from(completed)});
 await expect(notice).toContainText('Loaded completed campaign. Replay: Pier');
 await expect(choose.getByRole('option')).toHaveCount(3);expect(await save()).toBe(completed);
});
