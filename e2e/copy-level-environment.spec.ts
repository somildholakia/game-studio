import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultEnvironment,environmentPresets} from '../src/core/environment';
import {entity,type Project} from '../src/core/project';

test('copy another level’s atmosphere and render it without switching levels',async({page})=>{
 const cube={...entity('box'),name:'Atmosphere target',position:[0,1,0] as [number,number,number],scale:[2,2,2] as [number,number,number],color:'#d12222'};
 const source={...environmentPresets.Sunset,fogColor:'#00ff00',fogRange:{start:0,end:1}};
 const target={...defaultEnvironment,sky:'#18203f'};
 const fixture:Project={version:1,name:'Copy atmosphere',sceneId:'main',sceneName:'Destination',entities:[cube],environment:target,
  levels:[{id:'source',name:'Source',entities:[],environment:source},{id:'default',name:'Default',entities:[]}],sceneOrder:['main','source','default']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'atmospheres.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Environment Studio',exact:true});
 await expect(panel.getByLabel('Sky color',{exact:true})).toHaveValue(target.sky);
 // The inspector reflows when the renderer mounts. Activate the disclosure by keyboard.
 await panel.getByText('Copy environment from another level',{exact:true}).press('Enter');
 const levels=panel.getByRole('combobox',{name:'Source level environment',exact:true});
 const copy=panel.getByRole('button',{name:'Copy environment into this level',exact:true});
 await expect(copy).toBeDisabled();
 const greenPixels=async()=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);const p=ctx.getImageData(0,0,c.width,c.height).data;
   let green=0;for(let i=0;i<p.length;i+=4)if(p[i+1]>180&&p[i+1]>2*p[i]&&p[i+1]>2*p[i+2])green++;
   return green;
  },png);
 };
 await expect.poll(greenPixels,{timeout:15000}).toBeLessThan(50);
 await levels.selectOption('source');await copy.focus();await page.keyboard.press('Enter');
 await expect(copy).toBeDisabled();
 await expect(panel.getByRole('combobox',{name:'Fog mode',exact:true})).toHaveValue('linear');
 await expect.poll(greenPixels,{timeout:15000}).toBeGreaterThan(50);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(panel.getByLabel('Sky color',{exact:true})).toHaveValue(target.sky);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(panel.getByLabel('Sky color',{exact:true})).toHaveValue(source.sky);
 const downloaded=async():Promise<Project>=>{
  const next=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await next).path())!,'utf8'));
 };
 const saved=await downloaded();
 expect(saved.sceneId).toBe('main');expect(saved.environment).toEqual(source);
 expect(saved.levels?.find(l=>l.id==='source')?.environment).toEqual(source);
 expect(saved.entities.map(e=>e.id)).toEqual([cube.id]);
 if(!await levels.isVisible())await panel.getByText('Copy environment from another level',{exact:true}).click();
 await levels.selectOption('default');await copy.click();
 expect((await downloaded()).environment).toEqual(defaultEnvironment);
 expect((await downloaded()).levels?.find(l=>l.id==='source')?.environment).toEqual(source);
});


test('copy only the selected environment settings and preserve the rest of the level',async({page})=>{
 const marker={...entity('box'),name:'Fog marker',position:[0,1,0] as [number,number,number],scale:[3,3,3] as [number,number,number],color:'#f92b26'};
 const target={...defaultEnvironment,sky:'#281043',ambient:'#fadab2',sunIntensity:3.25};
 const source={...environmentPresets.Sunset,sky:'#145ce6',fogEnabled:true,fogColor:'#00ff00',fogRange:{start:0,end:1}};
 const fixture:Project={version:1,name:'Partial atmosphere',sceneId:'main',sceneName:'Destination',entities:[marker],environment:target,
  levels:[{id:'source',name:'Source',entities:[],environment:source}],sceneOrder:['main','source']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'partial-environment.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Environment Studio',exact:true});
 const sky=panel.getByLabel('Sky color',{exact:true});
 await expect(sky).toHaveValue(target.sky);
 const colorPixels=async()=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);const p=ctx.getImageData(0,0,c.width,c.height).data;
   let green=0;for(let i=0;i<p.length;i+=4)if(p[i+1]>180&&p[i+1]>2*p[i]&&p[i+1]>2*p[i+2])green++;
   return green;
  },png);
 };
 await expect.poll(colorPixels,{timeout:15000}).toBeLessThan(50);
 await panel.getByText('Copy environment from another level',{exact:true}).click();
 await panel.getByRole('combobox',{name:'Source level environment',exact:true}).selectOption('source');
 const scope=panel.getByRole('combobox',{name:'Environment copy scope',exact:true});
 const copy=panel.getByRole('button',{name:'Copy environment into this level',exact:true});
 const sunlight=panel.getByRole('slider',{name:/Sun intensity/});
 await scope.selectOption('atmosphere');await copy.click();
 await expect(sky).toHaveValue(source.sky);
 await expect(sunlight).toHaveValue(String(target.sunIntensity));
 await expect.poll(colorPixels,{timeout:15000}).toBeGreaterThan(50);
 await expect(copy).toBeDisabled();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(sky).toHaveValue(target.sky);
 await scope.selectOption('lighting');await copy.click();
 await expect(sky).toHaveValue(target.sky);
 await expect(sunlight).toHaveValue(String(source.sunIntensity));
 await expect(panel.getByRole('combobox',{name:'Fog mode',exact:true})).toHaveValue('exponential');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(sunlight).toHaveValue(String(source.sunIntensity));
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 expect(saved.environment).toEqual({...source,sky:target.sky,fogColor:target.fogColor,fogDensity:target.fogDensity,fogEnabled:target.fogEnabled,fogRange:undefined});
 expect(saved.levels?.[0].environment).toEqual(source);
 expect(saved.entities).toEqual([marker]);
});
