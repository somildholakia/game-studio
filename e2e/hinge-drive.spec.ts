import {test,expect,type Locator,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// Measure the real rendered lever silhouette, not a runtime test hook.
async function magentaAspect(page:Page,canvas:Locator){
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
}

test('author a hinge angle drive, then see the lever move in editor and offline export',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const fixture={version:1,name:'Lever workshop',entities:[
  {id:'player',kind:'box',name:'Player',position:[0,.75,-1],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'},
  {id:'lever',kind:'box',name:'Signal lever',position:[-2,2.5,0],rotation:[0,0,0],scale:[2,.15,.15],color:'#ff00ff',role:'dynamic',
   material:{metallic:0,roughness:.65,emissive:'#ff00ff'},body:{mass:1,restitution:.2,friction:4,velocity:[0,0,0]}},
 ]};
 await page.goto('/?advanced');await page.locator('header input[type=file]').setInputFiles({name:'lever.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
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

 const canvas=page.locator('canvas');
 await expect.poll(async()=>await magentaAspect(page,canvas)??0,{timeout:15000}).toBeGreaterThan(2);
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(async()=>await magentaAspect(page,canvas)??10,{timeout:20000}).toBeLessThan(.65);
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 await expect.poll(async()=>await magentaAspect(page,canvas)??0).toBeGreaterThan(2);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('lever.html');await copyFile((await (await download).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 await expect.poll(async()=>await magentaAspect(page,page.locator('#game'))??10,{timeout:20000}).toBeLessThan(.65);
 expect(errors).toEqual([]);
});


test('collect a key to drive a counter-controlled hinge in editor and offline export',async({page},testInfo)=>{
 test.setTimeout(90000);
 const fixture={version:1,name:'Key and lever',entities:[
  {id:'player',kind:'box',name:'Player',position:[0,.75,-1],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'},
  {id:'key',kind:'box',name:'Brass key',position:[3,.75,-1],rotation:[0,0,0],scale:[.35,.35,.35],color:'#ffcc33',role:'collectible'},
  {id:'lever',kind:'box',name:'Gate lever',position:[.5,2.5,0],rotation:[0,0,0],scale:[2,.15,.15],color:'#ff00ff',role:'dynamic',material:{metallic:0,roughness:.65,emissive:'#ff00ff'},
   body:{mass:1,restitution:.2,friction:4,velocity:[0,0,0],angular:{velocity:[0,0,0],damping:.1,pin:[0,0,0],hingeAxis:2,limits:{minDegrees:0,maxDegrees:90},motor:{targetDegrees:0,maxSpeed:2.5,maxTorque:50}}}},
 ],logic:{autoWin:true,rules:[{id:'unavailable',event:'collect',sourceId:'missing-collectible',minScore:0,action:{kind:'counter',mode:'add',key:'invalid_key',amount:1}}]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'key-and-lever.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText('Key and lever');
 const lever=page.getByRole('button',{name:'Gate lever dynamic',exact:true});
 await lever.click();
 const motor=page.getByRole('group',{name:'Alternate hinge target',exact:true});
 await motor.getByLabel('Switch target using a counter').check();
 await motor.getByLabel('Hinge counter',{exact:true}).fill('not_wired');
 await motor.getByLabel('Hinge counter comparison').selectOption('eq');
 await motor.getByLabel('Alternate target angle (degrees)',{exact:true}).fill('100');
 const diagnostics=page.getByRole('group',{name:'Project diagnostics',exact:true});
 const warning=diagnostics.getByRole('listitem').filter({hasText:'no compatible event rule in this level can set hinge counter "not_wired"'});
 await expect(warning).toContainText('At zero, the hinge uses its regular target');
 await warning.getByRole('button',{name:/Inspect object for Gate lever/}).click();
 await expect(page.getByRole('heading',{name:'Inspector',exact:true})).toBeFocused();
 await expect(motor.getByLabel('Hinge counter',{exact:true})).toHaveValue('not_wired');
 const inspectorTabs=page.getByRole('toolbar',{name:'Inspector sections'});
 await inspectorTabs.getByRole('button',{name:'Gameplay',exact:true}).click();
 await page.getByRole('button',{name:'+ Add event rule'}).click();
 const rule=page.getByRole('group',{name:'Rule 2',exact:true});
 await rule.getByLabel('When').selectOption('collect');
 await rule.getByLabel('Event object').selectOption('key');
 await rule.getByLabel('Do').selectOption('counter');
 await rule.getByLabel('Counter name',{exact:true}).fill('brass_key');
 await expect(warning).toHaveCount(1);
 await inspectorTabs.getByRole('button',{name:'Object',exact:true}).click();
 const counter=(b:string)=>motor.getByLabel(b,{exact:true});
 const pick=motor.getByRole('combobox',{name:'Use a level rule’s counter',exact:true});
 await expect(pick.locator('option')).toHaveText(['Choose a counter','brass_key']);
 await expect(pick).toHaveValue('');
 await pick.selectOption('brass_key');
 await expect(counter('Hinge counter')).toHaveValue('brass_key');
 await expect(motor.getByRole('combobox',{name:'Hinge counter comparison',exact:true})).toHaveValue('eq');
 await expect(counter('Hinge counter threshold')).toHaveValue('1');
 await expect(counter('Alternate target angle (degrees)')).toHaveValue('100');
 await expect(warning).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(counter('Hinge counter')).toHaveValue('not_wired');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(counter('Hinge counter')).toHaveValue('brass_key');
 await expect(motor).toContainText('effective alternate target to 90°');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await lever.click();
 await expect(motor.getByLabel('Hinge counter',{exact:true})).toHaveValue('brass_key');
 await expect(motor.getByLabel('Hinge counter comparison')).toHaveValue('eq');
 await expect(motor.getByLabel('Alternate target angle (degrees)',{exact:true})).toHaveValue('100');
 const seeClosed=async(canvas:Locator,hud:Locator)=>{
  await expect(hud).toContainText('Collectibles 0 / 1');
  await expect.poll(async()=>await magentaAspect(page,canvas)??0,{timeout:15000}).toBeGreaterThan(2);
 };
 const collectAndOpen=async(canvas:Locator,hud:Locator)=>{
  await expect(canvas).toBeFocused();
  await page.keyboard.down('d');
  try{await expect(hud).toContainText('Collectibles 1 / 1',{timeout:6000});}finally{await page.keyboard.up('d');}
  await expect.poll(async()=>await magentaAspect(page,canvas)??10,{timeout:20000}).toBeLessThan(.65);
 };
 const play=page.getByRole('button',{name:'▶ Play',exact:true});
 await play.click();
 await seeClosed(page.locator('canvas'),page.locator('.game-hud'));
 await collectAndOpen(page.locator('canvas'),page.locator('.game-hud'));
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML'}).click();
 const path=testInfo.outputPath('counter-hinge.html');await copyFile((await (await pending).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await seeClosed(page.locator('#game'),page.locator('#hud'));
 await collectAndOpen(page.locator('#game'),page.locator('#hud'));
 await page.getByRole('button',{name:'Restart',exact:true}).click();
 await seeClosed(page.locator('#game'),page.locator('#hud'));
});
