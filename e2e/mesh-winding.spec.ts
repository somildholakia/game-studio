import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {MeshData} from '../src/core/mesh';
import {meshFromObj} from '../src/core/meshOperations';

test('repair a mesh’s shared winding without changing its shape or disconnected face',async({page})=>{
 const mesh:MeshData={vertices:[[0,0,1],[1,0,1],[1,1,1],[0,1,1],[2,0,1],[3,0,1],[2,1,1]],triangles:[[0,1,2],[0,3,2],[4,6,5]]};
 const expected:MeshData={...mesh,triangles:[[0,1,2],[0,2,3],[4,6,5]]};
 const model={...entity('mesh'),name:'Winding repair',mesh,position:[1,2,3] as [number,number,number]};
 const bad={...entity('mesh'),name:'Branching edge',mesh:{...mesh,triangles:[...mesh.triangles,[0,2,6]] as MeshData['triangles']}};
 const fixture:Project={version:1,name:'Winding fixture',entities:[model,bad]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'winding.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:model.name,exact:true});
 await object.click();
 const panel=page.getByRole('group',{name:'Mesh operations',exact:true});
 const repair=panel.getByRole('button',{name:'Make face winding consistent',exact:true});
 await repair.focus({timeout:5000});await page.keyboard.press('Enter');await page.keyboard.press('Enter');
 await expect(panel.getByRole('status')).toContainText('already have consistent winding');
 const download=async(name:string)=>{
  const next=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();
  return readFile((await (await next).path())!,'utf8');
 };
 expect(meshFromObj(await download('Export mesh OBJ'))).toEqual(expected);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(meshFromObj(await download('Export mesh OBJ'))).toEqual(mesh);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await page.getByRole('button',{name:bad.name,exact:true}).click();await repair.click();
 await expect(panel.getByRole('alert')).toContainText('more than two faces');
 const saved:Project=JSON.parse(await download('Export project'));
 expect(saved.entities.find(e=>e.id===bad.id)?.mesh).toEqual(bad.mesh);
 expect(saved.entities.find(e=>e.id===model.id)?.mesh).toEqual(expected);
 expect(saved.entities.find(e=>e.id===model.id)?.position).toEqual(model.position);
});
