import {expect,test,type Locator,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {cubeMesh} from '../src/core/mesh';

async function capture(page:Page){
 return (await page.locator('canvas').screenshot()).toString('base64');
}
async function texturePixels(page:Page,after:string,before=after){
 return page.evaluate(async pair=>{
  const decode=async (base64:string)=>{
   const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;
  };
  const [a,b]=await Promise.all(pair.map(decode));
  const stripe=(data:Uint8ClampedArray,i:number)=>data[i]>data[i+1]+32&&data[i]>data[i+2]+28;
  let beforeCount=0,afterCount=0,changed=0;
  for(let i=0;i<b.length;i+=4){
   const x=stripe(a,i),y=stripe(b,i);
   if(x)beforeCount++;
   if(y)afterCount++;
   if(x!==y)changed++;
  }
  return {afterCount,changed:a.length===b.length&&beforeCount>100&&afterCount>100?changed:0};
 },[before,after]);
}
async function renderedSample(page:Page){
 let sample='';
 await expect.poll(async()=>{sample=await capture(page);return (await texturePixels(page,sample)).afterCount;},{timeout:15000}).toBeGreaterThan(100);
 return sample;
}
async function changedPixels(page:Page,before:string){
 return (await texturePixels(page,await capture(page),before)).changed;
}
async function download(page:Page,button:Locator){
 const pending=page.waitForEvent('download');await button.click();
 return (await (await pending).path())!;
}
async function glbUv(page:Page){
 const bytes=await readFile(await download(page,page.getByRole('button',{name:'Export mesh GLB (solid material)',exact:true})));
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString('utf8'));
 const accessor=doc.accessors[doc.meshes[0].primitives[0].attributes.TEXCOORD_0];
 expect(accessor.count).toBe(36);
 const at=28+length+doc.bufferViews[accessor.bufferView].byteOffset+(accessor.byteOffset??0);
 return Array.from({length:6},(_,i)=>bytes.readFloatLE(at+i*4));
}

test('adjust texture placement in the real editor and preserve render and model data in exports',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',err=>errors.push(err.message));
 const fixture={version:1,name:'UV workshop',entities:[
  {id:'ground',name:'Ground',kind:'ground',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#525a66'},
  {id:'player',name:'Player',kind:'box',role:'player',position:[0,.75,0],rotation:[0,0,0],scale:[1,1,1],color:'#5689bf'},
  {id:'mesh',name:'UV sample',kind:'mesh',position:[0,2,3],rotation:[0,0,0],scale:[2,2,2],color:'#ffffff',mesh:cubeMesh(),uvProjection:'xy',
   material:{metallic:0,roughness:1,emissive:'#000000',texture:{pattern:'stripes',color:'#d2183a',repeatU:1,repeatV:1}}},
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'uv.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const sample=page.getByRole('button',{name:'UV sample',exact:true});
 await sample.click();await page.getByRole('button',{name:'select',exact:true}).click();
 await page.getByRole('button',{name:'Frame selection',exact:true}).click();
 const panel=page.getByRole('group',{name:'Mesh texture placement',exact:true});
 const rotation=panel.getByLabel('UV rotation'),scale=panel.getByLabel('U scale'),offset=panel.getByLabel('U offset'),apply=panel.getByRole('button',{name:'Apply UV placement',exact:true});
 const html=page.getByRole('button',{name:'Export playable HTML',exact:true});
 const beforePath=testInfo.outputPath('unadjusted.html'),afterPath=testInfo.outputPath('adjusted.html');
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await copyFile(await download(page,html),beforePath);
 const before=await renderedSample(page);
 await scale.fill('17');await apply.click();
 expect(await scale.evaluate((input:HTMLInputElement)=>input.validity.rangeOverflow)).toBe(true);
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await scale.fill('1.5');await offset.fill('.125');await rotation.selectOption('90');
 await apply.focus();await page.keyboard.press('Enter');
 await expect(apply).toBeFocused();
 expect(await glbUv(page)).toEqual([1.125,1.25,1.125,-.25,.125,-.25]);
 await expect.poll(()=>changedPixels(page,before),{timeout:15000}).toBeGreaterThan(150);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(scale).toHaveValue('1');await expect(rotation).toHaveValue('0');
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(offset).toHaveValue('0.125');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await sample.click();await expect(rotation).toHaveValue('90');
 await copyFile(await download(page,html),afterPath);
 await panel.getByRole('button',{name:'Reset UV placement',exact:true}).click();
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 const offline=await page.context().newPage();
 await page.context().setOffline(true);
 await offline.goto(pathToFileURL(beforePath).href);
 await expect(offline.locator('#hud')).toContainText('Collectibles 0 / 0');
 const offlineBefore=await renderedSample(offline);
 await offline.goto(pathToFileURL(afterPath).href);
 await expect(offline.locator('#hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(()=>changedPixels(offline,offlineBefore),{timeout:15000}).toBeGreaterThan(100);
 expect(errors).toEqual([]);
});

test('mirror each texture axis without changing the mesh or its placement',async({page})=>{
 const mesh={id:'mesh',name:'Mirrored label',kind:'mesh',position:[3,2,1],rotation:[0,0,0],scale:[2,2,2],color:'#ffffff',mesh:cubeMesh(),uvProjection:'xy'};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'mirror-label.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,name:'UV mirror',entities:[mesh]}))});
 const object=page.getByRole('button',{name:mesh.name,exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Mesh texture placement',exact:true});
 const horizontal=panel.getByRole('checkbox',{name:'Mirror texture horizontally',exact:true});
 const vertical=panel.getByRole('checkbox',{name:'Mirror texture vertically',exact:true});
 const apply=panel.getByRole('button',{name:'Apply UV placement',exact:true});
 await horizontal.focus({timeout:5000});await page.keyboard.press('Space');
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await apply.focus();await page.keyboard.press('Enter');
 expect(await glbUv(page)).toEqual([1,1,0,1,0,0]);
 await vertical.check();await apply.click();
 expect(await glbUv(page)).toEqual([1,0,0,0,0,1]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(horizontal).toBeChecked();await expect(vertical).not.toBeChecked();
 expect(await glbUv(page)).toEqual([1,1,0,1,0,0]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(horizontal).toBeChecked();await expect(vertical).toBeChecked();
 expect(await glbUv(page)).toEqual([1,0,0,0,0,1]);
 const saved=JSON.parse(await readFile(await download(page,page.getByRole('button',{name:'Export project',exact:true})),'utf8'));
 expect(saved.entities[0]).toMatchObject({...mesh,uvTransform:{scaleU:1,scaleV:1,offsetU:0,offsetV:0,rotation:0,flipU:true,flipV:true}});
 await panel.getByRole('button',{name:'Reset UV placement',exact:true}).click();
 await expect(horizontal).not.toBeChecked();await expect(vertical).not.toBeChecked();
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
});

test('load a UV recipe into a draft then apply it without changing either mesh',async({page})=>{
 const {entity}=await import('../src/core/project');
 const donor={...entity('mesh'),name:'Pattern sample',uvProjection:'xz' as const,uvTransform:{scaleU:1,scaleV:1,offsetU:0,offsetV:0,rotation:0 as const,flipU:true}};
 const target={...entity('mesh'),name:'Target mesh',position:[3,2,1] as [number,number,number],uvProjection:'xy' as const};
 const spare={...entity('mesh'),name:'Unconfigured mesh'};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'uv-reuse.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,name:'UV transfer',entities:[donor,target,spare]}))});
 const object=page.getByRole('button',{name:'Target mesh',exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Mesh texture placement',exact:true});
 await panel.getByText('Reuse UV placement from another mesh',{exact:true}).click();
 const selector=panel.getByRole('combobox',{name:'UV source mesh',exact:true});
 await expect(selector.locator('option')).toHaveText(['Choose a mesh','Pattern sample · mesh 1']);
 await selector.selectOption(donor.id);
 const load=panel.getByRole('button',{name:'Load UV placement into draft',exact:true}),apply=panel.getByRole('button',{name:'Apply UV placement',exact:true});
 const mirror=panel.getByRole('checkbox',{name:'Mirror texture horizontally',exact:true});
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await load.focus();await page.keyboard.press('Enter');await expect(load).toBeFocused();
 await expect(mirror).toBeChecked();
 expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await apply.click();
 expect(await glbUv(page)).toEqual([1,1,0,1,0,0]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(mirror).not.toBeChecked();expect(await glbUv(page)).toEqual([0,1,1,1,1,0]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(mirror).toBeChecked();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(mirror).toBeChecked();await expect(panel.getByRole('combobox',{name:'UV projection',exact:true})).toHaveValue('xy');
 expect(await glbUv(page)).toEqual([1,1,0,1,0,0]);
 const saved=JSON.parse(await readFile(await download(page,page.getByRole('button',{name:'Export project',exact:true})),'utf8'));
 expect(saved.entities).toEqual([donor,{...target,uvTransform:donor.uvTransform},spare]);
});

test('discard donor or invalid UV drafts without replacing the applied GLB coordinates or adding history',async({page})=>{
 const {entity}=await import('../src/core/project');
 const donor={...entity('mesh'),name:'Copy sample',uvProjection:'xz' as const,uvTransform:{scaleU:1,scaleV:1,offsetU:0,offsetV:0,rotation:90 as const,flipU:true}};
 const target={...entity('mesh'),name:'Original label',uvProjection:'xy' as const,uvTransform:{scaleU:1.5,scaleV:1,offsetU:.25,offsetV:0,rotation:0 as const}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'uv-discard.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,name:'UV discard',entities:[donor,target]}))});
 const object=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:target.name,exact:true});
 await expect(object).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await object.click();
 const panel=page.getByRole('group',{name:'Mesh texture placement',exact:true});
 const undo=page.getByRole('button',{name:'Undo',exact:true}),scale=panel.getByRole('spinbutton',{name:'U scale',exact:true});
 const rotation=panel.getByRole('combobox',{name:'UV rotation',exact:true});
 const discard=panel.getByRole('button',{name:'Discard UV draft',exact:true});
 const initial=await glbUv(page);
 await expect(undo).toBeDisabled();
 await expect(discard).toBeDisabled();
 await panel.getByText('Reuse UV placement from another mesh',{exact:true}).click();
 await panel.getByRole('combobox',{name:'UV source mesh',exact:true}).selectOption(donor.id);
 await panel.getByRole('button',{name:'Load UV placement into draft',exact:true}).click();
 await expect(rotation).toHaveValue('90');await expect(discard).toBeEnabled();
 await expect(panel.getByText('UV draft not applied.',{exact:false})).toHaveAttribute('aria-live','polite');
 expect(await glbUv(page)).toEqual(initial);
 await discard.focus();await page.keyboard.press('Enter');await expect(discard).toBeFocused();
 await expect(discard).toBeDisabled();await expect(rotation).toHaveValue('0');
 await expect(scale).toHaveValue('1.5');await expect(undo).toBeDisabled();
 await scale.fill('20');await page.keyboard.press('Escape');
 await expect(scale).toBeFocused();await expect(scale).toHaveValue('1.5');await expect(discard).toBeDisabled();
 expect(await glbUv(page)).toEqual(initial);
 await expect(undo).toBeDisabled();
 const saved=JSON.parse(await readFile(await download(page,page.getByRole('button',{name:'Export project',exact:true})),'utf8'));
 expect(saved.entities).toEqual([donor,target]);
});
