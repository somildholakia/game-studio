import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {meshFromObj} from '../src/core/meshOperations';

test('keyboard OBJ import edits the selected mesh once and retains the trigger',async({page})=>{
 const initial=meshFromObj('v 0 0 1\nv 1 0 1\nv 0 1 1\nf 1 2 3\n');
 const incoming='v 0 0 1\nv 4 0 1\nv 0 3 1\nf 1 2 3\n';
 const target={...entity('mesh'),name:'Editable target',mesh:initial,position:[1,2,3] as [number,number,number]};
 const other={...entity('mesh'),name:'Other object',mesh:initial};
 const fixture:Project={version:1,name:'OBJ keyboard fixture',entities:[target,other]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'mesh.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:target.name,exact:true}).click();
 const trigger=page.getByRole('button',{name:'Import mesh OBJ',exact:true});
 const select=async(key:string,body:string)=>{
  await trigger.focus();
  const chooser=page.waitForEvent('filechooser');
  await page.keyboard.press(key);
  await (await chooser).setFiles({name:'edited.obj',mimeType:'text/plain',buffer:Buffer.from(body)});
 };
 await select('Enter','not a mesh');
 await expect(page.getByText(/Unsupported OBJ statement: not/)).toBeVisible();
 await expect(trigger).toBeFocused();
 await select('Space',incoming);
 await expect(trigger).toBeFocused();
 const download=async(name:string)=>{
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name,exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 expect(meshFromObj(await download('Export mesh OBJ'))).toEqual(meshFromObj(incoming));
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(meshFromObj(await download('Export mesh OBJ'))).toEqual(initial);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 const project:Project=JSON.parse(await download('Export project'));
 expect(project.entities.find(e=>e.id===target.id)).toMatchObject({mesh:meshFromObj(incoming),position:target.position});
 expect(project.entities.find(e=>e.id===other.id)?.mesh).toEqual(initial);
});
