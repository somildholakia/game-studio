import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('delay a moving pickup on the simulation clock in editor and offline play',async({page},testInfo)=>{
 const treasure=treasureTemplate();
 const [ground,player,gem,,exit]=treasure.entities;
 const fixture:Project={version:1,name:'Delayed pickup fixture',entities:[
  ground,player,{...gem,name:'Delayed gem',position:[4,.6,-6],patrol:{offset:[-4,0,0],period:1}},exit
 ],logic:{autoWin:true,rules:[{id:'one-second',event:'second',timing:{start:1,repeat:0},minScore:0,action:{kind:'message',text:'One second elapsed'}}]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'patrol-delay.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Delayed gem collectible',exact:true});
 await object.click();
 const panel=page.getByRole('group',{name:'Moving gameplay object',exact:true});
 const delay=panel.getByRole('spinbutton',{name:'Start delay (seconds)',exact:true});
 await delay.focus({timeout:5000});await expect(delay).toHaveValue('0');
 await delay.fill('3');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(delay).toHaveValue('0');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(delay).toHaveValue('3');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(delay).toHaveValue('3');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const hud=page.locator('.game-hud');
 await expect(hud).toContainText('One second elapsed');
 await expect(hud).toContainText('Collectibles 0 / 1');
 await expect(hud).toContainText('Collectibles 1 / 1',{timeout:15000});
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('delayed-pickup.html');
 await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);
 await page.goto(pathToFileURL(path).href);
 const exported=page.locator('#hud');
 await expect(exported).toContainText('One second elapsed');
 await expect(exported).toContainText('Collectibles 0 / 1');
 await expect(exported).toContainText('Collectibles 1 / 1',{timeout:15000});
});
