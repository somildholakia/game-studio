import {expect,it} from 'vitest';
import {reverseClip,sample,type Clip,type Keyframe} from './animation';
const frame=(time:number,x:number):Keyframe=>({time,position:[x,0,0],rotation:[x/10,0,0],scale:[1+x/10,1,1]});
it('reverses nonuniform times and poses without mutating settings or input',()=>{
 const clip:Clip={loop:true,pingPong:true,interpolation:'smooth',keys:[frame(0,0),frame(.75,3),frame(4,8)]};
 const reversed=reverseClip(clip);
 expect(reversed).toEqual({...clip,keys:[frame(0,8),frame(3.25,3),frame(4,0)]});
 expect(reverseClip(reversed)).toEqual(clip);
 expect(sample(reversed,1).position[0]).toBeCloseTo(sample(clip,3).position[0]);
});
it('retains stepped interpolation in the new order',()=>{
 const clip:Clip={loop:false,interpolation:'step',keys:[frame(0,0),frame(1,3),frame(4,8)]};
 const reversed=reverseClip(clip);
 expect(sample(reversed,1).position[0]).toBe(8);
 expect(sample(reversed,3).position[0]).toBe(3);
});
it('rejects single-key and precision-collision clips without losing a key',()=>{
 expect(()=>reverseClip({loop:false,keys:[frame(0,0)]})).toThrow('Add another keyframe');
 expect(()=>reverseClip({loop:false,keys:[frame(0,0),frame(Number.EPSILON,1),frame(60,2)]})).toThrow('too close');
});
