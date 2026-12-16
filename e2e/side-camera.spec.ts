import {expect,test,type Page} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,type Project} from '../src/core/project';

async function markerHeightSeparation(page:Page){
 const png=(await page.locator('canvas').screenshot()).toString('base64');
 return page.evaluate(async png=>{
  const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let red=0,green=0,ry=0,gy=0,rx=0,gx=0;
  for(let i=0;i<pixels.length;i+=4){
   const x=i/4%canvas.width,y=Math.floor(i/4/canvas.width),[r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]];
   if(r>80&&r>g+45&&r>b+45){red++;ry+=y;rx+=x;}
   if(g>80&&g>r+45&&g>b+45){green++;gy+=y;gx+=x;}
  }
  return {red,green,horizontal:red>35&&green>35?Math.abs(rx/red-gx/green)/canvas.width:0,separation:red>35&&green>35?Math.abs(ry/red-gy/green)/canvas.height:1};
 },png);
}
test('author and export a side-on view without changing world-axis movement',async({page},info)=>{
 const fixture:Project={version:1,name:'Side-on camera course',entities:[
  {...entity('box'),name:'Player',role:'player',position:[0,.75,0],color:'#6688bb'},
  {...entity('box'),name:'Far red reference',position:[-3,.75,4],color:'#ff0909'},
  {...entity('box'),name:'Near green reference',position:[3,.75,-2],color:'#09ff09'},
  {...entity('box'),name:'Gold goal',role:'goal',position:[6,.75,0],color:'#ffbd00'},
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'side-camera.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Game UI and camera',exact:true});
 const camera=panel.getByRole('combobox',{name:'Camera mode',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 await expect(camera).toHaveValue('follow');
 await play.click();
 await expect.poll(async()=>{
  const m=await markerHeightSeparation(page);
  return m.red>35&&m.green>35&&m.separation>.12;
 },{timeout:15000}).toBe(true);
 await stop.click();
 await camera.selectOption('side');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(camera).toHaveValue('follow');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(camera).toHaveValue('side');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(camera).toHaveValue('side');
 const pendingProject=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const project:Project=JSON.parse(await readFile((await (await pendingProject).path())!,'utf8'));
 expect(project.presentation?.camera).toBe('side');
 await play.click();
 const sideView=async()=>{
  await expect.poll(async()=>{
   const m=await markerHeightSeparation(page);
   return m.red>35&&m.green>35&&m.separation<.055;
  },{timeout:15000}).toBe(true);
 };
 await sideView();await stop.click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('side-camera.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 await sideView();
 await page.keyboard.down('d');
 try{await expect(page.locator('#hud')).toContainText('Level complete!',{timeout:15000});}finally{await page.keyboard.up('d');}
});

test('author the X-axis side-on view, retain world Z movement, and play the offline export',async({page},info)=>{
 const fixture:Project={version:1,name:'Z-track stage',entities:[
  {...entity('box'),name:'Player',role:'player',position:[0,.75,0],color:'#6688bb'},
  {...entity('box'),name:'Left red reference',position:[2,.75,-3],color:'#ff0909'},
  {...entity('box'),name:'Right green reference',position:[2,.75,3],color:'#09ff09'},
  {...entity('box'),name:'Gold goal',role:'goal',position:[0,.75,6],color:'#ffbd00'},
 ]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'side-x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Game UI and camera',exact:true});
 const camera=panel.getByRole('combobox',{name:'Camera mode',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 await camera.selectOption('side');
 await play.click();
 await expect.poll(async()=>{
  const m=await markerHeightSeparation(page);return (m.red>35||m.green>35)&&m.horizontal<.12;
 },{timeout:15000}).toBe(true);
 await stop.click();
 await camera.selectOption({label:'Side-on along X'});
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(camera).toHaveValue('side');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(camera).toHaveValue('side-x');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(camera).toHaveValue('side-x');
 async function prove(status:string){
  await expect.poll(async()=>{
   const m=await markerHeightSeparation(page);return m.red>35&&m.green>35&&m.green>m.red*.3&&m.horizontal>.145&&m.separation<.055;
  },{timeout:15000}).toBe(true);
  await page.locator('canvas').focus();await page.keyboard.down('w');
  try{await expect(page.locator(status)).toContainText('Level complete!',{timeout:15000});}
  finally{await page.keyboard.up('w');}
 }
 await play.click();await prove('.game-hud');await stop.click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('side-x.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');await prove('#hud');
});
