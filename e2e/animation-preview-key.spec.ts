import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {Clip,Keyframe} from '../src/core/animation';

test('preview an exact fractional stepped keyframe without committing the pose',async({page})=>{
 const key=(time:number,x:number):Keyframe=>({time,position:[x,1,0],rotation:[0,0,0],scale:[1.8,1.8,1.8]});
 const animation:Clip={loop:true,interpolation:'step',keys:[key(0,-3),key(.124,3),key(1,0)]};
 const target={...entity('box'),position:[-3,1,0] as [number,number,number],scale:[1.8,1.8,1.8] as [number,number,number],name:'Stepped prop',color:'#fb008d',animation};
 const project:Project={version:1,name:'Exact preview',entities:[target]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'exact.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const object=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:target.name,exact:true});
 await expect(object).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 const timeline=page.getByRole('group',{name:'Animation Studio · Transform timeline',exact:true});
 const button=timeline.getByRole('button',{name:'Preview keyframe at 0.124s',exact:true});
 const slider=timeline.getByRole('slider');
 const undo=page.getByRole('button',{name:'Undo',exact:true});
 const center=async()=>{
  const encoded=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async data=>{
   const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
   const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
   const rgba=context.getImageData(0,0,canvas.width,canvas.height).data;let sum=0,count=0;
   for(let i=0;i<rgba.length;i+=4)if(rgba[i]>90&&rgba[i+2]>25&&rgba[i]>2*rgba[i+1]&&rgba[i+2]>2*rgba[i+1]){sum+=(i/4)%canvas.width;count++;}
   return count>75?sum/count/canvas.width:-1;
  },encoded);
 };
 await expect(undo).toBeDisabled();
 await slider.fill('0.12');
 await expect.poll(center).toBeGreaterThan(0);
 await expect.poll(center).toBeLessThan(.44);
 await button.focus();await page.keyboard.press('Enter');
 await expect(button).toBeFocused();await expect(button).toHaveAttribute('aria-current','true');
 await expect(slider).toHaveAttribute('aria-valuetext','0.124 seconds');
 await expect.poll(center).toBeGreaterThan(.56);
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const downloaded:Project=JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 expect(downloaded.entities).toEqual(project.entities);
 await expect(undo).toBeDisabled();
 await timeline.getByRole('button',{name:'Stop preview',exact:true}).click();
 await expect(button).not.toHaveAttribute('aria-current','true');
 await expect.poll(center).toBeGreaterThan(0);
 await expect.poll(center).toBeLessThan(.44);
});
