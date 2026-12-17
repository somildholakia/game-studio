import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
import type {Logic} from '../src/runtime/rules';

test('replay unlocked offline levels without losing the furthest stage or completion',async({page},testInfo)=>{
 const logic:Logic={autoWin:false,rules:[{id:'instant-win',event:'start',minScore:0,action:{kind:'win'}}]};
 const fixture:Project={...treasureTemplate(),name:'Replay campaign fixture',sceneId:'main',sceneName:'Boardwalk',logic,
 levels:[{id:'tower',name:'Tower',entities:treasureTemplate().entities,logic},{id:'pier',name:'Pier',entities:treasureTemplate().entities,logic}],sceneOrder:['main','tower','pier']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'replay-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('replay-campaign.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 const hud=page.locator('#hud');
 await expect(hud).toContainText('Boardwalk');
 const level=page.getByRole('combobox',{name:'Unlocked level',exact:true});
 await level.focus({timeout:5000});
 await expect(level.getByRole('option')).toHaveText(['1. Boardwalk','2. Tower']);
 const next=page.getByRole('button',{name:'Next level',exact:true});
 await next.click();await expect(hud).toContainText('Tower');
 await next.click();await expect(hud).toContainText('Pier');await expect(hud).toContainText('Game complete!');
 await expect(level).toHaveValue('2');
 await level.selectOption('0');
 const replay=page.getByRole('button',{name:'Replay level',exact:true});
 await replay.focus();await page.keyboard.press('Enter');
 await expect(hud).toContainText('Boardwalk');await expect(hud).not.toContainText('Game complete!');
 await expect(level.getByRole('option')).toHaveText(['1. Boardwalk','2. Tower','3. Pier']);
 const save=page.waitForEvent('download');await page.getByRole('button',{name:'Save progress',exact:true}).click();
 const file=JSON.parse(await readFile((await (await save).path())!,'utf8'));
 expect(file).toMatchObject({version:2,levelId:'pier',completed:true});
});
