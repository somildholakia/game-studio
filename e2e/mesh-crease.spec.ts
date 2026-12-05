import {test,expect,type Page,type Locator} from '@playwright/test';
import {readFile,copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {cubeMesh} from '../src/core/mesh';

async function grabModel(page:Page){
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export mesh GLB (solid material)',exact:true}).click();
 const bytes=await readFile((await (await pending).path())!);
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString('utf8'));
 expect(doc.accessors[1].count).toBe(36);
 const start=28+length+doc.bufferViews[doc.accessors[1].bufferView].byteOffset;
 return [0,4,8].map(at=>bytes.readFloatLE(start+at)||0);
}
async function countChangedPixels(page:Page,canvas:Locator,before:string){
 const after=(await canvas.screenshot()).toString('base64');
 return page.evaluate(async images=>{
  async function pixels(s:string){
   const img=new Image();img.src='data:image/png;base64,'+s;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;
  }
  const [a,b]=await Promise.all(images.map(pixels));if(a.length!==b.length)return 0;
  let count=0;for(let i=0;i<a.length;i+=4){
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>40)count++;
  }
  return count;
 },[before,after]);
}
test('author a smoothing crease, observe the renderer, and export the sharp GLB normals',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fixture={version:1,name:'Crease workshop',entities:[
  {id:'player',name:'Player',kind:'box',role:'player',position:[0,.75,-1],rotation:[0,0,0],scale:[1,1,1],color:'#5689bf'},
  {id:'mesh',name:'Crease block',kind:'mesh',role:'decoration',position:[0,1.4,2.5],rotation:[.25,.5,0],scale:[1,1,1],color:'#e8bf70',mesh:cubeMesh()},
 ]};
 await page.goto('/');await page.locator('header input[type=file]').setInputFiles({name:'crease.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const block=page.getByRole('button',{name:'Crease block',exact:true});await block.click();
 await page.getByRole('button',{name:'select',exact:true}).click();
 await page.getByRole('button',{name:'Frame selection',exact:true}).click();
 const panel=page.getByRole('group',{name:'Mesh shading',exact:true});
 await panel.getByLabel('Smooth mesh shading',{exact:true}).check();
 const rounded=await grabModel(page);expect(Math.abs(rounded[0])).toBeGreaterThan(.1);
 const canvas=page.locator('canvas'),before=(await canvas.screenshot()).toString('base64');
 await panel.getByLabel('Limit smoothing angle',{exact:true}).check();
 const angle=panel.getByLabel('Smoothing angle (degrees)',{exact:true});
 await angle.fill('35');
 await expect.poll(()=>countChangedPixels(page,canvas,before),{timeout:15000}).toBeGreaterThan(100);
 expect(await grabModel(page)).toEqual([0,0,1]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(angle).toHaveValue('60');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(angle).toHaveValue('35');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await block.click();await expect(angle).toHaveValue('35');
 expect(await grabModel(page)).toEqual([0,0,1]);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('crease.html');await copyFile((await (await download).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 expect(errors).toEqual([]);
});
