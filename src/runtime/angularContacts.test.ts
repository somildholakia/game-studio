import {describe,it,expect} from 'vitest';
import {eulerQuaternion,hingeAngle,multiplyQuaternion,integrateAngular,inverseInertia,rotate,rotatedHalf,solveAngularContact,type InertialBody} from './angularContacts';
describe('angular contact primitives',()=>{
 it('integrates normalized quaternion orientation in world coordinates',()=>{
  let state={orientation:eulerQuaternion([0,0,0]),angularVelocity:[0,0,Math.PI] as [number,number,number]};
  for(let i=0;i<120;i++)state=integrateAngular(state,1/120,0);
  expect(Math.hypot(...state.orientation)).toBeCloseTo(1,12);expect(rotate(state.orientation,[1,0,0])[0]).toBeCloseTo(-1,10);
  expect(rotatedHalf(eulerQuaternion([0,0,Math.PI/2]),[2,1,.5])).toEqual(expect.arrayContaining([expect.closeTo(1),expect.closeTo(2),expect.closeTo(.5)]));
 });
 it('transfers tangential momentum into rolling spin and respects friction cap',()=>{
  const a:InertialBody={mass:1,position:[0,1,0],velocity:[4,-2,0],angular:{orientation:[0,0,0,1],angularVelocity:[0,0,0]},inverseInertia:inverseInertia(1,[1,1,1],true)};
  const result=solveAngularContact(a,null,[0,-1,0],[0,0,0],[0,1,0],0,1);
  expect(result.normalImpulse).toBeCloseTo(2);expect(result.tangentImpulse).toBeLessThanOrEqual(2);expect(a.velocity[1]).toBeCloseTo(0);expect(a.angular!.angularVelocity[2]).toBeLessThan(0);expect(a.velocity[0]+a.angular!.angularVelocity[2]).toBeCloseTo(0);
 });
 it('creates opposite linear impulses at an off-center dynamic contact',()=>{
  const a:InertialBody={mass:1,position:[0,0,0],velocity:[3,0,0],angular:{orientation:[0,0,0,1],angularVelocity:[0,0,0]},inverseInertia:inverseInertia(1,[1,1,1])};
  const b:InertialBody={mass:2,position:[2,1,0],velocity:[0,0,0],angular:{orientation:[0,0,0,1],angularVelocity:[0,0,0]},inverseInertia:inverseInertia(2,[1,1,1])};
  solveAngularContact(a,b,[1,.5,0],[-1,-.5,0],[-1,0,0],.2,.4);expect(a.velocity[0]+2*b.velocity[0]).toBeCloseTo(3);expect(Math.abs(a.angular!.angularVelocity[2])).toBeGreaterThan(0);expect(Math.abs(b.angular!.angularVelocity[2])).toBeGreaterThan(0);
 });
 it('does not pull separating contacts together',()=>{
  const a:InertialBody={mass:1,position:[0,0,0],velocity:[0,1,0]};expect(solveAngularContact(a,null,[0,-1,0],[0,0,0],[0,1,0],.9,1)).toEqual({normalImpulse:0,tangentImpulse:0});
 });
});

describe('torque-free anisotropic rotation',()=>{
 const inverse:[number,number,number]=[.3,.7,1.1];
 const initial={orientation:eulerQuaternion([0,0,0]),angularVelocity:[.9,1.7,.4] as [number,number,number]};
 function momentum(s:typeof initial){
  const q=s.orientation,local=rotate([-q[0],-q[1],-q[2],q[3]],s.angularVelocity);
  return rotate(q,local.map((v,i)=>v/inverse[i]) as [number,number,number]);
 }
 const energy=(s:typeof initial)=>s.angularVelocity.reduce((a,v,i)=>a+v*momentum(s)[i],0)/2;
 it('conserves world angular momentum while angular velocity precesses',()=>{
  let s=initial;for(let i=0;i<2400;i++)s=integrateAngular(s,1/240,0,inverse);
  const l0=momentum(initial),l1=momentum(s);
  expect(Math.hypot(...l0.map((v,i)=>v-l1[i]))).toBeLessThan(1e-9);
  expect(Math.abs(energy(s)-energy(initial))/energy(initial)).toBeLessThan(.01);
  expect(Math.hypot(...s.orientation)).toBeCloseTo(1,10);
  expect(Math.hypot(...s.angularVelocity.map((v,i)=>v-initial.angularVelocity[i]))).toBeGreaterThan(.1);
 });
 it('decays world momentum exponentially under damping',()=>{
  let s=initial;for(let i=0;i<240;i++)s=integrateAngular(s,1/240,.5,inverse);
  expect(Math.hypot(...momentum(initial).map((v,i)=>v*Math.exp(-.5)-momentum(s)[i]))).toBeLessThan(1e-9);
 });
 it('preserves uniform-sphere spin in the absence of torque',()=>{
  let s=initial;for(let i=0;i<240;i++)s=integrateAngular(s,1/240,0,[.5,.5,.5]);
  expect(Math.hypot(...s.angularVelocity.map((v,i)=>v-initial.angularVelocity[i]))).toBeLessThan(1e-9);
 });
});

it('measures signed twist relative to the authored orientation without quaternion sign jumps',()=>{
 const start=eulerQuaternion([.4,-.7,.2]),local:[number,number,number]=[0,1,0],axis=rotate(start,local);
 const pose=multiplyQuaternion(start,eulerQuaternion([0,-1.25,0]));
 expect(hingeAngle(start,pose,axis)).toBeCloseTo(-1.25,12);
 expect(hingeAngle(start,[-pose[0],-pose[1],-pose[2],-pose[3]],axis)).toBeCloseTo(-1.25,12);
 expect(hingeAngle([0,0,0,1],[1,0,0,0],[0,1,0])).toBeNull();
});
