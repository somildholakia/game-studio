import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {MeshData} from '../src/core/mesh';
import {meshFromObj} from '../src/core/meshOperations';

test('normalize imported-size geometry without changing the object transform or topology',async({page})=>{
 const mesh:MeshData={vertices:[[1,1,0],[5,1,0],[1,3,0]],triangles:[[0,1,2]]};
 const expected:MeshData={vertices:[[-1,0,0],[7,0,0],[-1,4,0]],triangles:mesh.triangles};
 const model={...entity('mesh'),name:'Sizing triangle',mesh,position:[7,0,0] as [number,number,number],scale:[2,1,1] as [number,number,number]};
 const fixture:Project={version:1,name:'Mesh sizing fixture',entities:[model]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'mesh-fit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:model.name,exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Fit mesh size',exact:true});
 const size=panel.getByRole('spinbutton',{name:'Target longest side',exact:true});
 await size.focus({timeout:5000});await size.fill('8');
 const fit=panel.getByRole('button',{name:'Fit longest side',exact:true});
 await fit.focus();await page.keyboard.press('Enter');
 await expect(panel).toContainText('Current size: 8.00 × 4.00 × 0.00');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(panel).toContainText('Current size: 4.00 × 2.00 × 0.00');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(panel).toContainText('Current size: 8.00 × 4.00 × 0.00');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 const download=async(name:string)=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();
  return readFile((await (await pending).path())!);
 };
 const saved:Project=JSON.parse((await download('Export project')).toString());
 expect(saved.entities[0].mesh).toEqual(expected);
 expect(saved.entities[0].position).toEqual(model.position);expect(saved.entities[0].scale).toEqual(model.scale);
 const obj=meshFromObj((await download('Export mesh OBJ')).toString());
 expect(JSON.stringify(obj)).toBe(JSON.stringify(expected));
 const glb=await download('Export mesh GLB (solid material)');
 const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 const accessor=doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION];
 expect(accessor.min).toEqual([-1,0,0]);expect(accessor.max).toEqual([7,4,0]);
});
