import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {treasureTemplate} from '../src/core/templates';
import type {Prefab} from '../src/core/prefabs';

test('link an existing gameplay object without replacing its identity or rule references',async({page})=>{
 const [floor,player,,,exit]=treasureTemplate().entities;
 const original={...entity('box'),name:'Delivery token',position:player.position,role:'collectible' as const,color:'#223344'};
 const source={...entity('box'),name:'Delivery finish',color:'#1188aa'};
 const replacement={...entity('box'),name:'New finish',color:'#aa8844',position:[8,1,1] as [number,number,number]};
 const prefab:Prefab={id:'delivery',name:source.name,source};
 const wrong:Prefab={id:'sphere',name:'Incompatible sphere',source:entity('sphere')};
 const fixture:Project={version:1,name:'Link existing proof',entities:[floor,player,original,replacement,exit],prefabs:[prefab,wrong],logic:{autoWin:true,rules:[
  {id:'score-link',event:'collect',sourceId:original.id,minScore:0,action:{kind:'score',amount:12}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'link.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Delivery token collectible',exact:true});await object.click();
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 await group.getByText('Link existing object',{exact:true}).click({timeout:5000});
 const choice=group.getByRole('combobox',{name:'Prefab for selected object',exact:true});
 const link=group.getByRole('button',{name:'Apply appearance and link object',exact:true});
 await expect(link).toBeDisabled();
 await expect(choice.getByRole('option',{name:/Incompatible sphere/})).toHaveCount(0);
 await choice.selectOption(prefab.id);await link.focus();await page.keyboard.press('Enter');await expect(group).toBeFocused();
 const color=page.getByLabel('Color',{exact:true});await expect(color).toHaveValue(source.color);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(color).toHaveValue(original.color);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(color).toHaveValue(source.color);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await object.click();await expect(color).toHaveValue(source.color);
 await page.getByRole('button',{name:'New finish',exact:true}).click();
 page.once('dialog',d=>d.accept());
 await group.getByText('Delivery finish · 1 linked',{exact:true}).locator('..').getByRole('button',{name:'Update from selected',exact:true}).click();
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await dl).path())!,'utf8'));
 expect(saved.entities).toHaveLength(fixture.entities.length);
 expect(saved.entities.find(e=>e.id===original.id)).toMatchObject({...original,color:replacement.color,prefabId:prefab.id});
 expect(saved.logic?.rules).toEqual(fixture.logic?.rules);
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Score: 12');
});
