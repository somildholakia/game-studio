import {describe,it,expect} from 'vitest';
import {importWav,decodeSoundSample,readSoundSample,exportNormalizedWav} from './wav';
function wav(rate=8000,frames=8,channels=2){const bytes=new Uint8Array(44+frames*channels*2),v=new DataView(bytes.buffer);for(const [i,t] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']] as const)bytes.set(new TextEncoder().encode(t),i);v.setUint32(4,bytes.length-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);v.setUint32(40,bytes.length-44,true);for(let i=0;i<frames;i++)for(let c=0;c<channels;c++)v.setInt16(44+(i*channels+c)*2,c===0?16384:0,true);return bytes;}
describe('WAV importer',()=>{it('downmixes stereo and resamples deterministically',()=>{const s=importWav('sound.wav',wav());const pcm=decodeSoundSample(s);expect(pcm.length).toBe(16);expect(Array.from(pcm)).toEqual(Array(16).fill(.25));expect(readSoundSample(s)).toEqual(s);});it('rejects malformed headers, non-PCM and excessive duration',()=>{expect(()=>importWav('x.wav',wav(8000,16001))).toThrow();const b=wav();new DataView(b.buffer).setUint16(20,3,true);expect(()=>importWav('x.wav',b)).toThrow();expect(()=>importWav('x.wav',wav().subarray(0,45))).toThrow();});});

it('exports exact signed PCM16 at the two-second limit and rejects malformed data',()=>{
 const pcm=new Uint8Array(64000),view=new DataView(pcm.buffer);
 view.setInt16(0,-32768,true);view.setInt16(2,32767,true);view.setInt16(pcm.length-2,-7,true);
 let binary='';for(let i=0;i<pcm.length;i+=8192)binary+=String.fromCharCode(...pcm.subarray(i,i+8192));
 const sample={name:'effect.wav',data:btoa(binary)},out=exportNormalizedWav(sample);
 expect(out.subarray(44)).toEqual(pcm);expect(importWav(sample.name,out)).toEqual(sample);
 expect(()=>exportNormalizedWav({name:'invalid',data:'AA=='})).toThrow('Invalid sound sample');
});
