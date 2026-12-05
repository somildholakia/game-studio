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
 await page.goto('/');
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
