import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {Project} from '../src/core/project';

test('keyboard texture import recovers after rejection and preserves embedded PNG pixels on reuse',async({page})=>{
 await page.goto('/');
 const box=page.getByRole('button',{name:'+ box',exact:true});
 await box.click();
 const src=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=16;c.height=8;const ctx=c.getContext('2d')!;
  ctx.fillStyle='#33aa77';ctx.fillRect(0,0,16,8);ctx.fillStyle='#ffc421';ctx.fillRect(8,0,8,8);
  return c.toDataURL('image/png').split(',')[1];
 });
 const panel=page.getByRole('group',{name:'Image texture',exact:true});
 const input=panel.locator('input[type=file]');
 const importButton=panel.getByRole('button',{name:'Import image texture',exact:true});
 await importButton.focus();
 const invalid=page.waitForEvent('filechooser');
 await page.keyboard.press('Enter');
 await (await invalid).setFiles({name:'broken.txt',mimeType:'text/plain',buffer:Buffer.from('not an image')});
 await expect(page.getByText(/Choose a static PNG or JPEG image/i)).toBeVisible();
 await expect(importButton).toHaveAttribute('aria-busy','false');
 await expect(importButton).toBeFocused();
 await expect(panel.getByRole('button',{name:'Remove image texture'})).toHaveCount(0);
 const valid=page.waitForEvent('filechooser');
 await page.keyboard.press('Space');
 await (await valid).setFiles({name:'paint.png',mimeType:'image/png',buffer:Buffer.from(src,'base64')});
 await expect(importButton).toBeFocused();
 await expect(panel.getByText('paint.png',{exact:true})).toBeVisible();
 await panel.getByLabel('Image horizontal repeat').fill('2');
 const exportProject=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 const before=await exportProject();
 const source=(JSON.parse(before) as Project).entities.find(e=>e.material?.imageTexture)?.material?.imageTexture;
 expect(source?.repeatU).toBe(2);
 const button=panel.getByRole('button',{name:'Download embedded PNG',exact:true});await expect(button).toBeVisible({timeout:3000});
 await button.focus();
 const downloaded=page.waitForEvent('download');await page.keyboard.press('Enter');
 const png=await downloaded;expect(png.suggestedFilename()).toBe('embedded-texture.png');
 const bytes=await readFile((await png.path())!);expect(bytes.readUInt32BE(16)).toBe(128);expect(bytes.readUInt32BE(20)).toBe(128);
 await expect(button).toBeFocused();expect(await exportProject()).toBe(before);
 await box.click();await expect(button).toHaveCount(0);
 await input.setInputFiles({name:png.suggestedFilename(),mimeType:'image/png',buffer:bytes});
 await expect(panel.getByText(png.suggestedFilename(),{exact:true})).toBeVisible();
 const saved=(JSON.parse(await exportProject()) as Project).entities.flatMap(e=>e.material?.imageTexture?[e.material.imageTexture]:[]);
 expect(saved).toHaveLength(2);
 expect(saved.find(t=>t.name==='paint.png')).toEqual(source);
 expect(saved.find(t=>t.name===png.suggestedFilename())).toEqual({name:png.suggestedFilename(),data:source?.data,repeatU:1,repeatV:1});
});

test('pending image texture respects newer material finish and pattern choices',async({page})=>{
 await page.addInitScript(()=>{
  const read=File.prototype.arrayBuffer;
  File.prototype.arrayBuffer=async function(){
   if(this.name.startsWith('held-')){
    document.documentElement.dataset.textureReading=this.name;
    await new Promise<void>(resolve=>window.addEventListener('release-texture-read',()=>resolve(),{once:true}));
   }
   return read.call(this);
  };
 });
 await page.goto('/');
 await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.locator("aside").last().getByLabel("Name",{exact:true}).fill("Texture race target");
 const png=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
 const material=page.getByRole('group',{name:'Material Studio',exact:true});
 const panel=material.getByRole('group',{name:'Image texture',exact:true});
 const release=()=>page.evaluate(()=>window.dispatchEvent(new Event('release-texture-read')));
 const choose=async(name:string)=>{
  await panel.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  if(name.startsWith('held-'))await expect(page.locator('html')).toHaveAttribute('data-texture-reading',name);
 };
 await choose('held-finish.png');
 const metallic=material.getByRole('slider',{name:/metallic/});
 await metallic.focus();await page.keyboard.press('End');
 await expect(metallic).toHaveValue('1');
 await release();
 await expect(panel.getByText('held-finish.png',{exact:true})).toBeVisible();
 await expect(metallic).toHaveValue('1');
 await panel.getByRole('button',{name:'Remove image texture'}).click();
 await choose('held-pattern.png');
 await material.getByRole('checkbox',{name:'Enable texture'}).check();
 const pattern=material.getByLabel('Pattern',{exact:true});
 await pattern.selectOption('brick');
 await release();
 await expect(page.getByText('Texture changed during import. Try again.',{exact:false})).toBeVisible();
 await expect(pattern).toHaveValue('brick');
 await expect(panel.getByText('held-pattern.png',{exact:true})).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await page.getByRole('button',{name:'Texture race target',exact:true}).click();
 await expect(pattern).toHaveValue('brick');
 await choose('retry.png');
 await expect(panel.getByText('retry.png',{exact:true})).toBeVisible();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved=JSON.parse(await readFile((await (await pending).path())!,'utf8')) as Project;
 expect(saved.entities.find(e=>e.material?.imageTexture)?.material).toMatchObject({metallic:1,imageTexture:{name:'retry.png'}});
 expect(saved.entities.find(e=>e.material?.imageTexture)?.material?.texture).toBeUndefined();
});
