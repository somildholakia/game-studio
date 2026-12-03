import {test,expect,type Locator} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

test('author a hinge angle drive, then see the lever move in editor and offline export',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const fixture={version:1,name:'Lever workshop',entities:[
  {id:'player',kind:'box',name:'Player',position:[0,.75,-1],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'},
  {id:'lever',kind:'box',name:'Signal lever',position:[-2,2.5,0],rotation:[0,0,0],scale:[2,.15,.15],color:'#ff00ff',role:'dynamic',
   material:{metallic:0,roughness:.65,emissive:'#ff00ff'},body:{mass:1,restitution:.2,friction:4,velocity:[0,0,0]}},
 ]};
 await page.goto('/');await page.locator('header input[type=file]').setInputFiles({name:'lever.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const lever=page.getByRole('button',{name:'Signal lever dynamic',exact:true});
 await lever.click();
 const panel=page.getByRole('group',{name:'Dynamic body',exact:true});
 await panel.getByLabel('Enable angular dynamics').check();
 await panel.getByLabel('Pin body to world').check();
 await panel.getByLabel('Pin Y',{exact:true}).fill('0');
 await panel.getByLabel('Joint type').selectOption('2');
 await panel.getByLabel('Enable hinge motor').check();
 await expect(panel.getByLabel('Motor mode')).toHaveValue('speed');
 await expect(panel.getByLabel('Motor target speed (rad/s)',{exact:true})).toHaveValue('2');
 await panel.getByLabel('Limit hinge travel').check();
 await panel.getByLabel('Minimum angle (degrees)',{exact:true}).fill('0');
 await panel.getByLabel('Motor mode').selectOption('angle');
 await panel.getByLabel('Motor target angle (degrees)',{exact:true}).fill('100');
 await panel.getByLabel('Motor speed limit (rad/s)',{exact:true}).fill('2.5');
 await panel.getByLabel('Motor maximum torque',{exact:true}).fill('50');
 await expect(panel.getByRole('status')).toContainText('effective target to 90°');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await lever.click();
 await expect(panel.getByLabel('Motor mode')).toHaveValue('angle');
 await expect(panel.getByLabel('Motor target angle (degrees)',{exact:true})).toHaveValue('100');
 await expect(panel.getByLabel('Motor speed limit (rad/s)',{exact:true})).toHaveValue('2.5');
 await expect(panel.getByLabel('Motor maximum torque',{exact:true})).toHaveValue('50');
 const exportedProject=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const authored=JSON.parse(await readFile((await (await exportedProject).path())!,'utf8'));
 expect(authored.entities.find((e:{id:string})=>e.id==='lever').body.angular.motor).toEqual({targetDegrees:100,maxSpeed:2.5,maxTorque:50});

 // Measure the real rendered lever silhouette, not a runtime test hook.
 const aspect=async(canvas:Locator)=>{
  const png=(await canvas.screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);
   const data=ctx.getImageData(0,0,c.width,c.height).data;
   let x0=c.width,y0=c.height,x1=-1,y1=-1,count=0;
   for(let j=0;j<data.length;j+=4){
    const [r,g,b]=[data[j],data[j+1],data[j+2]];
    if(r<180||g>110||b<180)continue;
    const p=j/4,x=p%c.width,y=Math.floor(p/c.width);
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;
   }
   return count>=30?(x1-x0+1)/(y1-y0+1):null;
  },png);
 };
 const canvas=page.locator('canvas');
 await expect.poll(async()=>await aspect(canvas)??0,{timeout:15000}).toBeGreaterThan(2);
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(async()=>await aspect(canvas)??10,{timeout:20000}).toBeLessThan(.65);
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 await expect.poll(async()=>await aspect(canvas)??0).toBeGreaterThan(2);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('lever.html');await copyFile((await (await download).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(async()=>await aspect(page.locator('#game'))??10,{timeout:20000}).toBeLessThan(.65);
 expect(errors).toEqual([]);
});
