import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {defaultPresentation} from '../src/core/presentation';
import {treasureTemplate} from '../src/core/templates';

test('use a readable contrasting HUD in Play and in the downloaded offline game',async({page},testInfo)=>{
 const fixture={...treasureTemplate(),presentation:{...defaultPresentation,hudColor:'#23262c',showTimer:true}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'hud-contrast.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Game UI and camera',exact:true});
 const contrast=panel.getByRole('checkbox',{name:'Use solid contrast backdrop',exact:true});
 await contrast.focus({timeout:5000});await page.keyboard.press('Space');await expect(contrast).toBeChecked();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(contrast).not.toBeChecked();
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(contrast).toBeChecked();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(contrast).toBeChecked();
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const hud=page.locator('.game-hud');
 await expect(hud).toHaveCSS('color','rgb(35, 38, 44)');
 await expect(hud).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(hud.getByRole('timer')).toBeVisible();
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('contrast.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
 for(const selector of ['#hud','#timer']){
  await expect(page.locator(selector)).toHaveCSS('color','rgb(35, 38, 44)');
  await expect(page.locator(selector)).toHaveCSS('background-color','rgb(255, 255, 255)');
 }
});
