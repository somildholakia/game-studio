import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {importWav} from '../src/runtime/wav';
import type {Project} from '../src/core/project';

function stereoWav(){
 const wav=Buffer.alloc(44+8*4);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(32000,28);
 wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 for(let i=0;i<8;i++){wav.writeInt16LE(i%2===0?20000:-16000,44+i*4);wav.writeInt16LE(1000,46+i*4);}
 return wav;
}

test('keyboard WAV import keeps focus after rejection and preserves normalized cue on reuse',async({page})=>{
 const wav=stereoWav();
 const expected=importWav('source.wav',wav);
 await page.goto('/?advanced');
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 const input=audio.locator('input[type=file]'),event=audio.getByLabel('Sound event');
 const importButton=audio.getByRole('button',{name:'Import WAV effect',exact:true});
 await importButton.focus();
 const invalid=page.waitForEvent('filechooser');await page.keyboard.press('Enter');
 await (await invalid).setFiles({name:'broken.wav',mimeType:'audio/wav',buffer:Buffer.from('not a WAV')});
 await expect(audio.getByRole('alert')).toContainText(/wav/i);
 await expect(importButton).toHaveAttribute('aria-busy','false');
 await expect(importButton).toBeFocused();
 await expect(audio.getByRole('button',{name:'Remove WAV effect'})).toHaveCount(0);
 const valid=page.waitForEvent('filechooser');await page.keyboard.press('Space');
 await (await valid).setFiles({name:'source.wav',mimeType:'audio/wav',buffer:wav});
 await expect(audio.getByText('source.wav',{exact:true})).toBeVisible();
 await expect(audio.getByRole('alert')).toHaveCount(0);
 await expect(importButton).toBeFocused();
 const exportProject=async()=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await download).path())!,'utf8');
 };
 const original=await exportProject();
 const normalized=audio.getByRole('button',{name:'Download normalized WAV',exact:true});
 await expect(normalized).toBeVisible({timeout:3000});
 await normalized.focus();const download=page.waitForEvent('download');await page.keyboard.press('Enter');
 const file=await download;expect(file.suggestedFilename()).toBe('collect-normalized.wav');
 const normalizedBytes=await readFile((await file.path())!);
 expect(normalizedBytes.readUInt16LE(22)).toBe(1);
 expect(normalizedBytes.readUInt32LE(24)).toBe(16000);
 expect(importWav('source.wav',normalizedBytes)).toEqual(expected);
 await expect(normalized).toBeFocused();
 expect(await exportProject()).toBe(original);
 await event.selectOption('jump');
 await expect(normalized).toHaveCount(0);
 await input.setInputFiles({name:file.suggestedFilename(),mimeType:'audio/wav',buffer:normalizedBytes});
 await expect(audio.getByText(file.suggestedFilename(),{exact:true})).toBeVisible();
 const exported:Project=JSON.parse(await exportProject());
 expect(exported.audio?.samples?.collect).toEqual(expected);
 expect(exported.audio?.samples?.jump).toEqual({name:file.suggestedFilename(),data:expected.data});
 const reuse=audio.getByText('Reuse imported WAV',{exact:true});
 const source=audio.getByRole('combobox',{name:'WAV source event',exact:true});
 const copy=audio.getByRole('button',{name:'Copy WAV into empty event',exact:true});
 await reuse.click();await source.selectOption('collect');
 await expect(copy).toBeDisabled();await copy.focus();await page.keyboard.press('Enter');
 expect(JSON.parse(await exportProject()).audio).toEqual(exported.audio);
 await event.selectOption('checkpoint');await source.selectOption('collect');
 await expect(copy).toBeEnabled();await copy.focus();await page.keyboard.press('Space');
 await expect(copy).toBeFocused();await expect(copy).toBeDisabled();
 const nextAudio={...exported.audio,samples:{...exported.audio?.samples,checkpoint:expected}};
 expect(JSON.parse(await exportProject()).audio).toEqual(nextAudio);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(JSON.parse(await exportProject()).audio).toEqual(exported.audio);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await event.selectOption('checkpoint');
 const reused=page.waitForEvent('download');await normalized.click();
 const checkpoint=await reused;expect(checkpoint.suggestedFilename()).toBe('checkpoint-normalized.wav');
 expect(await readFile((await checkpoint.path())!)).toEqual(normalizedBytes);
 expect(JSON.parse(await exportProject()).audio).toEqual(nextAudio);
});

test('switching sound events cancels its pending WAV import without interrupting the next import',async({page})=>{
 await page.addInitScript(()=>{
  const originals=File.prototype.arrayBuffer;
  const release:Record<string,()=>void>={};
  Object.assign(window,{releaseWavRead:release});
  File.prototype.arrayBuffer=function(){
   if(!this.name.endsWith('-pending.wav'))return originals.call(this);
   return new Promise<ArrayBuffer>((resolve,reject)=>{
    release[this.name]=()=>{originals.call(this).then(resolve,reject);};
   });
  };
 });
 await page.goto('/?advanced');
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 const event=audio.getByLabel('Sound event');
 const button=audio.getByRole('button',{name:'Import WAV effect',exact:true});
 const wav=stereoWav();
 const selectFile=async(name:string)=>{
  await button.focus();
  const file=page.waitForEvent('filechooser'); await page.keyboard.press('Enter');
  await (await file).setFiles({name,mimeType:'audio/wav',buffer:wav});
  await expect(button).toHaveAttribute('aria-busy','true');
 };
 const release=async(name:string)=>page.evaluate(name=>{
  const callbacks=(window as unknown as {releaseWavRead:Record<string,()=>void>}).releaseWavRead;
  callbacks[name]();
 },name);
 await selectFile('old-pending.wav');
 await event.selectOption('jump');
 await expect(audio.getByText('WAV import canceled because the sound event changed.',{exact:true})).toBeVisible();
 await expect(button).toHaveAttribute('aria-busy','false');
 await selectFile('new-pending.wav');
 await release('old-pending.wav');
 await expect(button).toHaveAttribute('aria-busy','true');
 await expect(audio.getByRole('button',{name:'Remove WAV effect'})).toHaveCount(0);
 await release('new-pending.wav');
 await expect(audio.getByText('new-pending.wav',{exact:true})).toBeVisible();
 await expect(button).toHaveAttribute('aria-busy','false');
 await event.selectOption('collect');
 await expect(audio.getByRole('button',{name:'Remove WAV effect'})).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await event.selectOption('jump');
 await expect(audio.getByText('new-pending.wav',{exact:true})).toBeVisible();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const exported:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(exported.audio?.samples).toEqual({jump:importWav('new-pending.wav',wav)});
});
