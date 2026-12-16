import {test,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {copyFile} from 'node:fs/promises';

test('load, play and export the authored three-level 3D campaign',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Skyforge Expedition'}).click();
 await expect(page.locator('header')).toContainText('Skyforge Expedition');
 const play=page.getByRole('button',{name:'Play campaign',exact:true});await expect(play).toBeEnabled();await play.click();
 await expect(page.locator('.game-hud')).toContainText('Sunken Ruins');
 await expect(page.locator('.game-hud')).toContainText('Find 3 aether shards');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await download,path=testInfo.outputPath('skyforge-expedition.html');await copyFile((await file.path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('SKYFORGE EXPEDITION',{timeout:30000});
 await expect(page.locator('#hud')).toContainText('Sunken Ruins');
 expect(errors).toEqual([]);
});
