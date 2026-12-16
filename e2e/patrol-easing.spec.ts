import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('eased patrol changes collision arrival in the editor and downloaded game',async({page},testInfo)=>{
 const [ground,player,gem,,exit]=treasureTemplate().entities;
 const pickup={...gem,name:'Easing gem',position:[6,.6,-6] as [number,number,number],patrol:{offset:[-24,0,0] as [number,number,number],period:8,mode:'once' as const}};
 const fixture:Project={version:1,name:'Eased delivery',entities:[ground,player,pickup,exit],logic:{autoWin:false,rules:[
  {id:'open',event:'second',timing:{start:2,repeat:0},minScore:0,action:{kind:'counter',key:'window',mode:'set',amount:1}},
  {id:'close',event:'second',timing:{start:4,repeat:0},minScore:0,action:{kind:'counter',key:'window',mode:'set',amount:0}},
  {id:'success',event:'collect',sourceId:pickup.id,minScore:0,condition:{key:'window',comparison:'eq',value:1},action:{kind:'score',amount:27}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'patrol-easing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Easing gem collectible',exact:true});await object.click();
 const motion=page.getByRole('combobox',{name:'Motion easing',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true});
 const stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await expect(motion).toHaveValue('linear');
 await play.click();
 await expect(hud).toContainText('Collectibles 1 / 1',{timeout:15000});
 await expect(hud).toContainText('Score: 0');
 await stop.click();
 await motion.selectOption('smooth');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(motion).toHaveValue('linear');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(motion).toHaveValue('smooth');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(motion).toHaveValue('smooth');
 await play.click();
 await expect(hud).toContainText('Score: 27',{timeout:15000});
 await stop.click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('patrol-easing.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Score: 27',{timeout:15000});
});
