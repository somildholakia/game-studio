import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {importWav} from '../src/runtime/wav';
import type {Project} from '../src/core/project';

test('download the actual normalized cue without editing the project, then reuse it on another event',async({page})=>{
 const wav=Buffer.alloc(44+8*4);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(32000,28);
 wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 for(let i=0;i<8;i++){wav.writeInt16LE(i%2===0?20000:-16000,44+i*4);wav.writeInt16LE(1000,46+i*4);}
 const expected=importWav('source.wav',wav);
 await page.goto('/');
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 const input=audio.getByLabel('Import WAV effect'),event=audio.getByLabel('Sound event');
 await input.setInputFiles({name:'source.wav',mimeType:'audio/wav',buffer:wav});
 await expect(audio.getByText('source.wav',{exact:true})).toBeVisible();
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
});
