import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultEnvironment} from '../src/core/environment';
import {entity,type Project} from '../src/core/project';

test('keep nearby geometry clear or fade it with authored linear fog distances',async({page})=>{
 const fixture:Project={version:1,name:'Linear fog proof',entities:[
  {...entity('box'),name:'Calibration cube',position:[0,1,0],scale:[2,2,2],color:'#d12222'}
 ],environment:{...defaultEnvironment,fogColor:'#00ff00'}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'fog-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Environment Studio',exact:true});
 const mode=panel.getByRole('combobox',{name:'Fog mode',exact:true});
 await mode.focus({timeout:5000});
 await mode.selectOption('linear');await panel.getByLabel('Enable fog',{exact:true}).check();
 const start=panel.getByRole('spinbutton',{name:'Fog starts at',exact:true});
 const end=panel.getByRole('spinbutton',{name:'Fog fully covers at',exact:true});
 const greenPixels=async()=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const context=c.getContext('2d')!;
   context.drawImage(image,0,0);const pixels=context.getImageData(0,0,c.width,c.height).data;
   let green=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>180&&pixels[i+1]>2*pixels[i]&&pixels[i+1]>2*pixels[i+2])green++;
   return green;
  },png);
 };
 const downloadProject=async():Promise<Project>=>{
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 const apply=panel.getByRole('button',{name:'Apply fog distances',exact:true});
 await expect(apply).toBeDisabled();
 await start.fill('100');
 await expect(start).toHaveValue('100'); // The current end is still 40 in this draft.
 await apply.focus();await page.keyboard.press('Enter');
 await expect(panel.getByRole('alert')).toContainText('The end must be greater than the start.');
 await expect(end).toBeFocused();
 await expect(end).toHaveAttribute('aria-invalid','true');
 expect((await downloadProject()).environment?.fogRange).toEqual({start:8,end:40});
 await end.fill('150');await end.press('Enter');
 await expect(start).toBeFocused();await expect(apply).toBeDisabled();
 await expect.poll(greenPixels,{timeout:15000}).toBeLessThan(50);
 await end.fill('1');await start.fill('0');
 await expect.poll(greenPixels,{timeout:15000}).toBeLessThan(50);
 await apply.focus();await page.keyboard.press('Space');
 await expect.poll(greenPixels,{timeout:15000}).toBeGreaterThan(50);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(end).toHaveValue('150');await expect(start).toHaveValue('100');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(end).toHaveValue('1');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(mode).toHaveValue('linear');await expect(end).toHaveValue('1');
 const saved=await downloadProject();
 expect(saved.environment).toEqual({...fixture.environment,fogEnabled:true,fogRange:{start:0,end:1}});
});
