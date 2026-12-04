import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {instantiatePrefab,type Prefab} from '../src/core/prefabs';
import {switchScene} from '../src/core/scenes';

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
 await expect(usage.getByRole('listitem')).toHaveText(['Dock (current): 1 linked instance','Vault: 2 linked instances']);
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
