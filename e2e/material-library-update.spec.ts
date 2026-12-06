import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {applyMaterial,builtInMaterials} from '../src/core/materialLibrary';
import {entity,type Project} from '../src/core/project';

test('update a reusable preset without repainting objects; reapply explicitly after reopening',async({page})=>{
 const [steel,clay,,brick]=builtInMaterials;
 const source={...applyMaterial(entity('box'),brick),name:'Edited facade'};
 const existing={...applyMaterial(entity('box'),steel),name:'Earlier copy'};
 const accent={...clay,name:'Accent'};
 const savedPreset={...steel,name:'Facade'};
 const fixture:Project={version:1,name:'Update material fixture',entities:[source,existing],materialPresets:[accent,savedPreset]};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'materials.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const openObject=async(name:string)=>{await page.getByRole('button',{name,exact:true}).click();};
 const library=page.getByRole('group',{name:'Material library',exact:true});
 await openObject(source.name);
 await library.getByText('Update a saved preset',{exact:true}).click({timeout:5000});
 await library.getByRole('combobox',{name:'Saved preset to update',exact:true}).selectOption('Facade');
 const update=library.getByRole('button',{name:'Update preset from this object',exact:true});
 await update.click();await update.click();
 const color=page.getByLabel('Color',{exact:true});
 async function verifyAppliedColor(expected:string){
  await openObject(existing.name);
  await expect(color).toHaveValue(steel.color);
  await library.getByRole('button',{name:'Apply saved Facade',exact:true}).click();
  await expect(color).toHaveValue(expected);
  // Undo the actual paint only when it changes the object.
  if(expected!==steel.color)await page.getByRole('button',{name:'Undo',exact:true}).click();
 }
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 const download=async():Promise<Project>=>{
  const event=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await event).path())!,'utf8'));
 };
 expect((await download()).materialPresets).toEqual(fixture.materialPresets);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await verifyAppliedColor(brick.color);
 const project=await download();
 expect(project.materialPresets).toEqual([accent,{...brick,name:'Facade'}]);
 expect(project.entities.find(e=>e.id===existing.id)?.material).toEqual(existing.material);
 expect(project.entities.find(e=>e.id===source.id)?.material).toEqual(source.material);
});
