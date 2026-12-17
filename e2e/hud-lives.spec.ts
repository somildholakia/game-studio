import {expect,test,type Locator} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import {entity,type Project} from '../src/core/project';

test('hide lives without disabling fatal hazards or restart in editor and offline HTML',async({page},testInfo)=>{
 const fixture=treasureTemplate(),[ground,player]=fixture.entities;
 const hazard={...entity('box'),id:'hazard',role:'hazard' as const,position:[2,.6,-6] as [number,number,number]};
 const project:Project={...fixture,entities:[ground,player,hazard],logic:{autoWin:false,maxLives:1,rules:[]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'lives.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const panel=page.getByRole('group',{name:'Game UI and camera',exact:true});
 const counter=panel.getByRole('checkbox',{name:'Show lives counter',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await expect(counter).toBeChecked();
 await play.click();await expect(hud).toContainText('Lives: 1');await stop.click();
 await counter.uncheck();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(counter).toBeChecked();
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(counter).not.toBeChecked();
 await panel.getByRole('button',{name:'Reset HUD only',exact:true}).click();await expect(counter).toBeChecked();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(counter).not.toBeChecked();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(counter).not.toBeChecked();
 async function prove(status:Locator){
  await expect(status).toContainText('Collectibles');
  await expect(status).not.toContainText('Lives:');
  await page.locator('canvas').focus();await page.keyboard.down('d');
  try{await expect(status).toContainText('Game over!');}finally{await page.keyboard.up('d');}
  await expect(status).toContainText('No lives remaining');
  await expect(status).not.toContainText('Lives:');
  await page.getByRole('button',{name:'Restart',exact:true}).click();
  await expect(status).toContainText('Collectibles');
 }
 await play.click();await prove(hud);await stop.click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('hidden-lives.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await prove(page.locator('#hud'));
});
