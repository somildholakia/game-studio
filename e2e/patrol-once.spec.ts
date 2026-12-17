import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
test('a one-way pickup holds at the destination in editor and the downloaded game',async({page},testInfo)=>{
 const [ground,player,gem,,exit]=treasureTemplate().entities;
 const pickup={...gem,name:'Delivered gem',position:[4,.6,-4] as [number,number,number],patrol:{offset:[-4,0,0] as [number,number,number],period:6,startDelay:1}};
 const fixture:Project={version:1,name:'One-way delivery',entities:[ground,player,pickup,exit],logic:{autoWin:true,rules:[
  {id:'arrived',event:'second',timing:{start:7,repeat:0},minScore:0,action:{kind:'message',text:'Delivery is ready'}},
  {id:'open',event:'second',timing:{start:7,repeat:0},minScore:0,action:{kind:'counter',key:'window',mode:'set',amount:1}},
  {id:'close',event:'second',timing:{start:9,repeat:0},minScore:0,action:{kind:'counter',key:'window',mode:'set',amount:0}},
  {id:'success',event:'collect',sourceId:pickup.id,minScore:0,condition:{key:'window',comparison:'eq',value:1},action:{kind:'score',amount:27}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'one-way.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Delivered gem collectible',exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Moving gameplay object',exact:true});
 const pattern=panel.getByRole('combobox',{name:'Movement pattern',exact:true});
 await pattern.focus({timeout:5000});await expect(pattern).toHaveValue('round-trip');await pattern.selectOption('once');
 await expect(panel.getByRole('spinbutton',{name:'Travel time (seconds)',exact:true})).toHaveValue('6');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(pattern).toHaveValue('round-trip');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(pattern).toHaveValue('once');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(pattern).toHaveValue('once');
 const play=page.getByRole('button',{name:'▶ Play',exact:true});
 await play.click();
 const tryCollect=async(selector:string)=>{
  const hud=page.locator(selector);
  await expect(hud).toContainText('Delivery is ready',{timeout:24000});
  await expect(hud).toContainText('Collectibles 0 / 1');
  await page.keyboard.down('w');
  try{await expect(hud).toContainText('Score: 27',{timeout:10000});}finally{await page.keyboard.up('w');}
  await expect(hud).toContainText('Collectibles 1 / 1');
 };
 await tryCollect('.game-hud');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('one-way.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await tryCollect('#hud');
});
