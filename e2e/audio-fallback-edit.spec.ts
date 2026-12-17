import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultAudio} from '../src/runtime/audio';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('edit a synthesized fallback without replacing its WAV',async({page})=>{
 await page.addInitScript(()=>{
  const state=window as Window&{fallbackEvents:string[]};state.fallbackEvents=[];
  const sampleStart=AudioBufferSourceNode.prototype.start,toneStart=OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(when?:number){sampleStart.call(this,when);state.fallbackEvents.push('sample:'+this.buffer?.length);};
  OscillatorNode.prototype.start=function(when?:number){toneStart.call(this,when);state.fallbackEvents.push('tone:'+this.frequency.value);};
 });
 const pcm=Buffer.alloc(16000*2);
 const sourceTone={frequency:517,duration:.23,wave:'square' as const};
 const fixture:Project={...treasureTemplate(),audio:{...defaultAudio,tones:{...defaultAudio.tones,jump:sourceTone},samples:{
  collect:{name:'Retained.wav',data:pcm.toString('base64')},
  jump:{name:'Not copied.wav',data:Buffer.alloc(1600*2).toString('base64')}
 }}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'fallback-edit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 await expect(audio.getByText('Retained.wav',{exact:true})).toBeVisible();
 const frequency=audio.getByRole('slider',{name:/^Frequency \(Hz\)/});
 const original=defaultAudio.tones.collect.frequency;
 await expect(frequency).toBeEnabled({timeout:5000});
 await frequency.focus();await page.keyboard.press('ArrowRight');
 await expect(frequency).toHaveValue(String(original+1));
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(frequency).toHaveValue(String(original));
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(frequency).toHaveValue(String(original+1));
 await audio.getByText('Copy a synthesized tone',{exact:true}).click({timeout:4000});
 const source=audio.getByRole('combobox',{name:'Tone source',exact:true});
 await expect(source.getByRole('option',{name:'collect',exact:true})).toHaveCount(0);
 await source.selectOption('jump');
 const copy=audio.getByRole('button',{name:'Copy tone into this event',exact:true});
 await copy.focus();await page.keyboard.press('Enter');
 await expect(copy).toBeFocused();await expect(copy).toBeDisabled();
 await page.keyboard.press('Space');await expect(copy).toBeFocused();
 await expect(frequency).toHaveValue(String(sourceTone.frequency));
 await expect(audio.getByText('Retained.wav',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(frequency).toHaveValue(String(original+1));
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(frequency).toHaveValue(String(sourceTone.frequency));
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(frequency).toHaveValue(String(sourceTone.frequency));
 const events=()=>page.evaluate(()=>(window as Window&{fallbackEvents:string[]}).fallbackEvents);
 await audio.getByRole('button',{name:'Preview sound',exact:true}).click();
 await expect.poll(events).toEqual(['sample:16000']);
 await audio.getByRole('button',{name:'Preview synthesized fallback',exact:true}).click();
 await expect.poll(events).toEqual(['sample:16000','tone:'+sourceTone.frequency]);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const exported:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(exported.audio).toEqual({...fixture.audio,tones:{...fixture.audio!.tones,collect:sourceTone}});
});
