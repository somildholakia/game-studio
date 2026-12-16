import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {instantiatePrefab,type Prefab} from '../src/core/prefabs';
import {orderedScenes,switchScene} from '../src/core/scenes';

test('inspect a prefab across levels before updating without affecting independent copies',async({page})=>{
 const source={...entity('box'),name:'Warehouse crate',color:'#115599'};
 const prefab:Prefab={id:'crate-prefab',name:source.name,source};
 const a={...instantiatePrefab(prefab,true),name:'Dock linked'};
 const b={...instantiatePrefab(prefab,true),name:'Vault linked one'};
 const c={...instantiatePrefab(prefab,true),name:'Vault linked two'};
 const independent={...instantiatePrefab(prefab),name:'Vault independent'};
 const replacement={...entity('box'),name:'New finish',color:'#994411'};
 const fixture:Project={version:1,name:'Prefab usage',sceneId:'dock',sceneName:'Dock',entities:[a,replacement],prefabs:[prefab],levels:[{id:'yard',name:'Yard',entities:[]},{id:'vault',name:'Vault',entities:[b,c,independent]}],sceneOrder:['yard','dock','vault']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'prefab-usage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:'New finish',exact:true}).click();
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 const inspect=group.getByRole('button',{name:'Show linked levels for Warehouse crate',exact:true});
 const exportProject=async():Promise<Project>=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 const before=await exportProject();
 await inspect.focus({timeout:5000});await page.keyboard.press('Enter');
 await expect(group.getByRole('button',{name:'Hide linked levels for Warehouse crate',exact:true})).toBeFocused();
 const usage=group.getByRole('list',{name:'Linked levels for Warehouse crate',exact:true});
 await expect(usage.getByRole('listitem')).toHaveText(['Dock (current): 1 linked instance Inspect object','Vault: 2 linked instances Inspect object']);
 expect(await exportProject()).toEqual(before);

 let confirmation='';
 page.once('dialog',async d=>{confirmation=d.message();await d.dismiss();});
 await group.getByRole('button',{name:'Update from selected',exact:true}).click();
 expect(confirmation).toContain('3 linked instances across 2 levels');
 expect(await exportProject()).toEqual(before);
 page.once('dialog',d=>d.accept());
 await group.getByRole('button',{name:'Update from selected',exact:true}).click();
 const updated=await exportProject();
 expect(updated.entities.find(e=>e.id===a.id)?.color).toBe(replacement.color);
 const vault=switchScene(updated,'vault');
 expect(vault.entities.map(e=>e.color)).toEqual([replacement.color,replacement.color,source.color]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await exportProject()).toEqual(before);
});


test('inspect the first linked prefab object using the chosen level ID',async({page})=>{
 const source={...entity('box'),name:'Reusable crate'};
 const prefab:Prefab={id:'crate',name:source.name,source};
 const local={...instantiatePrefab(prefab,true),name:'Local crate'};
 const snapshot={...instantiatePrefab(prefab),name:'Earlier independent crate'};
 const remote={...instantiatePrefab(prefab,true),name:'First remote linked crate'};
 const later={...instantiatePrefab(prefab,true),name:'Second remote linked crate'};
 const fixture:Project={version:1,name:'Prefab inspection',sceneId:'main',sceneName:'Warehouse',entities:[local],prefabs:[prefab],
  levels:[{id:'other',name:'Warehouse',entities:[snapshot,remote,later]}],sceneOrder:['other','main']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'inspect-prefab.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 await group.getByRole('button',{name:'Show linked levels for Reusable crate',exact:true}).click();
 const list=group.getByRole('list',{name:'Linked levels for Reusable crate',exact:true});
 const first=list.getByRole('button',{name:'Inspect first linked prefab in level 1: Warehouse',exact:true});
 const second=list.getByRole('button',{name:'Inspect first linked prefab in level 2: Warehouse',exact:true});
 const exportProject=async():Promise<Project>=>{
  const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await saved).path())!,'utf8'));
 };
 const before=await exportProject();
 const inspector=page.getByRole('complementary',{name:'Inspector',exact:true}),heading=inspector.getByRole('heading',{name:'Inspector',exact:true});
 const name=inspector.getByRole('textbox',{name:'Name',exact:true});
 await first.focus();await page.keyboard.press('Enter');
 await expect(heading).toBeFocused();
 await expect(name).toHaveValue(remote.name);
 const after=await exportProject();expect(after.sceneId).toBe('other');
 expect(orderedScenes(after)).toEqual(orderedScenes(before));expect(after.prefabs).toEqual(before.prefabs);
 await second.focus();await page.keyboard.press('Space');
 await expect(heading).toBeFocused();
 await expect(name).toHaveValue(local.name);
 expect(await exportProject()).toEqual(before);
});


test('rename only the chosen prefab and use its new label when placing a linked object',async({page})=>{
 const source={...entity('box'),name:'Archive crate',color:'#a0987b'};
 const first:Prefab={id:'first',name:'Crate',source},second:Prefab={id:'second',name:'Crate',source:{...source,color:'#094572'}};
 const linked={...instantiatePrefab(second,true),name:'Existing linked crate'},other={...instantiatePrefab(second,true),name:'Remote linked crate'};
 const fixture:Project={version:1,name:'Prefab rename',sceneId:'main',sceneName:'Dock',entities:[linked],prefabs:[first,second],
  levels:[{id:'remote',name:'Remote',entities:[other]}],sceneOrder:['main','remote']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'prefab-rename.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 await group.getByText('Rename saved prefab',{exact:true}).click();
 const chooser=group.getByRole('combobox',{name:'Prefab to rename',exact:true});
 await expect(chooser.locator('option')).toHaveText(['Choose a prefab','Crate · prefab 1','Crate · prefab 2']);
 await chooser.selectOption(second.id);
 const field=group.getByRole('textbox',{name:'New prefab name',exact:true}),apply=group.getByRole('button',{name:'Apply prefab name',exact:true});
 await field.fill('  Crate  ');await expect(apply).toBeDisabled();
 await field.fill('  Harbor chest  ');await apply.focus();await page.keyboard.press('Enter');await expect(field).toBeFocused();
 await expect(chooser.locator('option')).toHaveText(['Choose a prefab','Crate · prefab 1','Harbor chest · prefab 2']);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(chooser.locator('option')).toHaveText(['Choose a prefab','Crate · prefab 1','Crate · prefab 2']);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(chooser.locator('option')).toHaveText(['Choose a prefab','Crate · prefab 1','Harbor chest · prefab 2']);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 const row=group.locator('.asset-item').filter({has:page.getByText('Harbor chest · 2 linked',{exact:true})});
 await row.getByRole('button',{name:'Place linked',exact:true}).click();
 const newObject=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:'Harbor chest',exact:true});
 await expect(newObject).toHaveAttribute('aria-pressed','true');
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 expect(saved.prefabs).toEqual([first,{...second,name:'Harbor chest'}]);
 expect(saved.entities[0]).toEqual(linked);
 expect(saved.levels?.[0].entities).toEqual([other]);
 expect(saved.entities[1]).toMatchObject({name:'Harbor chest',prefabId:second.id,color:second.source.color});
});

test('duplicate a prefab definition and update the variant without changing original linked objects',async({page})=>{
 const source={...entity('box'),name:'Crate',color:'#115599',material:{roughness:.65,metallic:.15,emissive:'#000000'}};
 const prefab:Prefab={id:'crate-original',name:'Crate',source};
 const original={...instantiatePrefab(prefab,true),name:'Existing crate'};
 const replacement={...entity('box'),name:'Copper finish',color:'#994411'};
 const fixture:Project={version:1,name:'Prefab variants',entities:[original,replacement],prefabs:[prefab]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'prefab-variants.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 async function exportProject():Promise<Project>{
  const save=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await save).path())!,'utf8'));
 }
 const before=await exportProject();
 const duplicate=group.getByRole('button',{name:'Duplicate prefab Crate',exact:true});
 await duplicate.focus();await page.keyboard.press('Enter');
 await expect(duplicate).toBeFocused();
 const variant=group.locator('.asset-item').filter({has:page.getByText('Crate (copy) · 0 linked',{exact:true})});
 await expect(variant).toBeVisible();
 const copied=await exportProject();
 expect(copied.entities).toEqual(before.entities);
 expect(copied.prefabs).toHaveLength(2);
 expect(copied.prefabs![0]).toEqual(before.prefabs![0]);
 const copy=copied.prefabs![1];
 expect(copy.id).not.toBe(prefab.id);
 expect(copy.source).toEqual(before.prefabs![0].source);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await exportProject()).toEqual(before);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await variant.getByRole('button',{name:'Place linked',exact:true}).click();
 await page.getByRole('button',{name:'Copper finish',exact:true}).click();
 page.once('dialog',dialog=>dialog.accept());
 const placedVariant=group.locator('.asset-item').filter({has:page.getByText('Crate (copy) · 1 linked',{exact:true})});
 await placedVariant.getByRole('button',{name:'Update from selected',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 const reloaded=await exportProject();
 expect(reloaded.prefabs!.find(f=>f.id===prefab.id)).toEqual(before.prefabs![0]);
 expect(reloaded.prefabs!.find(f=>f.id===copy.id)?.source.color).toBe(replacement.color);
 expect(reloaded.entities.find(e=>e.id===original.id)).toEqual(before.entities[0]);
 expect(reloaded.entities.filter(e=>e.prefabId===copy.id).map(e=>[e.name,e.color])).toEqual([['Crate (copy)',replacement.color]]);
});

test('confirmed prefab removal keeps keyboard focus in the library and leaves objects in place',async({page})=>{
 const source={...entity('box'),name:'Crate'},
  prefab:Prefab={id:'retired-crate',name:'Retired crate',source},
  survivor:Prefab={id:'other-crate',name:'Other crate',source};
 const local={...instantiatePrefab(prefab,true),name:'Dock crate'};
 const remote={...instantiatePrefab(prefab,true),name:'Vault crate'};
 const fixture:Project={version:1,name:'Prefab removal',sceneId:'dock',sceneName:'Dock',entities:[local],prefabs:[prefab,survivor],
  levels:[{id:'vault',name:'Vault',entities:[remote]}]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'prefab-removal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const group=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 const remove=group.getByRole('button',{name:'Remove prefab Retired crate',exact:true});
 const next=group.getByRole('button',{name:'Remove prefab Other crate',exact:true});
 await remove.focus();page.once('dialog',d=>d.dismiss());await page.keyboard.press('Enter');
 await expect(remove).toBeFocused();
 page.once('dialog',d=>d.accept());await page.keyboard.press('Space');
 await expect(remove).toHaveCount(0);
 await expect(group).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(group.getByText('Rename saved prefab',{exact:true})).toBeFocused();
 const exportProject=async():Promise<Project>=>{
  const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await saved).path())!,'utf8'));
 };
 const after=await exportProject();
 const detached=(object:typeof local)=>{const {prefabId,...rest}=object;return rest;};
 expect(after.entities).toEqual([detached(local)]);
 expect(switchScene(after,'vault').entities).toEqual([detached(remote)]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await exportProject()).entities).toEqual([local]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(next).toBeEnabled();
 expect(await exportProject()).toEqual(after);
 await next.focus();page.once('dialog',d=>d.accept());await page.keyboard.press('Enter');
 await expect(group).toBeFocused();
 await expect(next).toHaveCount(0);
});
