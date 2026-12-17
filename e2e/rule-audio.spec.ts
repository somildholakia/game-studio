import {test,expect,type Page,type Locator} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {defaultAudio} from '../src/runtime/audio';
import type {Project} from '../src/core/project';

type CapturedAudio=Window&{toneStarts:number[];audioResume:string[];gainTargets:number[];lastAudioContext?:BaseAudioContext};
const ruleAudio=777;
const heard=(page:Page)=>page.evaluate(frequency=>(window as CapturedAudio).toneStarts.filter(tone=>tone===frequency),ruleAudio);

async function walkZones(page:Page,hud:Locator){
 // The native start cue indicates the browser has finished audio unlock. In
 // headless Firefox a software output stream may take longer to start.
 await expect.poll(()=>page.evaluate(()=>(window as CapturedAudio).toneStarts),{message:'the built-in start tone reaches native Web Audio'}).toContain(440);
 await page.locator('canvas').focus();
 await page.keyboard.down('d');
 await expect(hud).toContainText('Quiet room entered');
 expect(await heard(page)).toEqual([]);
 await expect(hud).toContainText('Sound room entered');
 await page.keyboard.up('d');
 await expect.poll(()=>page.evaluate(expected=>{
  const state=window as CapturedAudio;
  return {matching:state.toneStarts.filter(frequency=>frequency===expected),started:state.toneStarts,resume:state.audioResume,context:state.lastAudioContext?.state};
 },ruleAudio),{message:'the selected cue reaches a real Web Audio oscillator'}).toMatchObject({matching:[ruleAudio]});
 const audible=await page.evaluate(()=>(window as CapturedAudio).gainTargets.filter(n=>n>.0001));
 expect(audible).toHaveLength(2);
 expect(audible[0]).toBeCloseTo(.036,6); // Other events retain the master level.
 expect(audible[1]).toBeCloseTo(.009,6); // Master .2 * event .25 * tone envelope .18.
}

test('author a source-scoped sound rule and play the same cue in editor and downloaded play',async({page},testInfo)=>{
 await page.addInitScript(()=>{
  const capture=window as CapturedAudio;
  capture.toneStarts=[];capture.audioResume=[];capture.gainTargets=[];
  const ramp=AudioParam.prototype.exponentialRampToValueAtTime;
  AudioParam.prototype.exponentialRampToValueAtTime=function(value:number,time:number){
   const result=ramp.call(this,value,time);capture.gainTargets.push(value);return result;
  };
  const resume=AudioContext.prototype.resume;
  AudioContext.prototype.resume=function(){
   capture.audioResume.push('requested: '+this.state);
   return resume.call(this).then(()=>{capture.audioResume.push('resolved: '+this.state);},error=>{
    capture.audioResume.push('rejected: '+String(error));throw error;
   });
  };
  // Record the acknowledged parameter write. A cross-browser getter can
  // still reflect the preceding audio render quantum when start() is called.
  const frequencyWrites=new WeakMap<AudioParam,number>();
  const param=Object.getOwnPropertyDescriptor(AudioParam.prototype,'value')!;
  Object.defineProperty(AudioParam.prototype,'value',{...param,set(this:AudioParam,value:number){
   param.set!.call(this,value);frequencyWrites.set(this,value);
  }});
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(when?:number){
   const frequency=frequencyWrites.get(this.frequency)??this.frequency.value;
   const result=start.call(this,when);
   capture.lastAudioContext=this.context;
   capture.toneStarts.push(frequency);
   return result;
  };
 });
 const project:Project={version:1,name:'Two sound rooms',entities:[
  {id:'player',kind:'box',role:'player',name:'Player',position:[-4,.75,0],rotation:[0,0,0],scale:[1,1,1],color:'#2266bb'},
  {id:'quiet',kind:'box',role:'trigger',name:'Quiet room',position:[-1.75,1,0],rotation:[0,0,0],scale:[.5,1.5,2],color:'#4cc884'},
  {id:'sound',kind:'box',role:'trigger',name:'Sound room',position:[2,1,0],rotation:[0,0,0],scale:[.5,1.5,2],color:'#c8774c'},
 ],audio:{...defaultAudio,tones:{...defaultAudio.tones,checkpoint:{frequency:ruleAudio,duration:.08,wave:'sine'}}},logic:{autoWin:false,rules:[
  {id:'quiet',event:'zone-enter',sourceId:'quiet',minScore:0,action:{kind:'message',text:'Quiet room entered'}},
  {id:'sound',event:'zone-enter',sourceId:'sound',minScore:0,action:{kind:'message',text:'Sound room entered'}},
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'rooms.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('header')).toContainText('Two sound rooms');
 await page.getByRole('button',{name:'+ Add event rule',exact:true}).click();
 const rule=page.getByRole('group',{name:'Rule 3',exact:true});
 await rule.getByLabel('When').selectOption('zone-enter');
 await rule.getByLabel('Event object',{exact:true}).selectOption('sound');
 await rule.getByLabel('Do').selectOption('sound');
 await rule.getByLabel('Sound cue').selectOption('checkpoint');
 await rule.getByLabel('Run once per life',{exact:true}).check();
 await page.getByLabel('Enable game sounds',{exact:true}).check();
 const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 await audio.getByRole('combobox',{name:'Sound event',exact:true}).selectOption('checkpoint');
 const level=audio.getByRole('slider',{name:'Event sound volume',exact:true});
 await level.focus();await page.keyboard.press('Home');
 for(let step=0;step<5;step++)await page.keyboard.press('ArrowRight');
 await expect(level).toHaveAttribute('aria-valuetext','25 percent');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(rule.getByLabel('Sound cue')).toHaveValue('checkpoint');
 await audio.getByRole('combobox',{name:'Sound event',exact:true}).selectOption('checkpoint');
 await expect(level).toHaveValue('0.25');
 await expect(rule.getByLabel('Event object',{exact:true})).toHaveValue('sound');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await walkZones(page,page.getByRole('status'));
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('sound-rooms.html');
 await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 0');
 await page.getByRole('button',{name:'Restart',exact:true}).click(); // trusted offline start unlocks audio
 await walkZones(page,page.locator('#hud'));
});
