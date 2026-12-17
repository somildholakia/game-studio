import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,type Project} from '../src/core/project';
import {treasureTemplate} from '../src/core/templates';

test('start a fresh local checkpoint playtest without changing normal or exported spawn',async({page},testInfo)=>{
 const [floor,player,early,late,exit]=treasureTemplate().entities;
 const checkpoint={...entity('box'),name:'Bridge checkpoint',role:'checkpoint' as const,position:[0,.2,0] as [number,number,number],scale:[1,.2,1] as [number,number,number]};
 const fixture:Project={version:1,name:'Early and late rooms',entities:[floor,player,early,{...late,position:[0,.9,0]},exit,checkpoint],logic:{autoWin:false,rules:[
  {id:'arrived',event:'collect',sourceId:late.id,minScore:0,action:{kind:'score',amount:12}},
  {id:'confirm',event:'second',timing:{start:2,repeat:1},minScore:12,action:{kind:'win'}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'checkpoint-playtest.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:'Bridge checkpoint checkpoint',exact:true}).click();
 const preview=page.getByRole('button',{name:'Play from this checkpoint',exact:true});
 await preview.focus({timeout:5000});await page.keyboard.press('Enter');
 const hud=page.locator('.game-hud');await expect(hud).toContainText('Checkpoint preview: Bridge checkpoint');
 await expect(hud).toContainText('Collectibles 1 / 2');
 await expect(hud).toContainText('Level complete!');
 await expect(page.getByRole('button',{name:'Use shared race tools',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Restart',exact:true}).click();
 await expect(hud).toContainText('Checkpoint preview: Bridge checkpoint');
 await expect(hud).toContainText('Level complete!');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 await expect(preview).toBeFocused();
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(hud).not.toContainText('Checkpoint preview');
 await expect(hud).toContainText('Collectibles 0 / 2');
 await expect(hud).not.toContainText('Level complete!');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities.find(e=>e.id===player.id)?.position).toEqual(player.position);
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('normal-spawn.html');await copyFile((await (await dl).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
 await expect(page.locator('#hud')).not.toContainText('Level complete!');
});
