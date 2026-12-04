import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('limit player descent in the built editor and downloaded game',async({page},testInfo)=>{
 const [ground,player,gem,,exit]=treasureTemplate().entities;
 const fixture:Project={version:1,name:'Controlled descent',entities:[ground,{...player,position:[0,14,0]},{...gem,position:[0,8,0]},exit],
 logic:{autoWin:true,rules:[{id:'clock',event:'second',timing:{start:1,repeat:0},minScore:0,action:{kind:'message',text:'One second elapsed'}}]}};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'controlled-descent.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'World physics',exact:true});
 const cap=panel.getByRole('spinbutton',{name:'Maximum player fall speed',exact:true});
 await cap.focus({timeout:5000});await expect(cap).toHaveValue('0');
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await play.click();await expect(hud).toContainText('One second elapsed');await expect(hud).toContainText('Collectibles 1 / 1');await stop.click();
 await cap.fill('2');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(cap).toHaveValue('0');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(cap).toHaveValue('2');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(cap).toHaveValue('2');
 await play.click();
 await expect(hud).toContainText('One second elapsed');await expect(hud).toContainText('Collectibles 0 / 1');
 await expect(hud).toContainText('Collectibles 1 / 1',{timeout:15000});await stop.click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('controlled-descent.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 const offline=page.locator('#hud');await expect(offline).toContainText('One second elapsed');
 await expect(offline).toContainText('Collectibles 0 / 1');await expect(offline).toContainText('Collectibles 1 / 1',{timeout:15000});
});
