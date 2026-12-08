import {expect,test} from 'vitest';
import {copyTranslationPath,type Clip,type Keyframe} from './animation';

const pose={position:[8,2,-3],rotation:[.25,1,0],scale:[2,1,3]} satisfies Omit<Keyframe,'time'>;
const clip:Clip={loop:true,interpolation:'step',pingPong:true,keys:[
 {time:0,position:[-10,5,0],rotation:[0,0,1],scale:[4,4,4]},
 {time:2,position:[-8,2,1],rotation:[1,0,0],scale:[1,1,1]},
]};
test('rebases offsets and copies timing without sharing poses',()=>{
 const path=copyTranslationPath(clip,pose);
 expect(path).toEqual({...clip,keys:[{...pose,time:0},{...pose,time:2,position:[10,-1,-2]}]});
 path.keys[0].position[0]=1;path.keys[0].rotation[0]=2;path.keys[1].scale[0]=6;
 expect(pose).toEqual({position:[8,2,-3],rotation:[.25,1,0],scale:[2,1,3]});
 expect(clip.keys[0].position).toEqual([-10,5,0]);
});
test('rejects a stationary source and a destination outside legal animation bounds',()=>{
 expect(()=>copyTranslationPath({...clip,keys:[clip.keys[0]]},pose)).toThrow('no movement');
 expect(()=>copyTranslationPath(clip,{...pose,position:[100000,0,0]})).toThrow('Invalid animation keyframe');
});
