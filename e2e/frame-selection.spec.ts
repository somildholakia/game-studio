import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity} from '../src/core/project';
import {treasureTemplate} from '../src/core/templates';

test('keyboard framing centers a distant selected object and never edits the project',async({page})=>{
 const project=treasureTemplate();
 project.entities.push({...entity('box'),id:'distant-cube',name:'Distant cube',position:[800,12,-1800],scale:[2,2,2]});
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'distant.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const tools=page.getByLabel('Transform tools'),frame=tools.getByRole('button',{name:'Frame selection',exact:true});
 await expect(frame).toBeDisabled();
 const exportProject=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  const down=await pending;return readFile((await down.path())!,'utf8');
 };
 const before=await exportProject();
 const search=page.getByRole('searchbox',{name:'Find scene objects'});
 await search.focus();await search.fill('Distant cube');await page.keyboard.press('Tab');
 const row=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:'Distant cube',exact:true});
 await expect(row).toBeFocused();await page.keyboard.press('Enter');await expect(row).toHaveAttribute('aria-pressed','true');
 await expect(frame).toBeEnabled();await frame.focus();await page.keyboard.press('Enter');
 await expect(tools.getByText('Viewport centered on Distant cube (800, 12, -1800).',{exact:true})).toBeVisible();
 expect(await exportProject()).toBe(before);
 const reset=tools.getByRole('button',{name:'Reset view',exact:true});
 await reset.focus();await page.keyboard.press('Space');
 await expect(tools.getByText('Viewport reset.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Load Sky Steps',exact:true}).click();await expect(frame).toBeDisabled();
});

test('viewport transform modes have one keyboard stop and activate only on Enter or Space',async({page})=>{
 await page.goto('/');
 const controls=page.getByRole('group',{name:'Transform tools',exact:true});
 const modes=controls.getByRole('toolbar',{name:'Viewport transform modes',exact:true});
 const select=modes.getByRole('button',{name:'select',exact:true});
 const move=modes.getByRole('button',{name:'move',exact:true});
 const rotate=modes.getByRole('button',{name:'rotate',exact:true});
 const scale=modes.getByRole('button',{name:'scale',exact:true});
 const snap=controls.getByRole('checkbox',{name:'Snap',exact:true});

 await expect(modes.locator('button[tabindex="0"]')).toHaveCount(1);
 await expect(move).toHaveAttribute('tabindex','0');
 await expect(move).toHaveAttribute('aria-pressed','true');
 await move.focus();
 await page.keyboard.press('ArrowRight');
 await expect(rotate).toBeFocused();
 await expect(rotate).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('End');
 await expect(scale).toBeFocused();
 await page.keyboard.press('Home');
 await expect(select).toBeFocused();
 await page.keyboard.press('ArrowLeft');
 await expect(scale).toBeFocused();
 await expect(move).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Space');
 await expect(scale).toHaveAttribute('aria-pressed','true');
 await expect(move).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Home');
 await expect(select).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(snap).toBeFocused();
 await page.keyboard.press('Shift+Tab');
 await expect(scale).toBeFocused();
 await page.keyboard.press('ArrowRight');
 await page.keyboard.press('Enter');
 await expect(select).toHaveAttribute('aria-pressed','true');
 await rotate.click();
 await expect(rotate).toHaveAttribute('aria-pressed','true');
});

test('F frames actual selected geometry only when the editor canvas has focus',async({page})=>{
 const project={...treasureTemplate(),entities:[{...entity('box'),id:'shortcut-cube',name:'Shortcut cube',position:[800,12,-1800] as [number,number,number],scale:[2,2,2] as [number,number,number],color:'#f90090'}]};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'shortcut.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const tools=page.getByRole('group',{name:'Transform tools',exact:true});
 const frame=tools.getByRole('button',{name:'Frame selection',exact:true});
 const note=tools.getByText('Viewport centered on Shortcut cube (800, 12, -1800).',{exact:true});
 const canvas=page.getByLabel('3D game viewport',{exact:true});
 await canvas.focus();await page.keyboard.press('f');
 await expect(frame).toBeDisabled();await expect(note).toHaveCount(0);
 await page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:'Shortcut cube',exact:true}).click();
 await expect(frame).toHaveAttribute('aria-keyshortcuts','F');
 const exported=async()=>{
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await download).path())!,'utf8');
 };
 const before=await exported();
 const pixels=async()=>{
  const png=(await canvas.screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);
   const p=ctx.getImageData(Math.floor(c.width/4),Math.floor(c.height/4),Math.floor(c.width/2),Math.floor(c.height/2)).data;
   let magenta=0;for(let i=0;i<p.length;i+=4)if(p[i]>90&&p[i+2]>30&&p[i]>2*p[i+1]&&p[i+2]>2*p[i+1])magenta++;
   return magenta;
  },png);
 };
 await expect.poll(pixels).toBeLessThan(10);
 await frame.focus();await page.keyboard.press('f');await expect(note).toHaveCount(0);
 await canvas.focus();
 for(const rejected of [{ctrlKey:true},{repeat:true},{isComposing:true}]){
  await canvas.dispatchEvent('keydown',{bubbles:true,key:'f',...rejected});await expect(note).toHaveCount(0);
 }
 await page.keyboard.press('f');
 await expect(note).toBeVisible();
 await expect(canvas).toBeFocused();
 await expect.poll(pixels,{timeout:10000}).toBeGreaterThan(100);
 expect(await exported()).toBe(before);
});
