import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {ShaderGraph} from '../src/core/shaderGraph';

test('prune unreachable shader nodes without altering the draft output or live surface',async({page})=>{
 const original:ShaderGraph={version:1,nodes:[
  {kind:'color',color:'#ff00ff'},{kind:'color',color:'#00ff00'},{kind:'color',color:'#ffffff'},
  {kind:'mix',a:1,b:2,factor:.25},{kind:'multiply',a:0,b:2}
 ]};
 const reduced:ShaderGraph={version:1,nodes:[original.nodes[0],original.nodes[2],{kind:'multiply',a:0,b:1}]};
 const object={...entity('box'),name:'Prune shader cube',position:[0,1,0] as [number,number,number],shader:original};
 const fixture:Project={version:1,name:'Shader prune fixture',entities:[object]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'shader-prune.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const box=page.getByRole('button',{name:object.name,exact:true});await box.click();
 const panel=page.getByRole('group',{name:'Shader Studio · GPU surface graph',exact:true});
 const prune=panel.getByRole('button',{name:'Remove unused draft nodes',exact:true});
 const draft=panel.getByLabel('Shader graph JSON');
 const apply=panel.getByRole('button',{name:'Apply shader graph',exact:true});
 const magentaPixels=async()=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const context=c.getContext('2d')!;
   context.drawImage(image,0,0);const data=context.getImageData(0,0,c.width,c.height).data;
   let count=0;for(let i=0;i<data.length;i+=4)if(data[i]>220&&data[i+1]<40&&data[i+2]>220)count++;
   return count;
  },png);
 };
 await prune.focus({timeout:5000});
 await expect.poll(magentaPixels,{timeout:15000}).toBeGreaterThan(50);
 await page.keyboard.press('Enter');
 await expect(prune).toBeDisabled();await expect(draft).toBeFocused();
 expect(JSON.parse(await draft.inputValue())).toEqual(reduced);
 await expect(panel.getByRole('status')).toHaveText('GPU graph active · 5 nodes');
 await apply.click();
 await expect(panel.getByRole('status')).toHaveText('GPU graph active · 3 nodes');
 await expect.poll(magentaPixels,{timeout:15000}).toBeGreaterThan(50);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(panel.getByRole('status')).toHaveText('GPU graph active · 5 nodes');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(panel.getByRole('status')).toHaveText('GPU graph active · 3 nodes');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await box.click();
 await expect(panel.getByRole('status')).toHaveText('GPU graph active · 3 nodes');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.entities[0].shader).toEqual(reduced);
});

test('make an earlier branch the draft output without replacing the live shader until Apply',async({page})=>{
 const original:ShaderGraph={version:1,nodes:[
  {kind:'color',color:'#ff0000'},{kind:'color',color:'#00ff00'},{kind:'color',color:'#ffffff'},
  {kind:'multiply',a:1,b:2},{kind:'color',color:'#ff00ff'},{kind:'multiply',a:4,b:2}
 ]};
 const isolated:ShaderGraph={version:1,nodes:[original.nodes[1],original.nodes[2],{kind:'multiply',a:0,b:1}]};
 const object={...entity('box'),name:'Shader branch cube',position:[0,1,0] as [number,number,number],shader:original};
 const fixture:Project={version:1,name:'Shader branch fixture',entities:[object]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'shader-branch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:object.name,exact:true}).click();
 const panel=page.getByRole('group',{name:'Shader Studio · GPU surface graph',exact:true});
 const applied=panel.getByRole('status'),draft=panel.getByLabel('Shader graph JSON');
 const pixels=async(want:'green'|'magenta')=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async({png,want})=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
   const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let count=0;
   for(let i=0;i<data.length;i+=4)if(want==='green'?data[i]<40&&data[i+1]>220&&data[i+2]<40:data[i]>220&&data[i+1]<40&&data[i+2]>220)count++;
   return count;
  },{png,want});
 };
 await expect.poll(()=>pixels('magenta'),{timeout:15000}).toBeGreaterThan(50);
 await panel.getByText('Isolate a shader branch',{exact:true}).click();
 await panel.getByRole('combobox',{name:'Branch output node',exact:true}).selectOption('3');
 const use=panel.getByRole('button',{name:'Use branch as draft output',exact:true});
 await use.focus();await page.keyboard.press('Enter');await expect(draft).toBeFocused();
 expect(JSON.parse(await draft.inputValue())).toEqual(isolated);
 await expect(applied).toHaveText('GPU graph active · 6 nodes');
 await expect.poll(()=>pixels('magenta'),{timeout:15000}).toBeGreaterThan(50);
 await panel.getByRole('button',{name:'Apply shader graph',exact:true}).click();
 await expect(applied).toHaveText('GPU graph active · 3 nodes');
 await expect.poll(()=>pixels('green'),{timeout:15000}).toBeGreaterThan(50);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect.poll(()=>pixels('magenta'),{timeout:15000}).toBeGreaterThan(50);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.entities[0].shader).toEqual(isolated);expect(saved.entities[0].position).toEqual(object.position);
});
