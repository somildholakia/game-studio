import {it,expect} from 'vitest';
import {indexBounds,type Bounds} from './collision';
import {spherePenetration,sweepSphereAxis,sphereContactNormal,sweepSphereBounds} from './sphereContacts';
it('does not confuse overlapping diagonal AABBs with sphere contact',()=>{
 expect(spherePenetration([0,0,0],[1.2,1.2,0],1.5)).toBeNull();
 expect(sweepSphereAxis([0,1.2,1.2],[2,0,0],1.5,0,4)).toEqual({position:4,hit:false});
});
it('computes the actual swept contact and radial normal',()=>{
 const result=sweepSphereAxis([-2,.9,0],[0,0,0],1.5,0,3);expect(result.hit).toBe(true);expect(result.position).toBeCloseTo(-1.2);
 expect(sphereContactNormal([result.position,.9,0],[0,0,0])).toEqual([expect.closeTo(-.8),expect.closeTo(.6),0]);
 const reverse=sweepSphereAxis([2,.9,0],[0,0,0],1.5,0,-3);expect(reverse.position).toBeCloseTo(1.2);
});
it('returns finite overlap depth and deterministic direction for coincident centers',()=>{
 expect(spherePenetration([0,0,0],[0,0,0],1.5)).toEqual({normal:[-1,0,0],depth:1.5});
 expect(spherePenetration([0,0,0],[1,0,0],1.5)?.depth).toBeCloseTo(.5);
});

it('uses rounded static corners rather than the full expanded AABB',()=>{
 const box:Bounds={center:[0,5,0],half:[.5,.5,.5]};
 expect(sweepSphereBounds([-2,6.1,1.1],.75,0,4,[box])).toEqual({position:2,hit:false});
 const contact=sweepSphereBounds([-2,5.95,0],.75,0,2,[box]);
 expect(contact.hit).toBe(true);expect(contact.position).toBeCloseTo(-1.1);
 expect(contact.normal).toEqual([expect.closeTo(-.8),expect.closeTo(.6),0]);
 expect(sweepSphereBounds([-2,5.95,0],.75,0,2,indexBounds([box]))).toEqual(contact);
 expect(sweepSphereBounds([2,5.95,0],.75,0,-2,[box]).position).toBeCloseTo(1.1);
});

it('matches brute-force rounded sphere sweeps through the indexed static broad phase',()=>{
 let seed=0x51f15e;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/0x100000000;};
 const boxes:Bounds[]=Array.from({length:900},(_,i)=>({
  center:[(random()-.5)*240,(random()-.5)*80,(random()-.5)*240],
  half:[.15+random()*4,.15+random()*4,.15+random()*4],
 }));
 boxes.push({center:[0,0,0],half:[2000,.25,2000]});
 const indexed=indexBounds(boxes);
 for(let i=0;i<180;i++){
  const p:[number,number,number]=[(random()-.5)*240,(random()-.5)*80,(random()-.5)*240];
  const radius=.1+random()*1.4,axis=(i%3) as 0|1|2,delta=(random()-.5)*48;
  expect(sweepSphereBounds(p,radius,axis,delta,indexed)).toEqual(sweepSphereBounds(p,radius,axis,delta,boxes));
 }
});
