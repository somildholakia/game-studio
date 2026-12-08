import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
import {defaults} from '../src/runtime/physicsSettings';

test('copy a level physics profile and verify descent in the editor and offline game',async({page},testInfo)=>{
 const [ground,player,gem,,exit]=treasureTemplate().entities;
 const sourcePhysics={...defaults,maxFallSpeed:2,coyoteTime:.12,jumpBuffer:.08,moveSpeed:5.2};
 const fixture:Project={version:1,name:'Controlled descent',sceneId:'destination',sceneName:'Descent stage',sceneOrder:['destination','source'],
  levels:[{id:'source',name:'Physics library level',entities:treasureTemplate().entities,physics:sourcePhysics}],
  entities:[ground,{...player,position:[0,14,0]},{...gem,position:[0,8,0]},exit],
 logic:{autoWin:true,rules:[{id:'clock',event:'second',timing:{start:1,repeat:0},minScore:0,action:{kind:'message',text:'One second elapsed'}}]}};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'controlled-descent.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'World physics',exact:true});
 const cap=panel.getByRole('spinbutton',{name:'Maximum player fall speed',exact:true});
 await cap.focus({timeout:5000});await expect(cap).toHaveValue('0');
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await play.click();await expect(hud).toContainText('One second elapsed');await expect(hud).toContainText('Collectibles 1 / 1');await stop.click();
 const details=panel.getByText('Copy physics from another level',{exact:true});
 await details.click();
 const source=panel.getByRole('combobox',{name:'Source level physics',exact:true});
 const copy=panel.getByRole('button',{name:'Copy physics into this level',exact:true});
 await expect(source).toHaveValue('');await expect(copy).toBeDisabled();
 await source.selectOption({label:'Physics library level · source 1'});await expect(source).toHaveValue('source');
 await expect(copy).toBeEnabled();await copy.focus();await page.keyboard.press('Enter');await expect(copy).toBeDisabled();
 await expect(copy).toBeFocused({timeout:3000});
 await expect(panel.getByText('This level already has those physics settings.',{exact:true})).toHaveAttribute('aria-live','polite');
 await page.keyboard.press('Space');
 await expect(copy).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(panel.getByRole('spinbutton',{name:'Gravity',exact:true})).toBeFocused();
 await expect(cap).toHaveValue('2');
 await expect(panel.getByLabel('Movement speed',{exact:true})).toHaveValue('5.2');
 await expect(panel.getByLabel('Ledge jump grace (seconds)',{exact:true})).toHaveValue('0.12');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(cap).toHaveValue('0');
 await expect(panel.getByLabel('Movement speed',{exact:true})).toHaveValue('4');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(cap).toHaveValue('2');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(cap).toHaveValue('2');
 const projectDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const exported:Project=JSON.parse(await readFile((await (await projectDownload).path())!,'utf8'));
 expect(exported.sceneId).toBe('destination');expect(exported.physics).toEqual(sourcePhysics);
 expect(exported.levels?.[0].physics).toEqual(sourcePhysics);
 expect(exported.entities.map(entity=>entity.id)).toEqual(fixture.entities.map(entity=>entity.id));
 expect(exported.levels?.[0].entities.map(entity=>entity.id)).toEqual(fixture.levels?.[0].entities.map(entity=>entity.id));
 await play.click();
 await expect(hud).toContainText('One second elapsed');await expect(hud).toContainText('Collectibles 0 / 1');
 await expect(hud).toContainText('Collectibles 1 / 1',{timeout:15000});await stop.click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export current level HTML',exact:true}).click();
 const path=testInfo.outputPath('controlled-descent.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 const offline=page.locator('#hud');await expect(offline).toContainText('One second elapsed');
 await expect(offline).toContainText('Collectibles 0 / 1');await expect(offline).toContainText('Collectibles 1 / 1',{timeout:15000});
});
