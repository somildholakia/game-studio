import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {Project} from '../src/core/project';

test('download embedded texture pixels without baking repeat, then reuse the PNG on another object',async({page})=>{
 await page.goto('/');
 const box=page.getByRole('button',{name:'+ box',exact:true});
 await box.click();
 const src=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=16;c.height=8;const ctx=c.getContext('2d')!;
  ctx.fillStyle='#33aa77';ctx.fillRect(0,0,16,8);ctx.fillStyle='#ffc421';ctx.fillRect(8,0,8,8);
  return c.toDataURL('image/png').split(',')[1];
 });
 const panel=page.getByRole('group',{name:'Image texture',exact:true});
 const input=panel.getByLabel('Import image texture');
 await input.setInputFiles({name:'paint.png',mimeType:'image/png',buffer:Buffer.from(src,'base64')});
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
