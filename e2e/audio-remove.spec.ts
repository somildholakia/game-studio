import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultAudio} from '../src/runtime/audio';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('keyboard WAV removal stops its preview, retains focus and restores the authored fallback',async({page})=>{
 await page.addInitScript(()=>{
  const state=window as Window&{removalAudioEvents:string[]};state.removalAudioEvents=[];
  const read=File.prototype.arrayBuffer;
  File.prototype.arrayBuffer=function(){
   if(this.name!=='invalid-pending.wav')return read.call(this);
   return new Promise<ArrayBuffer>((resolve,reject)=>{
    Object.assign(window,{releaseRemovalRead:()=>{read.call(this).then(resolve,reject);}});
   });
  };
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop,tone=OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(when?:number){start.call(this,when);state.removalAudioEvents.push('sample:'+this.buffer?.length);};
  AudioBufferSourceNode.prototype.stop=function(when?:number){stop.call(this,when);state.removalAudioEvents.push('stop sample');};
  OscillatorNode.prototype.start=function(when?:number){tone.call(this,when);state.removalAudioEvents.push('tone:'+this.frequency.value);};
 });
 const fallback={frequency:517,duration:.23,wave:'triangle' as const};
 const fixture:Project={...treasureTemplate(),audio:{...defaultAudio,volume:.6,tones:{...defaultAudio.tones,collect:fallback},cueVolumes:{collect:.35},samples:{
  collect:{name:'Collected.wav',data:Buffer.alloc(32000*2).toString('base64')},
  jump:{name:'Retained.wav',data:Buffer.alloc(1600*2).toString('base64')}
 }}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'remove-sound.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 const remove=audio.getByRole('button',{name:'Remove WAV effect',exact:true});
 const importer=audio.getByRole('button',{name:'Import WAV effect',exact:true});
 const preview=audio.getByRole('button',{name:'Preview sound',exact:true});
 const events=()=>page.evaluate(()=>(window as Window&{removalAudioEvents:string[]}).removalAudioEvents);
 const exportAudio=async()=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return (JSON.parse(await readFile((await (await download).path())!,'utf8')) as Project).audio;
 };
 await expect(audio.getByText('Collected.wav',{exact:true})).toBeVisible();
 await remove.focus();
 await audio.locator('input[type=file]').setInputFiles({name:'invalid-pending.wav',mimeType:'audio/wav',buffer:Buffer.from('bad WAV')});
 await expect(remove).toBeDisabled();
 await page.keyboard.press('Enter');
 await expect(audio.getByText('Collected.wav',{exact:true})).toBeVisible();
 await expect(importer).toHaveAttribute('aria-busy','true');
 await page.evaluate(()=>(window as Window&{releaseRemovalRead:()=>void}).releaseRemovalRead());
 await expect(audio.getByRole('alert')).toContainText(/wav/i);
 await expect(remove).toBeEnabled();
 await preview.click();
 await expect.poll(events).toEqual(['sample:32000']);
 await remove.focus();await page.keyboard.press('Enter');
 await expect(importer).toBeFocused();
 await expect(audio.getByText('WAV removed from collect. This event now uses its synthesized tone.',{exact:true})).toBeVisible();
 await expect(remove).toHaveCount(0);
 await expect.poll(events).toEqual(['sample:32000','stop sample']);
 await expect(audio.getByRole('button',{name:'Stop sound preview',exact:true})).toBeDisabled();
 await preview.click();
 await expect.poll(events).toEqual(['sample:32000','stop sample','tone:517']);
 const expected={...fixture.audio,samples:{jump:fixture.audio!.samples!.jump}};
 expect(await exportAudio()).toEqual(expected);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(audio.getByText('Collected.wav',{exact:true})).toBeVisible();
 await expect(audio.getByText('WAV removed from collect.',{exact:false})).toHaveCount(0);
 expect(await exportAudio()).toEqual(fixture.audio);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(remove).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(remove).toHaveCount(0);
 expect(await exportAudio()).toEqual(expected);
});
