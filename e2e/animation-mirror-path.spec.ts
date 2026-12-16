import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {Clip,Keyframe} from '../src/core/animation';

async function propCenter(page:Page,axis:0|1){
 const canvas=page.getByLabel('3D game viewport',{exact:true});

  const png=(await canvas.screenshot()).toString('base64');
  return page.evaluate(async ({png,axis})=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);
   const p=ctx.getImageData(0,0,c.width,c.height).data;
   let sum=0,count=0;
   for(let i=0;i<p.length;i+=4)if(p[i]>90&&p[i+2]>25&&p[i]>2*p[i+1]&&p[i+2]>2*p[i+1]){sum+=axis===0?(i/4)%c.width:Math.floor(i/4/c.width);count++;}
   return count>75?sum/count/(axis===0?c.width:c.height):-1;
  },{png,axis});
}

test('mirror a decorative path and render the changed preview without changing the base pose',async({page})=>{
 const frame=(time:number,x:number,y:number):Keyframe=>({time,position:[x,y,0],rotation:[time/8,.1,0],scale:[1.4,1.4,1.4]});
 const clip:Clip={loop:true,pingPong:true,interpolation:'smooth',keys:[frame(0,0,1),frame(1,2,1),frame(2,3,1.2)]};
 const target={...entity('box'),name:'Mirror prop',color:'#fb008d',animation:clip};
 const fixture:Project={version:1,name:'Reflected animation',entities:[target]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'reflected.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Mirror prop',exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Animation Studio · Transform timeline',exact:true});
 const preview=panel.getByRole('slider');
 const center=()=>propCenter(page,0);
 await preview.fill('2');
 await expect.poll(center).toBeGreaterThan(.56);
 await panel.getByText('Mirror a movement path',{exact:true}).click();
 const mirror=panel.getByRole('button',{name:'Mirror path on X',exact:true}),z=panel.getByRole('button',{name:'Mirror path on Z',exact:true});
 await expect(z).toBeDisabled();
 await mirror.focus();await page.keyboard.press('Enter');
 await expect(mirror).toBeFocused();
 await preview.fill('2');
 await expect.poll(center).toBeGreaterThan(0);
 await expect.poll(center).toBeLessThan(.44);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await preview.fill('2');
 await expect.poll(center).toBeGreaterThan(.56);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await preview.fill('2');await expect.poll(center).toBeGreaterThan(0);await expect.poll(center).toBeLessThan(.44);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.entities).toEqual([{...target,animation:{...clip,keys:[frame(0,0,1),frame(1,-2,1),frame(2,-3,1.2)]}}]);
});

test('mirror a decorative rise into a drop in the viewport and saved project',async({page})=>{
 const start:Keyframe={time:0,position:[0,2.25,0],rotation:[0,.1,0],scale:[1.4,1.4,1.4]};
 const end:Keyframe={time:2,position:[.25,4,.25],rotation:[.2,.1,0],scale:[1.4,1.4,1.4]};
 const clip:Clip={loop:true,pingPong:true,interpolation:'smooth',keys:[start,end]};
 const target={...entity('box'),name:'Rising lantern',color:'#fb008d',animation:clip};
 const fixture:Project={version:1,name:'Vertical reflection',entities:[target]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'vertical-reflection.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Rising lantern',exact:true});
 await object.click();
 const panel=page.getByRole('group',{name:'Animation Studio · Transform timeline',exact:true});
 const preview=panel.getByRole('slider');
 await preview.fill('2');
 const center=()=>propCenter(page,1);
 await expect.poll(center).toBeGreaterThan(0);
 const rise=await center();
 await panel.getByText('Mirror a movement path',{exact:true}).click();
 const mirror=panel.getByRole('button',{name:'Mirror path on Y',exact:true});
 await expect(mirror).toBeEnabled();
 await mirror.focus(); await page.keyboard.press('Enter'); await expect(mirror).toBeFocused();
 await preview.fill('2');
 await expect.poll(center).toBeGreaterThan(rise+.15);
 await page.getByRole('button',{name:'Undo',exact:true}).click(); await preview.fill('2');
 await expect.poll(center).toBeLessThan(rise+.05); await expect.poll(center).toBeGreaterThan(0);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device'); await page.reload(); await object.click();
 await preview.fill('2'); await expect.poll(center).toBeGreaterThan(rise+.15);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.entities).toEqual([{...target,animation:{...clip,keys:[start,{...end,position:[.25,.5,.25]}]}}]);
});
