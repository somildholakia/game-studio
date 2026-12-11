import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {meshToGlb} from '../src/core/glbExport';
import {entity,type Project} from '../src/core/project';

test('recovering a stale tab preserves both sets of edits and keeps the current saved revision',async({page,context})=>{
 await page.goto('/');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const stale=await context.newPage();
 try{
  await stale.goto('/');
  await expect(stale.locator('footer')).toContainText('Saved on this device');
  await page.getByRole('button',{name:'+ cylinder',exact:true}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await stale.getByRole('button',{name:'+ sphere',exact:true}).click();
  await expect(stale.locator('footer')).toContainText('Autosave disabled');
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toBeVisible();

  const recover=stale.getByRole('button',{name:'Keep a copy and reopen saved workspace',exact:true});
  await recover.focus();await stale.keyboard.press('Enter');
  await expect(stale.locator('footer')).toContainText('Reopened the saved workspace.');
  await expect(stale.getByRole('heading',{name:'Workspace',exact:true})).toBeFocused();
  await expect(stale.locator('footer')).toContainText('Saved on this device');
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
  await expect(stale.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await expect(recover).toHaveCount(0);

  const library=stale.getByRole('group',{name:'Project library',exact:true});
  const copy=library.locator('.asset-item').filter({hasText:/Untitled world \(recovery .*Z\)/});
  await expect(copy).toHaveCount(1);
  // Reopening the winner did not rewrite its revision; the winning tab can keep editing.
  await page.getByRole('button',{name:'+ cone',exact:true}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await stale.reload();
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'cone',exact:true})).toBeVisible();
  await expect(copy).toHaveCount(1);

  stale.once('dialog',dialog=>void dialog.accept());
  await copy.getByRole('button',{name:'Open',exact:true}).click();
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toHaveCount(0);
  await expect(stale.getByRole('button',{name:'cone',exact:true})).toHaveCount(0);
  await expect(stale.locator('header')).toContainText('Untitled world');
 }finally{await stale.close();}
});

test('the editor saves and reloads with IndexedDB while the old storage read is denied',async({page})=>{
 await page.addInitScript(()=>{
  const getItem=Storage.prototype.getItem;
  Storage.prototype.getItem=function(this:Storage,key:string){
   if(key==='game-studio:project:v1'){
    document.documentElement.setAttribute('data-legacy-read-denied','true');
    throw new DOMException('Legacy storage denied','SecurityError');
   }
   return getItem.call(this,key);
  };
 });
 await page.goto('/');
 await expect(page.locator('html')).toHaveAttribute('data-legacy-read-denied','true');
 const footer=page.locator('footer');
 await expect(footer).toContainText('Saved on this device');
 await page.getByRole('button',{name:'+ cylinder',exact:true}).click();
 await expect(page.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 await page.reload();
 await expect(page.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 await expect(page.locator('html')).not.toHaveAttribute('data-legacy-read-denied','true');
});

test('download a named saved copy without disturbing the active workspace or its undo history',async({page,browser})=>{
 await page.goto('/');
 const footer=page.locator('footer');
 await expect(footer).toContainText('Saved on this device');
 const library=page.getByRole('group',{name:'Project library',exact:true});
 const object=(name:string)=>page.getByRole('button',{name,exact:true});
 await object('+ cylinder').click();
 await library.getByRole('textbox',{name:'Project name',exact:true}).fill('Saved workshop');
 await library.getByRole('button',{name:'Save project copy',exact:true}).click();
 const rename=library.getByRole('button',{name:'Rename saved copy Saved workshop',exact:true});
 await rename.click();
 await library.getByRole('textbox',{name:'New library label',exact:true}).fill('Blueprint archive');
 await library.getByRole('button',{name:'Save library label',exact:true}).click();
 const action=library.getByRole('button',{name:'Download saved copy Blueprint archive as JSON',exact:true});
 await expect(action).toBeVisible();

 await object('+ sphere').click();
 await expect(object('sphere')).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 const pending=page.waitForEvent('download');
 await action.focus();await page.keyboard.press('Enter');
 const downloaded=await pending;
 expect(downloaded.suggestedFilename()).toBe('Blueprint-archive.game-studio.json');
 const bytes=await readFile((await downloaded.path())!);
 const saved=JSON.parse(bytes.toString());
 expect(saved.name).toBe('Saved workshop');
 expect(saved.entities.some((entity:{name:string})=>entity.name==='cylinder')).toBe(true);
 expect(saved.entities.some((entity:{name:string})=>entity.name==='sphere')).toBe(false);
 await expect(action).toBeFocused();
 await expect(page.locator('header')).toContainText('Untitled world');
 await expect(object('sphere')).toBeVisible();
 await object('Undo').click();
 await expect(object('sphere')).toHaveCount(0);
 await expect(object('cylinder')).toBeVisible();
 await object('Redo').click();
 await expect(footer).toContainText('Saved on this device');
 await page.reload();
 await expect(object('sphere')).toBeVisible();

 const fresh=await browser.newContext();
 try{
  const other=await fresh.newPage();
  await other.goto(new URL('/',page.url()).href);
  await other.locator('header input[type=file]').setInputFiles({name:'saved.game-studio.json',mimeType:'application/json',buffer:bytes});
  await expect(other.locator('header')).toContainText('Saved workshop');
  await expect(other.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(other.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
 }finally{await fresh.close();}
});

test('saved copy rename restores the exact row focus after Escape, Cancel and keyboard save',async({page})=>{
 await page.goto('/');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const library=page.getByRole('group',{name:'Project library',exact:true});
 const name=library.getByRole('textbox',{name:'Project name',exact:true});
 const save=library.getByRole('button',{name:'Save project copy',exact:true});
 for(const label of ['First copy','Second copy']){await name.fill(label);await save.click();}
 const first=library.getByRole('button',{name:'Rename saved copy First copy',exact:true});
 const second=library.getByRole('button',{name:'Rename saved copy Second copy',exact:true});
 const input=library.getByRole('textbox',{name:'New library label',exact:true});
 await second.focus();await page.keyboard.press('Enter');
 await expect(input).toBeFocused();
 await input.fill('Uncommitted label');await input.press('Escape');
 await expect(input).toHaveCount(0);
 await expect(second).toBeFocused();
 await expect(first).toBeVisible();

 await page.keyboard.press('Enter');
 await expect(input).toBeFocused();
 await library.getByRole('button',{name:'Cancel rename',exact:true}).click();
 await expect(second).toBeFocused();

 await page.keyboard.press('Enter');await input.fill('Renamed second copy');await input.press('Enter');
 const renamed=library.getByRole('button',{name:'Rename saved copy Renamed second copy',exact:true});
 await expect(renamed).toBeFocused();
 await expect(first).toBeVisible();
 await expect(page.locator('header')).toContainText('Untitled world');
 await page.reload();
 await expect(renamed).toBeVisible();
 await expect(first).toBeVisible();
});

test('late project file reads cannot overwrite a new import or workspace edits',async({page})=>{
 await page.addInitScript(()=>{
  const read=File.prototype.text;
  const waits:Record<string,()=>Promise<void>>={};
  Object.assign(window,{releaseProjectFile:waits});
  File.prototype.text=function(){
   if(!this.name.endsWith('-pending.json'))return read.call(this);
   return new Promise((resolve,reject)=>{
    waits[this.name]=async()=>{await read.call(this).then(resolve,reject);};
   });
  };
 });
 await page.goto('/');
 const input=page.locator('header input[type=file]');
 const header=page.locator('header');
 const previous=await header.locator('span').first().textContent();
 async function choose(name:string,title:string){
  await input.setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,name:title,entities:[]}))});
 }
 async function release(name:string){
  await page.evaluate(async name=>{
   const callbacks=(window as unknown as {releaseProjectFile:Record<string,()=>Promise<void>>}).releaseProjectFile;
   await callbacks[name]();
  },name);
 }
 await choose('old-pending.json','Superseded project');
 await choose('current.json','Newest project');
 await expect(header).toContainText('Newest project');
 await release('old-pending.json');
 await expect(header).toContainText('Newest project');
 await choose('edits-pending.json','Replacement project');
 await page.getByRole('button',{name:'+ sphere',exact:true}).click();
 await release('edits-pending.json');
 await expect(page.getByText('Workspace changed while reading the project. Your current work was kept. Choose the file again to import it.',{exact:true})).toBeVisible();
 await expect(header).toContainText('Newest project');
 await expect(page.getByRole('button',{name:'sphere',exact:true})).toBeVisible();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.name).toBe('Newest project');
 expect(saved.entities.map((e:{kind:string})=>e.kind)).toEqual(['sphere']);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(header).toContainText(previous??'Untitled world');
 await choose('edits-pending.json','Replacement project');
 await release('edits-pending.json');
 await expect(header).toContainText('Replacement project');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(header).toContainText('Replacement project');

 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await choose('play-pending.json','Would interrupt play');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 2');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 await release('play-pending.json');
 await expect(page.getByText('Workspace changed while reading the project. Your current work was kept. Choose the file again to import it.',{exact:true})).toBeVisible();
 await expect(header).toContainText('Treasure Run');
});

test('overlapping GLB and project imports protect the first completed workspace change in either order',async({page})=>{
 await page.addInitScript(()=>{
  const readModel=File.prototype.arrayBuffer,readProject=File.prototype.text;
  const pending:Record<string,()=>Promise<void>>={};
  Object.assign(window,{releaseImport:pending});
  File.prototype.arrayBuffer=function(){
   if(this.name!=='slow-model.glb')return readModel.call(this);
   return new Promise((resolve,reject)=>{
    pending.model=async()=>{await readModel.call(this).then(resolve,reject);};
   });
  };
  File.prototype.text=function(){
   if(this.name!=='slow-project.json')return readProject.call(this);
   return new Promise((resolve,reject)=>{
    pending.project=async()=>{await readProject.call(this).then(resolve,reject);};
   });
  };
 });
 await page.goto('/');
 const models=page.getByRole('group',{name:'3D models',exact:true});
 const importButton=models.getByRole('button',{name:'Import GLB',exact:true});
 const header=page.locator('header');
 const bytes=Buffer.from(meshToGlb(entity('mesh')));
 async function queuePair(name:string){
  await models.locator('input[type=file]').setInputFiles({name:'slow-model.glb',mimeType:'model/gltf-binary',buffer:bytes});
  await expect(importButton).toHaveAttribute('aria-busy','true');
  await header.locator('input[type=file]').setInputFiles({name:'slow-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,name,entities:[]}))});
 }
 async function release(which:'model'|'project'){
  await page.evaluate(async which=>{
   const pending=(window as unknown as {releaseImport:Record<string,()=>Promise<void>>}).releaseImport;
   await pending[which]();
  },which);
 }
 async function exported():Promise<Project>{
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 }
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await queuePair('Should not erase the model');
 await release('model');
 await expect(models.getByText('slow-model.glb',{exact:true})).toBeVisible();
 await release('project');
 await expect(page.getByText('Workspace changed while reading the project. Your current work was kept. Choose the file again to import it.',{exact:true})).toBeVisible();
 const modelFirst=await exported();
 expect(modelFirst.name).toBe('Treasure Run');
 expect(modelFirst.assets?.map(asset=>asset.name)).toEqual(['slow-model.glb']);

 await queuePair('JSON wins');
 await release('project');
 await expect(header).toContainText('JSON wins');
 await release('model');
 await expect(page.getByText('Workspace changed while reading the GLB. No model was added. Choose the file again to import it here.',{exact:true})).toBeVisible();
 await expect(importButton).toHaveAttribute('aria-busy','false');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 const projectFirst=await exported();
 expect(projectFirst.name).toBe('JSON wins');
 expect(projectFirst.assets??[]).toEqual([]);
});
