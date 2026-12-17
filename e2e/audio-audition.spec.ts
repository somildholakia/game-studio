import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultAudio} from '../src/runtime/audio';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('compare a WAV override with the retained tone without editing the project',async({page})=>{
 await page.addInitScript(()=>{
  const state=window as Window&{audition:string[]};state.audition=[];
  const sampleStart=AudioBufferSourceNode.prototype.start,sampleStop=AudioBufferSourceNode.prototype.stop,toneStart=OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(when?:number){sampleStart.call(this,when);state.audition.push('sample:'+this.buffer?.length);};
  AudioBufferSourceNode.prototype.stop=function(when?:number){sampleStop.call(this,when);state.audition.push('stop sample');};
  OscillatorNode.prototype.start=function(when?:number){toneStart.call(this,when);state.audition.push('fallback');};
 });
 const pcm=Buffer.alloc(32000*2);for(let i=0;i<32000;i++)pcm.writeInt16LE(Math.round(Math.sin(i/8)*250),i*2);
 const fixture:Project={...treasureTemplate(),audio:{...defaultAudio,samples:{collect:{name:'Collect effect.wav',data:pcm.toString('base64')}}}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'audio-audition.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 await expect(audio.getByText('Collect effect.wav',{exact:true})).toBeVisible();
 const fallback=audio.getByRole('button',{name:'Preview synthesized fallback',exact:true});
 await fallback.focus({timeout:5000});
 const events=()=>page.evaluate(()=>(window as Window&{audition:string[]}).audition);
 await audio.getByRole('button',{name:'Preview sound',exact:true}).click();
 await expect.poll(events).toEqual(['sample:32000']);
 await fallback.focus();await page.keyboard.press('Enter');
 await expect.poll(events).toEqual(['sample:32000','stop sample','fallback']);
 await expect(audio.getByLabel('Enable game sounds',{exact:true})).not.toBeChecked();
 await expect(audio.getByText('Collect effect.wav',{exact:true})).toBeVisible();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const exported:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(exported.audio).toEqual(fixture.audio);
 await audio.getByRole('combobox',{name:/^Sound event/}).selectOption('jump');
 await expect(fallback).toHaveCount(0);
});

test('stop a pending or playing sound preview without editing the saved cue',async({page})=>{
 await page.addInitScript(()=>{
  const state=window as Window&{previewEvents:string[];releasePreviewAudio?:()=>Promise<void>};state.previewEvents=[];
  const realState=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state')!.get!;
  const resume=AudioContext.prototype.resume;
  let delay=true;
  Object.defineProperty(AudioContext.prototype,'state',{configurable:true,get(){return delay?'suspended':realState.call(this);}});
  AudioContext.prototype.resume=function(){
   if(!delay)return resume.call(this);
   return new Promise<void>((resolve,reject)=>{
    state.previewEvents.push('pending');
    state.releasePreviewAudio=async()=>{delay=false;await resume.call(this).then(resolve,reject);};
   });
  };
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(when?:number){start.call(this,when);state.previewEvents.push('wav started');};
  AudioBufferSourceNode.prototype.stop=function(when?:number){stop.call(this,when);state.previewEvents.push('wav stopped');};
 });
 const pcm=Buffer.alloc(64000);for(let i=0;i<32000;i++)pcm.writeInt16LE(Math.round(Math.sin(i/8)*300),i*2);
 const fixture:Project={...treasureTemplate(),audio:{...defaultAudio,samples:{collect:{name:'Audition.wav',data:pcm.toString('base64')}}}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'audition.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 await expect(panel.getByText('Audition.wav',{exact:true})).toBeVisible();
 const play=panel.getByRole('button',{name:'Preview sound',exact:true});
 const stop=panel.getByRole('button',{name:'Stop sound preview',exact:true});
 const events=()=>page.evaluate(()=>(window as Window&{previewEvents:string[]}).previewEvents);
 await expect(stop).toBeDisabled();
 await play.click();
 await expect.poll(events).toEqual(['pending']);
 await expect(panel.getByText('Starting sound preview…',{exact:true})).toHaveAttribute('aria-live','polite');
 await stop.focus();await page.keyboard.press('Enter');await expect(stop).toBeFocused();await expect(stop).toBeDisabled();
 await page.evaluate(async()=>await (window as Window&{releasePreviewAudio:()=>Promise<void>}).releasePreviewAudio());
 expect(await events()).toEqual(['pending']);
 await play.click();await expect(panel.getByText('Sound preview playing.',{exact:true})).toBeVisible();
 await stop.focus();await page.keyboard.press('Space');await expect(stop).toBeFocused();await expect(stop).toBeDisabled();
 await expect.poll(events).toEqual(['pending','wav started','wav stopped']);
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 expect(saved.audio).toEqual(fixture.audio);
});
