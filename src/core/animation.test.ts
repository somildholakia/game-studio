import {describe,it,expect} from 'vitest';import {capture,mirrorTranslationPath,copyKeyframe,sample,readClip,retimeKeyframe,scaleClipDuration} from './animation';import {entity,duplicateEntity} from './project';
describe('transform clips',()=>{it('captures and interpolates ordered poses',()=>{let e=entity('box');e.position=[0,0,0];e.animation=capture(e,0);e.position=[4,2,-2];const clip=capture(e,2);expect(sample(clip,1).position).toEqual([2,1,-1]);expect(sample(clip,3).position).toEqual([2,1,-1]);expect(sample({...clip,loop:false},9).position).toEqual([4,2,-2]);});it('rejects missing zero, duplicates and non-finite values',()=>{const e=entity('box'),clip=capture(e,0);expect(()=>readClip({...clip,keys:[{...clip.keys[0],time:1}]})).toThrow();expect(()=>readClip({...clip,keys:[clip.keys[0],clip.keys[0]]})).toThrow();});});

it('offsets animation positions when duplicating an object',()=>{const e=entity('box');e.animation=capture(e,0);const copy=duplicateEntity(e);expect(copy.animation?.keys[0].position[0]).toBe(e.position[0]+1);expect(e.animation.keys[0].position[0]).toBe(e.position[0]);});

it('samples smooth and stepped clips with exact keyframe boundaries',()=>{
 const e=entity('box');e.position=[0,0,0];e.animation=capture(e,0);e.position=[8,0,0];const clip=capture(e,2);
 expect(sample({...clip,interpolation:'smooth'},.5).position[0]).toBeCloseTo(1.25);
 expect(sample({...clip,interpolation:'step'},1.99).position[0]).toBe(0);
 expect(sample({...clip,interpolation:'step',loop:false},2).position[0]).toBe(8);
 expect(sample(clip,NaN).position[0]).toBe(0);
});
it('plays ping-pong loops and preserves options when capturing a pose',()=>{
 const e=entity('box');e.position=[0,0,0];e.animation={...capture(e,0),interpolation:'smooth',pingPong:true};e.position=[8,0,0];const clip=capture(e,2);
 expect(readClip(clip)).toEqual(clip);expect(clip.interpolation).toBe('smooth');
 expect(sample(clip,2).position[0]).toBe(8);expect(sample(clip,3).position[0]).toBe(4);
 expect(sample(clip,4).position[0]).toBe(0);expect(sample(clip,-1).position[0]).toBe(4);
 expect(sample({...clip,loop:false},3).position[0]).toBe(8);
 expect(()=>readClip({...clip,interpolation:'invalid'})).toThrow();
 expect(()=>readClip({...clip,pingPong:'yes'})).toThrow();
});

it('retimes the same authored pose across other keys without mutating the clip',()=>{
 const e=entity('box');
 e.animation={...capture(e,0),loop:true,interpolation:'smooth',pingPong:true};
 e.position=[4,2,-2];e.rotation=[1,0,0];e.scale=[1,2,1];e.animation=capture(e,1);
 e.position=[8,0,0];const clip=capture(e,2),before=JSON.stringify(clip);
 const moved=retimeKeyframe(clip,1,3.5);
 expect(moved.keys.map(key=>key.time)).toEqual([0,2,3.5]);
 expect(moved.keys[2]).toEqual({...clip.keys[1],time:3.5});
 expect(moved).toMatchObject({loop:true,interpolation:'smooth',pingPong:true});
 expect(sample({...moved,loop:false},3.5).position).toEqual(clip.keys[1].position);
 expect(retimeKeyframe(clip,1,1)).toBe(clip);
 expect(()=>retimeKeyframe(clip,0,1.5)).toThrow('starting keyframe');
 expect(()=>retimeKeyframe(clip,1,2)).toThrow('already exists');
 expect(()=>retimeKeyframe(clip,4,5)).toThrow('existing keyframe');
 for(const time of [0,-1,61,NaN,Infinity])expect(()=>retimeKeyframe(clip,1,time)).toThrow('above 0');
 expect(JSON.stringify(clip)).toBe(before);
});

it('scales clip time proportionally while preserving poses and ping-pong timing',()=>{
 const e=entity('box');e.animation={...capture(e,0),loop:true,pingPong:true,interpolation:'smooth'};
 e.position=[2,1,0];e.animation=capture(e,.75);
 e.position=[4,1,0];const clip=capture(e,3),before=JSON.stringify(clip);
 const extended=scaleClipDuration(clip,6);
 expect(extended.keys.map(key=>key.time)).toEqual([0,1.5,6]);
 expect(extended.keys.map(({time,...pose})=>pose)).toEqual(clip.keys.map(({time,...pose})=>pose));
 expect(extended).toMatchObject({loop:true,pingPong:true,interpolation:'smooth'});
 expect(sample(extended,9)).toEqual(sample(clip,4.5));
 expect(scaleClipDuration(extended,1.5).keys.map(k=>k.time)).toEqual([0,.375,1.5]);
 expect(scaleClipDuration(clip,3)).toBe(clip);
 expect(()=>scaleClipDuration({...clip,keys:[clip.keys[0]]},3)).toThrow('Add another keyframe');
 for(const duration of [0,-1,61,NaN,Infinity])expect(()=>scaleClipDuration(clip,duration)).toThrow('above 0');
 expect(()=>scaleClipDuration(clip,Number.MIN_VALUE)).toThrow('distinct keyframe times');
 expect(JSON.stringify(clip)).toBe(before);
});

it('copies authored poses without aliasing arrays, mutating the clip or overwriting keys',()=>{
 const prop=entity('box');
 prop.animation={...capture(prop,0),interpolation:'smooth',pingPong:true};
 prop.position=[4,1,0];prop.rotation=[1,0,0];prop.scale=[2,1,1];
 const clip=capture(prop,2),before=structuredClone(clip);
 const result=copyKeyframe(clip,0,1);
 expect(result).toEqual({...before,keys:[before.keys[0],{...before.keys[0],time:1},before.keys[1]]});
 const appended=copyKeyframe(clip,2,60);
 const source=clip.keys[1],copy=appended.keys[2];
 for(const field of ['position','rotation','scale'] as const)expect(copy[field]).not.toBe(source[field]);
 expect(clip).toEqual(before);
 expect(()=>copyKeyframe(clip,3,4)).toThrow('existing keyframe');
 expect(()=>copyKeyframe(clip,0,2)).toThrow('already exists');
 for(const time of [0,-1,61,NaN,Infinity])expect(()=>copyKeyframe(clip,0,time)).toThrow('above 0');
 const full={...clip,keys:Array.from({length:128},(_,i)=>({...source,time:i/4}))};
 expect(()=>copyKeyframe(full,0,60)).toThrow('128 keyframes');
});

it('mirrors a path relative to its first coordinate, rejecting an out-of-bounds result',()=>{
 const object=entity('box');object.position=[7,1,9];object.animation=capture(object,0);
 object.position=[8,2,12];const original=capture(object,2);
 const mirrored=mirrorTranslationPath(original,2);
 expect(mirrored.keys[0]).toEqual(original.keys[0]);
 expect(mirrored.keys[1]).toEqual({...original.keys[1],position:[8,2,6]});
 expect(mirrorTranslationPath(mirrored,2)).toEqual(original);
 const vertical=mirrorTranslationPath(original,1);
 expect(vertical.keys[0]).toEqual(original.keys[0]);
 expect(vertical.keys[1]).toEqual({...original.keys[1],position:[8,0,12]});
 expect(mirrorTranslationPath(vertical,1)).toEqual(original);
 const edge={...object,position:[100000,0,0] as [number,number,number],animation:undefined};
 const atLimit=capture(edge,0);
 const retreat=capture({...edge,position:[99999,0,0],animation:atLimit},1);
 expect(()=>mirrorTranslationPath(retreat,0)).toThrow('Invalid animation keyframe');
 expect(retreat.keys[1].position[0]).toBe(99999);
 const top={...object,position:[0,100000,0] as [number,number,number],animation:undefined};
 const atTop=capture(top,0);
 const descent=capture({...top,position:[0,99999,0],animation:atTop},1);
 expect(()=>mirrorTranslationPath(descent,1)).toThrow('Invalid animation keyframe');
 expect(descent.keys[1].position[1]).toBe(99999);
});
