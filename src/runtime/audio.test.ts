import {describe,it,expect} from 'vitest';import {readAudio,defaultAudio} from './audio';describe('audio settings',()=>{it('copies defaults and validates bounds',()=>{expect(readAudio(undefined)).toEqual(defaultAudio);expect(readAudio(undefined)).not.toBe(defaultAudio);expect(()=>readAudio({...defaultAudio,volume:2})).toThrow();expect(()=>readAudio({...defaultAudio,tones:{...defaultAudio.tones,jump:{frequency:Infinity,duration:.1,wave:'sine'}}})).toThrow();});});
it('preserves legacy tone-only projects and validates embedded samples',()=>{const {checkpoint,lose,...tones}=defaultAudio.tones;expect(readAudio({...defaultAudio,tones}).tones).toEqual(defaultAudio.tones);expect(readAudio({...defaultAudio,samples:{collect:{name:'key.wav',data:'AAA='}}}).samples?.collect?.name).toBe('key.wav');expect(()=>readAudio({...defaultAudio,samples:{collect:{name:'bad.wav',data:'AA=='}}})).toThrow();});

it('keeps bounded per-event mix settings, including silent cues, and omits defaults',()=>{
 expect(readAudio({...defaultAudio,cueVolumes:{start:1,jump:0,collect:.3}}).cueVolumes).toEqual({jump:0,collect:.3});
 expect(readAudio({...defaultAudio,cueVolumes:{start:1}})).toEqual(defaultAudio);
 for(const cueVolumes of [{unknown:.5},{start:-.1},{start:1.1},{start:NaN},{start:'0'},[],null]){
  expect(()=>readAudio({...defaultAudio,cueVolumes})).toThrow('Invalid event sound level');
 }
});
