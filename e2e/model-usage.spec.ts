import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {meshToGlb} from '../src/core/glbExport';
import {orderedScenes} from '../src/core/scenes';
import {entity,type Project} from '../src/core/project';

test('find model dependencies across inactive levels and prefab definitions without editing',async({page})=>{
 function modelAsset(name:string,color:string){
  const bytes=meshToGlb({...entity('mesh'),color});
  return {id:'sha256:'+createHash('sha256').update(bytes).digest('hex'),format:'glb' as const,name,data:Buffer.from(bytes).toString('base64')};
 }
 const used=modelAsset('Warehouse.glb','#2277bb'),unused=modelAsset('Spare.glb','#e22571');
 const model=(id:string)=>({...entity('model'),id,assetId:used.id,name:id});
 const fixture:Project={version:1,name:'Model library usage',sceneId:'shop',sceneName:'Warehouse',
  sceneOrder:['warehouse','shop'],assets:[used,unused],entities:[model('Shop display')],
  levels:[{id:'warehouse',name:'Warehouse',entities:[model('Warehouse display A'),model('Warehouse display B')]}],
  prefabs:[{id:'display-prefab',name:'Reusable display',source:model('Prefab source')}]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'model-usage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const models=page.getByRole('group',{name:'3D models',exact:true});
 const toggle=models.getByRole('button',{name:'Show usage for Warehouse.glb',exact:true});
 const exportBytes=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 const before=await exportBytes();
 await expect(toggle).toBeVisible();
 await expect(models.getByRole('button',{name:'Remove Warehouse.glb',exact:true})).toBeDisabled();
 await expect(models.getByRole('button',{name:'Remove Spare.glb',exact:true})).toBeEnabled();
 await toggle.focus();await page.keyboard.press('Enter');
 const opened=models.getByRole('button',{name:'Hide usage for Warehouse.glb',exact:true});
 await expect(opened).toBeFocused();await expect(opened).toHaveAttribute('aria-expanded','true');
 const usage=models.getByRole('list',{name:'Model usage for Warehouse.glb',exact:true});
 await expect(usage.getByRole('listitem')).toHaveText(['Warehouse: 2 objects Inspect object','Warehouse (current): 1 object Inspect object','Prefab: Reusable display']);
 await page.keyboard.press('Enter');await expect(toggle).toBeFocused();await expect(usage).toHaveCount(0);
 expect(await exportBytes()).toBe(before);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await models.getByRole('button',{name:'Show usage for Warehouse.glb',exact:true}).click();
 await expect(usage.getByRole('listitem')).toHaveText(['Warehouse: 2 objects Inspect object','Warehouse (current): 1 object Inspect object','Prefab: Reusable display']);
 expect(await exportBytes()).toBe(before);
 const jump=usage.getByRole('button',{name:'Inspect first model instance in level 1: Warehouse',exact:true});
 await jump.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Inspector',exact:true})).toBeFocused();
 const inspector=page.getByRole('complementary',{name:'Inspector',exact:true});
 await expect(inspector.getByRole('textbox',{name:'Name',exact:true})).toHaveValue('Warehouse display A');
 const prior:Project=JSON.parse(before),after:Project=JSON.parse(await exportBytes());
 expect(after.sceneId).toBe('warehouse');
 expect(orderedScenes(after)).toEqual(orderedScenes(prior));
 expect(after.assets).toEqual(prior.assets);expect(after.prefabs).toEqual(prior.prefabs);
 const current=usage.getByRole('button',{name:'Inspect first model instance in level 2: Warehouse',exact:true});
 await current.focus();await page.keyboard.press('Space');
 await expect(inspector.getByRole('textbox',{name:'Name',exact:true})).toHaveValue('Shop display');
});

test('download the original imported GLB and reimport it into a separate workspace',async({page,browser})=>{
 const original=Buffer.from(meshToGlb({...entity('mesh'),color:'#2c889e'}));
 const modelFile={name:'Signal arch.glb',mimeType:'model/gltf-binary',buffer:original};
 await page.goto('/?advanced');
 const models=page.getByRole('group',{name:'3D models',exact:true});
 const importButton=models.getByRole('button',{name:'Import GLB',exact:true});
 await expect(importButton).toBeVisible();
 await importButton.focus();
 const rejectedChooser=page.waitForEvent('filechooser');await page.keyboard.press('Enter');
 await (await rejectedChooser).setFiles({...modelFile,name:'Invalid fixture.glb',buffer:Buffer.from('not a GLB')});
 await expect(page.getByRole('alert').filter({hasText:'Unsupported or malformed GLB'})).toBeVisible();
 await expect(models.getByText('Invalid fixture.glb',{exact:true})).toHaveCount(0);
 await expect(importButton).toBeFocused();
 const chooser=page.waitForEvent('filechooser');await page.keyboard.press('Space');
 await (await chooser).setFiles(modelFile);
 await expect(importButton).toBeFocused();
 await expect(models.getByText(modelFile.name,{exact:true})).toBeVisible();
 const currentExport=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 const before=await currentExport();
 const action=models.getByRole('button',{name:'Download original GLB for Signal arch.glb',exact:true});
 await expect(action).toBeVisible();
 const pending=page.waitForEvent('download');
 await action.focus();await page.keyboard.press('Enter');await expect(action).toBeFocused();
 const saved=await pending,filename=saved.suggestedFilename();expect(filename).toBe('Signal_arch.glb');
 const result=await readFile((await saved.path())!);expect(result).toEqual(original);
 expect(await currentExport()).toBe(before);
 const url=page.url();await page.close();
 const separate=await browser.newPage();
 try{
  await separate.goto(url);
  const library=separate.getByRole('group',{name:'3D models',exact:true});
  await library.locator('input[type=file]').setInputFiles({...modelFile,name:filename,buffer:result});
  await expect(library.getByText(filename,{exact:true})).toBeVisible();
  const exported=separate.waitForEvent('download');
  await separate.getByRole('button',{name:'Export project',exact:true}).click();
  const reimported:Project=JSON.parse(await readFile((await (await exported).path())!,'utf8'));
  const previous:Project=JSON.parse(before);
  expect(reimported.assets).toEqual(previous.assets?.map(asset=>({...asset,name:filename})));
 }finally{await separate.close();}
});

test('a delayed GLB cannot add assets to a workspace opened during the read',async({page})=>{
 await page.addInitScript(()=>{
  const read=File.prototype.arrayBuffer;
  Object.assign(window,{resolveModelRead:null});
  File.prototype.arrayBuffer=function(){
   if(this.name!=='Delayed fixture.glb')return read.call(this);
   return new Promise((resolve,reject)=>{
    Object.assign(window,{resolveModelRead:async()=>{await read.call(this).then(resolve,reject);}});
   });
  };
 });
 await page.goto('/?advanced');
 const models=page.getByRole('group',{name:'3D models',exact:true});
 const pick=models.getByRole('button',{name:'Import GLB',exact:true});
 const modelInput=models.locator('input[type=file]');
 const payload={name:'Delayed fixture.glb',mimeType:'model/gltf-binary',buffer:Buffer.from(meshToGlb(entity('mesh')))};
 await modelInput.setInputFiles(payload);
 await expect(pick).toHaveAttribute('aria-busy','true');
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await expect(page.locator('header')).toContainText('Treasure Run');
 await page.evaluate(async()=>{await (window as unknown as {resolveModelRead:()=>Promise<void>}).resolveModelRead();});
 await expect(page.getByText('Workspace changed while reading the GLB. No model was added. Choose the file again to import it here.',{exact:true})).toBeVisible();
 await expect(pick).toHaveAttribute('aria-busy','false');
 await expect(models.getByText(payload.name,{exact:true})).toHaveCount(0);
 async function dump():Promise<Project>{
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 }
 expect((await dump()).assets??[]).toEqual([]);
 await modelInput.setInputFiles({...payload,name:'Chosen for Treasure Run.glb'});
 await expect(models.getByText('Chosen for Treasure Run.glb',{exact:true})).toBeVisible();
 await models.getByRole('button',{name:'Place',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 const saved=await dump();
 expect(saved.assets?.map(a=>a.name)).toEqual(['Chosen for Treasure Run.glb']);
 expect(saved.entities.find(e=>e.assetId===saved.assets?.[0].id)?.name).toBe('Chosen for Treasure Run.glb');
});
