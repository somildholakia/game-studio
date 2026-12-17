import {test,expect} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import type {Project} from '../src/core/project';

test('apply a graphics preset atomically and retain true render resolution in downloaded gameplay',async({page},info)=>{
 await page.goto('/?advanced');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const panel=page.getByRole('group',{name:'Graphics and performance',exact:true});
 const presets=panel.getByRole('group',{name:'Graphics presets',exact:true});
 const low=presets.getByRole('button',{name:'Lightweight',exact:true});
 const balanced=presets.getByRole('button',{name:'Balanced shadows',exact:true});
 const high=presets.getByRole('button',{name:'Detailed shadows',exact:true});
 const shadows=panel.getByRole('checkbox',{name:'Enable directional shadows',exact:true});
 const size=panel.getByRole('combobox',{name:'Shadow resolution',exact:true});
 const slider=panel.getByRole('slider');
 const undo=page.getByRole('button',{name:'Undo',exact:true}),redo=page.getByRole('button',{name:'Redo',exact:true});
 const actual=async()=>await page.locator('canvas').evaluate((e:HTMLCanvasElement)=>e.width/e.clientWidth);
 await expect.poll(actual).toBeCloseTo(1,2);
 await high.click();await expect(slider).toHaveValue('1');await expect(shadows).toBeChecked();await expect(size).toHaveValue('2048');
 await balanced.focus();await page.keyboard.press('Enter');
 await expect(balanced).toBeFocused();await expect(balanced).toBeDisabled();
 await expect(shadows).toBeChecked();await expect(size).toHaveValue('512');await expect.poll(actual).toBeCloseTo(.75,2);
 await page.keyboard.press('Space'); // identical preset cannot add a second Undo step
 await undo.click();await expect(size).toHaveValue('2048');await expect.poll(actual).toBeCloseTo(1,2);
 await redo.click();await expect(size).toHaveValue('512');
 await low.click();await expect(shadows).not.toBeChecked();await expect(size).toBeDisabled();
 await expect.poll(actual).toBeCloseTo(.5,2);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(low).toBeDisabled();await expect.poll(actual).toBeCloseTo(.5,2);
 const download=async(name:string)=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();
  return (await (await pending).path())!;
 };
 const project:Project=JSON.parse(await readFile(await download('Export project'),'utf8'));
 expect(project.graphics).toEqual({renderScale:.5,shadows:false,shadowSize:512});
 const path=info.outputPath('lightweight.html');
 await copyFile(await download('Export playable HTML'),path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
 await expect.poll(actual).toBeCloseTo(.5,2);
});
