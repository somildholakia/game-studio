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
 await page.goto('/');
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
 await page.goto('/');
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
