import {expect} from '@playwright/test';
import {test} from './support/firefox-webgl-witness';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,type Project} from '../src/core/project';
import {defaultPresentation} from '../src/core/presentation';

test('use a current-level rule counter to open an authored gate in editor and offline export',async({page},info)=>{
 const gate={...entity('box'),name:'Market barrier',role:'solid' as const,position:[0,1,0] as [number,number,number],scale:[.6,2,3] as [number,number,number],gate:{key:'manual',comparison:'eq' as const,value:2}};
 const fixture:Project={version:1,name:'Market checkpoint',entities:[
  {...entity('box'),name:'Player',role:'player',position:[-3,.75,0]},gate,{...entity('box'),name:'Finish',role:'goal',position:[3,.75,0]},
 ],presentation:{...defaultPresentation,showCounters:true},logic:{autoWin:true,rules:[
  {id:'start',event:'start',minScore:0,action:{kind:'counter',key:'marketOpen',mode:'set',amount:2}},
  {id:'renew',event:'second',minScore:0,timing:{start:2,repeat:0},action:{kind:'counter',key:'marketOpen',mode:'set',amount:2}},
  {id:'clock',event:'second',minScore:0,timing:{start:2,repeat:0},action:{kind:'message',text:'Two seconds elapsed'}},
  {id:'read',event:'collect',minScore:0,condition:{key:'notWritten',comparison:'eq',value:1},action:{kind:'score',amount:10}},
 ]}};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'gate-picker.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const barrier=page.getByRole('button',{name:'Market barrier solid',exact:true});
 await barrier.click();
 const panel=page.getByRole('group',{name:'Counter gate',exact:true});
 const picker=panel.getByRole('combobox',{name:'Use a level rule’s counter',exact:true});
 const key=panel.getByRole('textbox',{name:'Gate counter',exact:true});
 await expect(picker.locator('option')).toHaveText(['Choose a counter','marketOpen']);
 await expect(key).toHaveValue('manual');
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const hud=page.locator('.game-hud');
 await play.click();
 await page.keyboard.down('d');try{
  await expect(hud).toContainText('Two seconds elapsed',{timeout:12000});
  await expect(hud).not.toContainText('Level complete!');
 }finally{await page.keyboard.up('d');}
 await stop.click();
 await picker.selectOption('marketOpen');
 await expect(key).toHaveValue('marketOpen');
 await expect(panel.getByLabel('Gate comparison')).toHaveValue('eq');
 await expect(panel.getByLabel('Gate threshold')).toHaveValue('2');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(key).toHaveValue('manual');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(key).toHaveValue('marketOpen');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await barrier.click();await expect(picker).toHaveValue('marketOpen');
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities.find(entity=>entity.id===gate.id)).toEqual({...gate,gate:{...gate.gate,key:'marketOpen'}});
 expect(saved.logic).toEqual(fixture.logic);
 const finish=async(selector:string)=>{
  await expect(page.locator(selector)).toContainText('marketOpen: 2');
  await page.keyboard.down('d');try{await expect(page.locator(selector)).toContainText('Level complete!',{timeout:12000});}finally{await page.keyboard.up('d');}
 };
 await play.click();await finish('.game-hud');await stop.click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('gate-picker.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await finish('#hud');
});

test('reuse an authored condition and open the actual copied gate in editor and offline',async({page},info)=>{
 const gate={...entity('box'),name:'Local barrier',role:'solid' as const,position:[0,1,0] as [number,number,number],scale:[.6,2,3] as [number,number,number]};
 const donor={...gate,id:'donor',name:'Example gate',position:[0,1,15] as [number,number,number],gate:{key:'permit',comparison:'eq' as const,value:2}};
 const wrong={...donor,id:'wrong',position:[0,1,19] as [number,number,number],gate:{key:'notGranted',comparison:'gte' as const,value:5}};
 const fixture:Project={version:1,name:'Reuse a permit',entities:[
  {...entity('box'),name:'Player',role:'player',position:[-3,.75,0]},donor,wrong,gate,{...entity('box'),name:'Finish',role:'goal',position:[3,.75,0]},
 ],logic:{autoWin:true,rules:[{id:'permit',event:'start',minScore:0,action:{kind:'counter',key:'permit',mode:'set',amount:2}}]}};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'copy-gate.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Local barrier solid',exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Counter gate',exact:true});
 await panel.getByText('Reuse a gate condition',{exact:true}).click();
 const chooser=panel.getByRole('combobox',{name:'Gate condition source',exact:true});
 await expect(chooser.locator('option')).toHaveText(['Choose another gate','Example gate · gate 1','Example gate · gate 2']);
 const apply=panel.getByRole('button',{name:'Apply gate condition',exact:true}),toggle=panel.getByRole('checkbox',{name:'Open using a counter',exact:true});
 await chooser.selectOption(donor.id);
 await expect(toggle).not.toBeChecked();
 await apply.focus();await page.keyboard.press('Enter');await expect(apply).toBeFocused();await expect(apply).toBeDisabled();
 await expect(toggle).toBeChecked();
 await expect(panel.getByLabel('Gate counter')).toHaveValue('permit');
 await expect(panel.getByLabel('Gate comparison')).toHaveValue('eq');
 await expect(panel.getByLabel('Gate threshold')).toHaveValue('2');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(toggle).not.toBeChecked();
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(toggle).toBeChecked();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(panel.getByLabel('Gate counter')).toHaveValue('permit');
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities).toEqual(fixture.entities.map(e=>e.id===gate.id?{...gate,gate:donor.gate}:e));
 expect(saved.logic).toEqual(fixture.logic);
 const finish=async(selector:string)=>{
  const hud=page.locator(selector);await expect(hud).toBeVisible();
  await page.keyboard.down('d');try{await expect(hud).toContainText('Level complete!',{timeout:12000});}finally{await page.keyboard.up('d');}
 };
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await finish('.game-hud');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('reused-gate.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);await finish('#hud');
});
