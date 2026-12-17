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
 await page.goto('/?advanced');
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

test('duplicate a material preset without repainting objects and independently update the variant',async({page})=>{
 const [steel,,,brick]=builtInMaterials;
 const facade={...brick,name:'Facade'};
 const source={...applyMaterial(entity('box'),steel),name:'Variant donor'};
 const earlier={...applyMaterial(entity('box'),facade),name:'Original facade'};
 const fixture:Project={version:1,name:'Material variant fixture',entities:[source,earlier],materialPresets:[facade]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'material-variants.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const select=async(name:string)=>page.getByRole('button',{name,exact:true}).click();
 await select(source.name);
 const library=page.getByRole('group',{name:'Material library',exact:true});
 await library.getByText('Duplicate a saved preset',{exact:true}).click({timeout:4000});
 const name=library.getByRole('textbox',{name:'New copy name',exact:true});
 const duplicate=library.getByRole('button',{name:'Duplicate preset',exact:true});
 await name.fill('fACADE');
 await duplicate.focus();await page.keyboard.press('Enter');
 await expect(library.getByRole('alert')).toHaveText('Duplicate material preset name');
 await name.fill('Facade alt');await duplicate.focus();await page.keyboard.press('Space');
 await expect(library.getByRole('alert')).toHaveCount(0);await expect(name).toBeFocused();
 const applies=library.getByRole('button',{name:'Apply saved Facade alt',exact:true});
 await expect(applies).toBeVisible();
 const download=async():Promise<Project>=>{
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await event).path())!,'utf8'));
 };
 const copy=await download();
 expect(copy.materialPresets).toEqual([facade,{...facade,name:'Facade alt'}]);
 expect(copy.entities).toEqual(fixture.entities);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(applies).toHaveCount(0);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(applies).toBeVisible();
 await library.getByText('Update a saved preset',{exact:true}).click();
 await library.getByRole('combobox',{name:'Saved preset to update',exact:true}).selectOption('Facade alt');
 await library.getByRole('button',{name:'Update preset from this object',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await select(source.name);
 const final=await download();
 expect(final.materialPresets).toEqual([facade,{...steel,name:'Facade alt'}]);
 expect(final.entities).toEqual(fixture.entities);
});

test('transfer one saved preset to another workspace without repainting or overwriting',async({page,browser})=>{
 const [steel,,,brick]=builtInMaterials;
 const original={...brick,name:'Library facade'};
 const source={...applyMaterial(entity('box'),steel),name:'Transfer source'};
 const target={...applyMaterial(entity('box'),steel),name:'Transfer target'};
 const load=async(view:typeof page,object:typeof source,presets?:Project['materialPresets'])=>{
  const fixture:Project={version:1,name:object.name,entities:[object],materialPresets:presets};
  await view.goto('/?advanced');
  await view.locator('header input[type=file]').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await view.getByRole('button',{name:object.name,exact:true}).click();
  return view.getByRole('group',{name:'Material library',exact:true});
 };
 const library=await load(page,source,[original]);
 const pending=page.waitForEvent('download');
 await library.getByRole('button',{name:'Download saved Library facade',exact:true}).click();
 const file=await pending,bytes=await readFile((await file.path())!);
 expect(JSON.parse(bytes.toString())).toEqual({format:'game-studio-material-preset',version:1,preset:original});
 const isolated=await browser.newContext();
 try{
  const view=await isolated.newPage();
  const recipient=await load(view,target);
  const transfer=recipient.getByText('Transfer a material preset',{exact:true});await transfer.click();
  const inspect=recipient.getByRole('button',{name:'Inspect material preset JSON',exact:true});
  const add=recipient.getByRole('button',{name:'Add validated preset',exact:true});
  const imported=recipient.getByRole('button',{name:'Apply saved Library facade',exact:true});
  async function choose(){
   const chooser=view.waitForEvent('filechooser');
   await inspect.focus();await view.keyboard.press('Enter');
   await (await chooser).setFiles({name:file.suggestedFilename(),mimeType:'application/json',buffer:bytes});
   await expect(add).toBeVisible();await expect(inspect).toBeFocused();
  }
  await choose();await expect(imported).toHaveCount(0);
  await add.focus();await view.keyboard.press('Space');await expect(imported).toBeVisible();await expect(inspect).toBeFocused();
  await choose();await add.click();await expect(recipient.getByRole('alert')).toHaveText('Duplicate material preset name');
  await view.getByRole('button',{name:'Undo',exact:true}).click();await expect(imported).toHaveCount(0);
  await view.getByRole('button',{name:'Redo',exact:true}).click();await expect(imported).toBeVisible();
  const saved=view.waitForEvent('download');await view.getByRole('button',{name:'Export project',exact:true}).click();
  const reopened:Project=JSON.parse(await readFile((await (await saved).path())!,'utf8'));
  expect(reopened.materialPresets).toEqual([original]);expect(reopened.entities).toEqual([target]);
 }finally{await isolated.close();}
});
