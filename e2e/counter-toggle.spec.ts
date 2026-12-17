import {expect,test,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,type Project} from '../src/core/project';
import {defaultPresentation} from '../src/core/presentation';

test('toggle a gate counter in the real game and its offline export',async({page},info)=>{
 const fixture:Project={version:1,name:'Toggle gate course',entities:[
  {...entity('box'),name:'Player',role:'player',position:[-3,.75,0]},
  {...entity('box'),name:'Switch barrier',role:'solid',position:[0,1,0],scale:[.6,2,3],gate:{key:'switch',comparison:'eq',value:2}},
  {...entity('box'),name:'Finish',role:'goal',position:[3,.75,0]},
 ],presentation:{...defaultPresentation,showCounters:true},logic:{autoWin:true,rules:[
  {id:'pulse',event:'second',timing:{start:1,repeat:2},minScore:0,action:{kind:'counter',key:'switch',mode:'add',amount:2}},
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'counter-toggle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});
 const operation=rule.getByLabel('Counter operation');
 await operation.selectOption('toggle');
 await expect(rule.getByLabel('Counter on value')).toHaveValue('2');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(operation).toHaveValue('add');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(operation).toHaveValue('toggle');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(operation).toHaveValue('toggle');
 const proof=async(targetPage:Page,selector:string)=>{
  const hud=targetPage.locator(selector);
  await expect(hud).toContainText('switch: 2',{timeout:15000});
  await expect(hud).toContainText('switch: 0',{timeout:15000});
  await targetPage.keyboard.down('d');
  try{
   await expect(hud).not.toContainText('Level complete!');
   await expect(hud).toContainText('switch: 2',{timeout:15000});
   await expect(hud).toContainText('Level complete!',{timeout:15000});
  }finally{await targetPage.keyboard.up('d');}
 };
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await proof(page,'.game-hud');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const project:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(project.logic?.rules[0].action).toEqual({kind:'counter',key:'switch',mode:'toggle',amount:2});
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('toggle-gate.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await proof(page,'#hud');
});
