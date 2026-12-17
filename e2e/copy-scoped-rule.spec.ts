import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
import type {Rule} from '../src/runtime/rules';

test('copy a scoped rule and only trigger it with the explicitly rebound object',async({page})=>{
 const a=treasureTemplate(),b=treasureTemplate();
 const source:Rule={id:'scoped',event:'collect',sourceId:a.entities[2].id,minScore:0,once:true,action:{kind:'score',amount:70}};
 const [floor,actor,first,second,exit]=b.entities;
 const fixture:Project={...a,sceneId:'main',sceneName:'Source',logic:{autoWin:true,rules:[source]},levels:[
  {id:'target',name:'Target',entities:[floor,actor,{...first,name:'Wrong pickup',position:actor.position},{...second,name:'Bound pickup',position:[0,.6,-2.5]},exit]},
  {id:'empty',name:'Empty',entities:[{...floor,id:'empty-floor'},{...actor,id:'empty-player'},{...exit,id:'empty-exit'}]}
 ],sceneOrder:['main','target','empty']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'scoped.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const region=page.getByRole('group',{name:'Copy gameplay rule to another level',exact:true});
 const choice=region.getByRole('combobox',{name:'Rule to copy',exact:true});
 await expect(choice.getByRole('option',{name:/object-scoped/})).toBeEnabled({timeout:5000});
 await choice.selectOption('scoped');
 const target=region.getByRole('combobox',{name:'Destination level',exact:true});
 const object=region.getByRole('combobox',{name:'Destination event object',exact:true});
 const copy=region.getByRole('button',{name:'Copy gameplay rule',exact:true});
 await target.selectOption('empty');await expect(object).toBeDisabled();await expect(copy).toBeDisabled();
 await target.selectOption('target');await expect(copy).toBeDisabled();
 await expect(object.getByRole('option',{name:/Exit/})).toHaveCount(0);
 await object.selectOption(second.id);await target.selectOption('empty');await target.selectOption('target');await expect(copy).toBeDisabled();
 await object.selectOption(second.id);await copy.focus();await page.keyboard.press('Enter');await expect(target).toBeFocused();
 const download=async():Promise<Project>=>{
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await event).path())!,'utf8'));
 };
 const exported=await download();
 expect(exported.logic?.rules).toEqual([source]);
 const [bound]=exported.levels?.[0].logic?.rules??[];
 expect(bound.id).not.toBe(source.id);
 expect(bound).toEqual({...source,id:bound.id,sourceId:second.id});
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await download()).levels?.[0].logic?.rules).toEqual([]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await page.getByRole('button',{name:'Edit level 2',exact:true}).click();
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const hud=page.locator('.game-hud');
 await expect(hud).toContainText('Collectibles 1 / 2');
 await expect(hud).toContainText('Score: 0');
 await page.keyboard.down('w');
 try{
  await expect(hud).toContainText('Score: 70');
 }finally{await page.keyboard.up('w');}
});
