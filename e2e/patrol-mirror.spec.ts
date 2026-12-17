import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project,Vec3} from '../src/core/project';
import type {Patrol} from '../src/runtime/patrol';

test('mirror a patrol in one edit and collect the moving object in editor and offline play',async({page},testInfo)=>{
 const [ground,player,gem]=treasureTemplate().entities;
 const patrol:Patrol={offset:[4,0,0],period:1,startDelay:.25,mode:'once',easing:'smooth'};
 const pickup={...gem,name:'Mirrored delivery',position:[player.position[0]+4,.6,player.position[2]] as Vec3,patrol};
 const fixture:Project={version:1,name:'Mirrored route',entities:[ground,player,pickup],logic:{autoWin:false,rules:[
  {id:'collect',event:'collect',sourceId:pickup.id,minScore:0,action:{kind:'score',amount:27}},
  {id:'time',event:'second',minScore:0,timing:{start:2,repeat:0},action:{kind:'message',text:'Patrol has arrived'}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'patrol-mirror.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Mirrored delivery collectible',exact:true});
 await object.click();
 const panel=page.getByRole('group',{name:'Destination offset',exact:true});
 const x=panel.getByRole('spinbutton',{name:'X',exact:true});
 const mirror=panel.getByRole('button',{name:'Mirror patrol on X',exact:true});
 const z=panel.getByRole('button',{name:'Mirror patrol on Z',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true});
 const stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await play.click();
 await expect(hud).toContainText('Patrol has arrived',{timeout:15000});
 await expect(hud).toContainText('Score: 0');
 await stop.click();
 await expect(z).toBeDisabled();
 await z.focus();await page.keyboard.press('Enter');
 await mirror.focus();await page.keyboard.press('Space');
 await expect(mirror).toBeFocused();
 await expect(x).toHaveValue('-4');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(x).toHaveValue('4');
 // The only earlier history entry is the original import, not the inert zero-axis action.
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(object).toHaveCount(0);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await object.click();
 await expect(x).toHaveValue('4');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await object.click();
 await expect(x).toHaveValue('-4');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await object.click();
 await expect(x).toHaveValue('-4');
 const json=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities).toEqual([ground,player,{...pickup,patrol:{...patrol,offset:[-4,0,0]}}]);
 await play.click();
 await expect(hud).toContainText('Score: 27',{timeout:15000});
 await stop.click();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('patrol-mirror.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Score: 27',{timeout:15000});
});
