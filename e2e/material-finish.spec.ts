import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {defaultTexture} from '../src/core/textures';

test('reuse only the material finish, retaining target texture and geometry in project and GLB export',async({page})=>{
 const target={...entity('mesh'),id:'target',name:'Textured block',color:'#4488bb',material:{metallic:.1,roughness:.9,emissive:'#000000',texture:{...defaultTexture,repeatU:4}}};
 const donor={...entity('mesh'),id:'first',name:'Finish sample',material:{metallic:.3,roughness:.7,emissive:'#118844'}};
 const chosen={...entity('mesh'),id:'second',name:'Finish sample',material:{metallic:.8,roughness:.2,emissive:'#cc0000',texture:{...defaultTexture,repeatU:6}}};
 const p:Project={version:1,name:'Finish workshop',entities:[target,donor,chosen]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'finish.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 const object=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:target.name,exact:true});
 const material=page.getByRole('group',{name:'Material Studio',exact:true});
 const reveal=material.getByRole('button',{name:'Reuse material finish',exact:true});
 const source=material.getByRole('combobox',{name:'Finish source',exact:true});
 const apply=material.getByRole('button',{name:'Apply material finish',exact:true});
 async function file(name:string){
  const pending=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();
  return readFile((await (await pending).path())!);
 }
 async function glb(){
  const bytes=await file('Export mesh GLB (solid material)');
  const length=bytes.readUInt32LE(12);
  return {doc:JSON.parse(bytes.subarray(20,20+length).toString('utf8')),geometry:bytes.subarray(28+length)};
 }
 await object.click();
 const initial=await glb();await reveal.click();await expect(apply).toBeDisabled();
 await source.selectOption({label:'Finish sample (object 2)'});await expect(source).toHaveValue('second');
 expect((await glb()).doc.materials).toEqual(initial.doc.materials);
 await apply.focus();await page.keyboard.press('Enter');await expect(apply).toBeFocused();await expect(apply).toBeDisabled();
 await page.keyboard.press('Space');
 const changed=await glb();
 expect(changed.doc.materials[0]).toMatchObject({pbrMetallicRoughness:{metallicFactor:.8,roughnessFactor:.2,baseColorFactor:initial.doc.materials[0].pbrMetallicRoughness.baseColorFactor}});
 expect(changed.doc.materials[0].emissiveFactor[0]).toBeGreaterThan(.5);
 expect(changed.geometry).toEqual(initial.geometry);
 await page.getByRole('button',{name:'Undo',exact:true}).click();expect((await glb()).doc.materials).toEqual(initial.doc.materials);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 expect((await glb()).doc.materials).toEqual(changed.doc.materials);
 const saved:Project=JSON.parse((await file('Export project')).toString('utf8'));
 expect(saved.entities).toEqual([{...target,material:{...chosen.material,texture:target.material.texture}},donor,chosen]);
});
