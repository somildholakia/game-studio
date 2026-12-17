import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project,Vec3} from '../src/core/project';
import type {Patrol} from '../src/runtime/patrol';

test('swap patrol endpoints and observe the new pickup timing in the editor and offline game',async({page},info)=>{
 const [ground,player,gem]=treasureTemplate().entities;
 const patrol:Patrol={offset:[-4,0,0],startDelay:4,period:2,easing:'smooth',mode:'once'};
 const pickup={...gem,name:'Reverse delivery',position:[player.position[0]+4,.6,player.position[2]] as Vec3,patrol};
 const fixture:Project={version:1,name:'Reverse delivery',entities:[ground,player,pickup],logic:{autoWin:false,rules:[
  {id:'pickup',event:'collect',sourceId:pickup.id,minScore:0,action:{kind:'score',amount:19}},
  {id:'timer',event:'second',minScore:0,timing:{start:1,repeat:0},action:{kind:'message',text:'One second passed'}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'swap.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Reverse delivery collectible',exact:true});await object.click();
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await play.click();await expect(hud).toContainText('One second passed');await expect(hud).toContainText('Score: 0');await stop.click();
 const offset=page.getByRole('group',{name:'Destination offset',exact:true}).getByRole('spinbutton',{name:'X',exact:true});
 const start=page.getByRole('group',{name:'position',exact:true}).getByRole('spinbutton',{name:'X',exact:true});
 const swap=page.getByRole('button',{name:'Swap patrol start and destination',exact:true});
 await swap.focus();await page.keyboard.press('Enter');await expect(swap).toBeFocused();
 await expect(offset).toHaveValue('4');await expect(start).toHaveValue('0');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(start).toHaveValue('4');await expect(offset).toHaveValue('-4');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(start).toHaveValue('0');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(offset).toHaveValue('4');
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities).toEqual([ground,player,{...pickup,position:[0,.6,player.position[2]],patrol:{...patrol,offset:[4,0,0]}}]);
 await play.click();await expect(hud).toContainText('Score: 19');await stop.click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('swapped-patrol.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Score: 19');
});
