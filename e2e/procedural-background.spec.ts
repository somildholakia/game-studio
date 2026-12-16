import {expect,test,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {cubeMesh} from '../src/core/mesh';
import type {Project} from '../src/core/project';

async function greenPixels(page:Page){
 const png=(await page.locator('canvas').screenshot()).toString('base64');
 return page.evaluate(async png=>{
  const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let count=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>100&&pixels[i+1]>pixels[i]+35&&pixels[i+1]>pixels[i+2]+35)count++;
  return count;
 },png);
}

test('replace the background of a procedural texture in editor play and offline export',async({page},info)=>{
 const fixture:Project={version:1,name:'Two-color workshop',entities:[
  {id:'player',name:'Player',kind:'box',role:'player',position:[0,.75,0],rotation:[0,0,0],scale:[1,1,1],color:'#5689bf'},
  {id:'mesh',name:'Two-color prop',kind:'mesh',position:[0,2,3],rotation:[0,0,0],scale:[2,2,2],color:'#ffffff',mesh:cubeMesh(),uvProjection:'xy',
   material:{metallic:0,roughness:1,emissive:'#000000',texture:{pattern:'stripes',color:'#d2183a',repeatU:1,repeatV:1}}},
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'two-color.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Two-color prop',exact:true});await object.click();
 await page.getByRole('button',{name:'select',exact:true}).click();
 await page.getByRole('button',{name:'Frame selection',exact:true}).click();
 const field=page.getByLabel('Pattern background',{exact:true});
 await expect(field).toHaveValue('#ffffff');
 await expect.poll(()=>greenPixels(page)).toBeLessThan(30);
 await field.fill('#10ff18');await expect.poll(()=>greenPixels(page),{timeout:15000}).toBeGreaterThan(150);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(field).toHaveValue('#ffffff');
 await expect.poll(()=>greenPixels(page)).toBeLessThan(30);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(field).toHaveValue('#10ff18');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(field).toHaveValue('#10ff18');
 const exportJson=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await exportJson).path())!,'utf8'));
 expect(saved.entities[1].material?.texture).toEqual({...fixture.entities[1].material!.texture,background:'#10ff18'});
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('two-color.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(()=>greenPixels(page),{timeout:15000}).toBeGreaterThan(100);
});
