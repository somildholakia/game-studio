import {describe,it,expect} from 'vitest';
import {entity,type Project} from '../core/project';
import {indexBounds,type Bounds} from './collision';
import {compileBodies,initialBodies,advanceBodies,defaultBody,readBody} from './bodies';
const fixture=()=>({version:1,name:'Physics',entities:[{...entity('box'),role:'dynamic',position:[0,4,0],body:{...defaultBody,restitution:0}}]} as Project);
const floor={center:[0,0,0] as [number,number,number],half:[10,0,10] as [number,number,number]};
const player={center:[9,1,9] as [number,number,number],half:[.5,.75,.5] as [number,number,number]};
describe('translational dynamics',()=>{it('falls and settles on a floor without mutating the initial state',()=>{const specs=compileBodies(fixture()),initial=initialBodies(specs);let s=initial;for(let i=0;i<240;i++)s=advanceBodies(specs,s,[],[floor],[],20,-30,1/120,player,[0,0,0]);expect(s.get(specs[0].id)?.position[1]).toBeCloseTo(.75);expect(initial.get(specs[0].id)?.position[1]).toBe(4);});it('blocks against static walls and rejects invalid body settings',()=>{const p=fixture();p.entities[0].position=[0,.75,0];p.entities[0].body={...defaultBody,restitution:0,friction:0,velocity:[10,0,0]};const specs=compileBodies(p);let s=initialBodies(specs);for(let i=0;i<120;i++)s=advanceBodies(specs,s,[{center:[3,1,0],half:[.75,1,.75]}],[floor],[],20,-30,1/120,player,[0,0,0]);expect(s.get(specs[0].id)?.position[0]).toBeCloseTo(1.5);expect(()=>readBody({...defaultBody,mass:0})).toThrow();});});

import {advance,begin,compileWorld,step} from './simulation';
import {parseProject} from '../core/project';
import {physicsTemplate} from '../core/templates';
it('moves a crate under player pushing while preserving authored data',()=>{const p:Project={version:1,name:'Push',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('box'),id:'crate',role:'dynamic',position:[2,.75,0],body:{...defaultBody,mass:.5,friction:1,restitution:0}}]};const before=JSON.stringify(p);let s=begin(p);for(let i=0;i<60;i++)s=step(p,s,{x:1,z:0},.05);expect(s.bodies.get('crate')!.position[0]).toBeGreaterThan(3);expect(JSON.stringify(p)).toBe(before);});
it('round trips the physics playground and rejects excess or invalid bodies',()=>{const p=physicsTemplate();const parsed=parseProject(JSON.stringify(p));expect(parsed.entities.find(e=>e.role==='dynamic')?.body?.mass).toBe(.6);expect(parsed.entities.find(e=>e.role==='hazard')?.patrol?.period).toBe(5);const bad:Project={...p,entities:Array.from({length:65},()=>({...entity('box'),role:'dynamic' as const}))};expect(()=>parseProject(JSON.stringify(bad))).toThrow();});

it('uses indexed static bounds for dynamic body sweeps without changing results',()=>{const p=fixture();p.entities[0].position=[0,.75,0];p.entities[0].body={...defaultBody,restitution:0,friction:0,velocity:[10,0,0]};const specs=compileBodies(p);let a=initialBodies(specs),b=initialBodies(specs);const solids:Bounds[]=[{center:[3,1,0],half:[.75,1,.75]},...Array.from({length:200},(_,i)=>({center:[i*10+100,1,0] as [number,number,number],half:[1,1,1] as [number,number,number]}))];const index=indexBounds(solids);for(let i=0;i<120;i++){a=advanceBodies(specs,a,solids,[floor],[],20,-30,1/120,player,[0,0,0]);b=advanceBodies(specs,b,index,[floor],[],20,-30,1/120,player,[0,0,0]);}expect(b).toEqual(a);});

import type {BodySpec} from './bodies';
const movingBody=(id:string,x:number,v:number,mass:number,restitution:number):BodySpec=>({id,bounds:{center:[x,5,0],half:[.75,.75,.75]},settings:{...defaultBody,velocity:[v,0,0],mass,restitution,friction:0}});
const noContactPlayer:Bounds={center:[100,5,0],half:[.5,.5,.5]};
const contactStep=(specs:BodySpec[],dt:number)=>advanceBodies(specs,initialBodies(specs),[],[],[],0,-30,dt,noContactPlayer,[0,0,0]);
it('exchanges normal momentum for equal-mass approaching bodies without adding kinetic energy',()=>{const specs=[movingBody('a',-1.2,5,1,.8),movingBody('b',1.2,-5,1,.8)];const result=contactStep(specs,.1);expect(result.get('a')!.velocity[0]).toBeCloseTo(-4);expect(result.get('b')!.velocity[0]).toBeCloseTo(4);expect(result.get('b')!.position[0]-result.get('a')!.position[0]).toBeCloseTo(1.5);expect(result.get('a')!.velocity[0]**2+result.get('b')!.velocity[0]**2).toBeLessThan(50);});
it('transfers less speed to a heavier body and conserves linear momentum',()=>{const result=contactStep([movingBody('a',0,4,1,0),movingBody('b',1.5,0,3,0)],1/120);const a=result.get('a')!,b=result.get('b')!;expect(a.velocity[0]).toBeCloseTo(1);expect(b.velocity[0]).toBeCloseTo(1);expect(a.velocity[0]+3*b.velocity[0]).toBeCloseTo(4);expect(b.position[0]-a.position[0]).toBeGreaterThanOrEqual(1.5);});

it('separates initially overlapping bodies with mass-weighted correction and preserves prior state',()=>{
 const specs=[movingBody('a',0,0,1,0),movingBody('b',1,0,3,0)],before=initialBodies(specs);
 const result=advanceBodies(specs,before,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);
 const a=result.get('a')!,b=result.get('b')!;
 expect(b.position[0]-a.position[0]).toBeCloseTo(1.5);expect(a.position[0]).toBeCloseTo(-.375);expect(b.position[0]).toBeCloseTo(1.125);expect(before.get('a')!.position[0]).toBe(0);
});
it('dissipates tangential contact velocity without increasing pair momentum or energy',()=>{
 const a=movingBody('a',0,4,1,0),b=movingBody('b',1.5,0,1,0);a.settings={...a.settings,friction:20,velocity:[4,0,2]};b.settings={...b.settings,friction:20};
 const result=contactStep([a,b],1/120),va=result.get('a')!.velocity,vb=result.get('b')!.velocity;
 expect(va[0]).toBeCloseTo(2);expect(vb[0]).toBeCloseTo(2);expect(va[2]).toBeCloseTo(1);expect(vb[2]).toBeCloseTo(1);expect(va[2]+vb[2]).toBeCloseTo(2);
 expect(va.reduce((n,v)=>n+v*v,0)+vb.reduce((n,v)=>n+v*v,0)).toBeLessThan(20);
});

it('persists angular settings and integrates a free spinning box without mutating authored state',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,Math.PI],damping:0}};
 p.entities[0].scale=[2,1,1];const parsed=parseProject(JSON.stringify(p));const specs=compileBodies(parsed),initial=initialBodies(specs);let state=initial;
 for(let i=0;i<60;i++)state=advanceBodies(specs,state,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);
 const body=state.get(specs[0].id)!;expect(body.angular).toBeDefined();expect(Math.hypot(...body.angular!.orientation)).toBeCloseTo(1);expect(body.angular!.orientation[2]).toBeCloseTo(Math.SQRT1_2);expect(initial.get(specs[0].id)!.angular!.orientation).toEqual([0,0,0,1]);
 expect(()=>readBody({...defaultBody,angular:{velocity:[0,0,21],damping:0}})).toThrow();
});
it('transfers floor friction into spin for opt-in rolling spheres',()=>{
 const p=fixture();p.entities[0].kind='sphere';p.entities[0].position=[0,.75,0];p.entities[0].body={...defaultBody,velocity:[3,0,0],friction:20,restitution:0,angular:{velocity:[0,0,0],damping:0}};
 const specs=compileBodies(p);let state=initialBodies(specs);for(let i=0;i<120;i++)state=advanceBodies(specs,state,[],[floor],[],20,-30,1/120,noContactPlayer,[0,0,0]);
 const b=state.get(specs[0].id)!;expect(b.position[1]).toBeCloseTo(.75);expect(b.angular!.angularVelocity[2]).toBeLessThan(-1);expect(b.velocity[0]).toBeLessThan(3);expect(b.velocity[0]+.75*b.angular!.angularVelocity[2]).toBeCloseTo(0,3);
});

const sphereFixture=(positions:[number,number,number][],velocities:[number,number,number][])=>({version:1,name:'Spheres',entities:positions.map((position,i)=>({...entity('sphere'),id:'sphere'+i,role:'dynamic' as const,position,body:{...defaultBody,velocity:velocities[i],restitution:0,friction:0,angular:{velocity:[0,0,0] as [number,number,number],damping:0}}}))} as Project);
it('preserves diagonally separated opt-in spheres despite overlapping AABBs',()=>{
 const specs=compileBodies(sphereFixture([[0,5,0],[1.2,6.2,0]],[[0,0,0],[0,0,0]]));
 const state=contactStep(specs,1/120);expect(state.get('sphere0')!.position).toEqual([0,5,0]);expect(state.get('sphere1')!.position).toEqual([1.2,6.2,0]);
});
it('applies radial normal impulses at glancing spherical contact',()=>{
 const specs=compileBodies(sphereFixture([[-2,5.9,0],[0,5,0]],[[10,0,0],[0,0,0]]));
 const state=contactStep(specs,.1),a=state.get('sphere0')!,b=state.get('sphere1')!;
 expect(a.velocity[1]).toBeGreaterThan(0);expect(b.velocity[1]).toBeLessThan(0);
 expect(a.velocity[0]+b.velocity[0]).toBeCloseTo(10);expect(a.velocity[1]+b.velocity[1]).toBeCloseTo(0);
 expect(Math.hypot(...a.angular!.angularVelocity)).toBeLessThan(1e-8);expect(Math.hypot(...b.angular!.angularVelocity)).toBeLessThan(1e-8);
});

it('allows a sphere to pass outside a static box corner without a false contact',()=>{
 const specs=compileBodies(sphereFixture([[-2,6.1,1.1]],[[10,0,0]]));
 const wall:Bounds={center:[0,5,0],half:[.5,.5,.5]};
 const state=advanceBodies(specs,initialBodies(specs),[wall],[],[],0,-30,.2,noContactPlayer,[0,0,0]);
 expect(state.get('sphere0')!.position[0]).toBeCloseTo(0);expect(state.get('sphere0')!.velocity[0]).toBeCloseTo(10);
});
it('deflects a frictionless sphere from a static rounded corner without artificial spin',()=>{
 const specs=compileBodies(sphereFixture([[-2,5.95,0]],[[10,0,0]]));
 const wall:Bounds={center:[0,5,0],half:[.5,.5,.5]};
 const state=advanceBodies(specs,initialBodies(specs),[wall],[],[],0,-30,.1,noContactPlayer,[0,0,0]),body=state.get('sphere0')!;
 expect(body.velocity[0]).toBeCloseTo(3.6);expect(body.velocity[1]).toBeCloseTo(4.8);
 expect(Math.hypot(...body.angular!.angularVelocity)).toBeLessThan(1e-8);
});

it('refreshes the cached peer bound after same-step angular integration',()=>{
 const p:Project={version:1,name:'Rotating peer',entities:[
  {...entity('box'),id:'rotating',role:'dynamic',position:[0,5,0],scale:[1,2,1],body:{...defaultBody,restitution:0,friction:0,angular:{velocity:[0,0,Math.PI*5],damping:0}}},
  {...entity('box'),id:'incoming',role:'dynamic',position:[2.6,5,0],body:{...defaultBody,velocity:[-10,0,0],restitution:0,friction:0}}
 ]};
 const result=contactStep(compileBodies(p),.1);
 expect(result.get('rotating')!.angular!.orientation[2]).toBeCloseTo(Math.SQRT1_2);
 expect(result.get('incoming')!.position[0]).toBeCloseTo(2.25);
});
it('keeps all 64 independently spinning bodies deterministic and finite without altering initial state',()=>{
 const p:Project={version:1,name:'Bounded angular scene',entities:Array.from({length:64},(_,i)=>({...entity('box'),id:'body'+i,role:'dynamic' as const,position:[(i%8)*8,5,Math.floor(i/8)*8] as [number,number,number],scale:[1,2,1] as [number,number,number],body:{...defaultBody,angular:{velocity:[.1,1,.5] as [number,number,number],damping:0}}}))};
 const specs=compileBodies(p),initial=initialBodies(specs);let a=initial,b=initial;
 for(let i=0;i<12;i++){a=advanceBodies(specs,a,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);b=advanceBodies(specs,b,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);}
 expect(a).toEqual(b);
 for(const [id,state] of a){expect(state.position).toEqual(initial.get(id)!.position);expect(Math.hypot(...state.angular!.orientation)).toBeCloseTo(1);expect(initial.get(id)!.angular!.orientation).toEqual([0,0,0,1]);}
});

it('persists and validates opt-in world pin settings, holding a central attachment against gravity',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0]}};
 const parsed=parseProject(JSON.stringify(p));expect(parsed.entities[0].body?.angular?.pin).toEqual([0,0,0]);
 const specs=compileBodies(parsed),initial=initialBodies(specs);let s=initial;
 for(let i=0;i<240;i++)s=advanceBodies(specs,s,[],[],[],20,-30,1/120,noContactPlayer,[0,0,0]);
 expect(s.get(specs[0].id)!.position).toEqual([0,4,0]);expect(s.get(specs[0].id)!.velocity).toEqual([0,0,0]);
 expect(()=>readBody({...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[21,0,0]}})).toThrow('Invalid local pin offset');
});
import {rotate,hingeAngle} from './angularContacts';
it('allows off-center pinned bodies to swing while limiting world attachment drift',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:.1,pin:[.75,0,0]}};
 const specs=compileBodies(p),initial=initialBodies(specs);let s=initial,maxError=0;
 for(let i=0;i<240;i++){
  s=advanceBodies(specs,s,[],[],[],20,-30,1/120,noContactPlayer,[0,0,0]);
  const b=s.get(specs[0].id)!,r=rotate(b.angular!.orientation,[.75,0,0]);
  maxError=Math.max(maxError,Math.hypot(b.position[0]+r[0]-.75,b.position[1]+r[1]-4,b.position[2]+r[2]));
 }
 expect(maxError).toBeLessThan(.1);expect(Math.abs(s.get(specs[0].id)!.position[0])).toBeGreaterThan(.01);expect(initial.get(specs[0].id)!.position).toEqual([0,4,0]);
});

it('persists hinge axis and suppresses transverse spin while preserving rotation around the hinge',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[2,3,4],damping:0,pin:[0,0,0],hingeAxis:2}};
 const parsed=parseProject(JSON.stringify(p));expect(parsed.entities[0].body?.angular?.hingeAxis).toBe(2);
 const specs=compileBodies(parsed);let s=initialBodies(specs);for(let i=0;i<120;i++)s=advanceBodies(specs,s,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);
 const state=s.get(specs[0].id)!;expect(state.position).toEqual([0,4,0]);expect(state.angular!.angularVelocity[0]).toBeCloseTo(0);expect(state.angular!.angularVelocity[1]).toBeCloseTo(0);expect(state.angular!.angularVelocity[2]).toBeCloseTo(4);expect(rotate(state.angular!.orientation,[0,0,1])).toEqual([0,0,1]);
 expect(()=>readBody({...defaultBody,angular:{velocity:[0,0,0],damping:0,hingeAxis:2}})).toThrow('Invalid hinge axis');expect(()=>readBody({...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:3}})).toThrow('Invalid hinge axis');
});
it('allows off-center world hinges to swing around one fixed authored axis',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:.1,pin:[.75,0,0],hingeAxis:2}};
 const specs=compileBodies(p);let s=initialBodies(specs),maxError=0;
 for(let i=0;i<240;i++){s=advanceBodies(specs,s,[],[],[],20,-30,1/120,noContactPlayer,[0,0,0]);const b=s.get(specs[0].id)!,r=rotate(b.angular!.orientation,[.75,0,0]);maxError=Math.max(maxError,Math.hypot(b.position[0]+r[0]-.75,b.position[1]+r[1]-4,b.position[2]+r[2]));expect(b.angular!.angularVelocity[0]).toBeCloseTo(0);expect(b.angular!.angularVelocity[1]).toBeCloseTo(0);}
 expect(maxError).toBeLessThan(.1);expect(Math.abs(s.get(specs[0].id)!.position[0])).toBeGreaterThan(.01);
});

it('drives a centered hinge toward a persisted target speed under a per-step torque cap',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2,motor:{speed:2,maxTorque:1}}};
 const parsed=parseProject(JSON.stringify(p));expect(parsed.entities[0].body?.angular?.motor).toEqual({speed:2,maxTorque:1});
 const specs=compileBodies(parsed);let s=initialBodies(specs);s=advanceBodies(specs,s,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);
 expect(s.get(specs[0].id)!.angular!.angularVelocity[2]).toBeCloseTo(1/(120*.375),8);
 for(let i=0;i<240;i++)s=advanceBodies(specs,s,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);
 const body=s.get(specs[0].id)!;expect(body.position).toEqual([0,4,0]);expect(body.angular!.angularVelocity[2]).toBeCloseTo(2,8);expect(body.angular!.angularVelocity[0]).toBeCloseTo(0);expect(body.angular!.angularVelocity[1]).toBeCloseTo(0);
});
it('validates motor ranges and requires an actual hinge',()=>{
 const angular={velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2};
 for(const motor of [{speed:21,maxTorque:1},{speed:0,maxTorque:0},{speed:0,maxTorque:1001},{speed:Infinity,maxTorque:1},null])expect(()=>readBody({...defaultBody,angular:{...angular,motor}})).toThrow('Invalid hinge motor');
 expect(()=>readBody({...defaultBody,angular:{...angular,hingeAxis:undefined,motor:{speed:0,maxTorque:1}}})).toThrow('Invalid hinge motor');
});

it('stops a rotated motorized hinge at both authored travel endpoints and lets it reverse',()=>{
 for(const axis of [0,1,2] as const){
  const p=fixture();const e=p.entities[0];e.rotation=[.25,-.57,.31];
  e.body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:axis,motor:{speed:8,maxTorque:100},limits:{minDegrees:-25,maxDegrees:65}}};
  const project=parseProject(JSON.stringify(p));expect(project.entities[0].body?.angular?.limits).toEqual({minDegrees:-25,maxDegrees:65});
  const specs=compileBodies(project),spec=specs[0],shape=spec.angularShape!;let state=initialBodies(specs);
  const step=()=>{state=advanceBodies(specs,state,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);return hingeAngle(shape.initial.orientation,state.get(spec.id)!.angular!.orientation,shape.hingeWorld!)!*180/Math.PI;};
  let angle=0;for(let i=0;i<90;i++){angle=step();expect(angle).toBeLessThanOrEqual(65.001);}
  expect(angle).toBeCloseTo(65,3);
  spec.settings.angular!.motor={speed:-8,maxTorque:100};
  for(let i=0;i<90;i++){angle=step();expect(angle).toBeGreaterThanOrEqual(-25.001);}
  expect(angle).toBeCloseTo(-25,3);
 }
});
it('accepts one-way or locked hinges but rejects ambiguous limits or limits without a hinge',()=>{
 const angular={velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:1};
 for(const limits of [{minDegrees:0,maxDegrees:90},{minDegrees:0,maxDegrees:0},{minDegrees:-170,maxDegrees:170}])expect(readBody({...defaultBody,angular:{...angular,limits}}).angular?.limits).toEqual(limits);
 for(const limits of [null,{},[],{minDegrees:-171,maxDegrees:0},{minDegrees:-10,maxDegrees:171},{minDegrees:10,maxDegrees:40},{minDegrees:-20,maxDegrees:-5},{minDegrees:NaN,maxDegrees:0},{minDegrees:0,maxDegrees:'20'}])expect(()=>readBody({...defaultBody,angular:{...angular,limits}})).toThrow('Invalid hinge travel limits');
 expect(()=>readBody({...defaultBody,angular:{...angular,hingeAxis:undefined,limits:{minDegrees:0,maxDegrees:90}}})).toThrow('Invalid hinge travel limits');
});

it('keeps an off-center unpowered door within a one-way stop under gravity',()=>{
 const p=fixture();p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:.05,pin:[.6,0,0],hingeAxis:2,limits:{minDegrees:0,maxDegrees:55}}};
 const specs=compileBodies(p),spec=specs[0],shape=spec.angularShape!;let state=initialBodies(specs),angle=0,peak=0;
 for(let i=0;i<360;i++){
  state=advanceBodies(specs,state,[],[],[],18,-30,1/120,noContactPlayer,[0,0,0]);const body=state.get(spec.id)!;
  angle=hingeAngle(shape.initial.orientation,body.angular!.orientation,shape.hingeWorld!)!*180/Math.PI;
  expect(angle).toBeGreaterThanOrEqual(-.01);expect(angle).toBeLessThanOrEqual(55.01);
  const r=rotate(body.angular!.orientation,[.6,0,0]);peak=Math.max(peak,Math.hypot(...body.position.map((n,j)=>n+r[j]-shape.pinAnchor![j])));
 }
 expect(angle).toBeCloseTo(55,1);expect(peak).toBeLessThan(.05);
});

it('settles a rotated hinge at the authored relative angle under speed and torque bounds',()=>{
 const p=fixture();const e=p.entities[0];e.rotation=[.25,-.57,.31];
 const motor={targetDegrees:-70,maxSpeed:1,maxTorque:1};
 e.body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2,motor}};
 const parsed=parseProject(JSON.stringify(p));expect(parsed.entities[0].body?.angular?.motor).toEqual(motor);
 const specs=compileBodies(parsed),spec=specs[0],shape=spec.angularShape!,axis=shape.hingeWorld!;
 let state=initialBodies(specs);
 const dot=(v:number[])=>v.reduce((n,x,i)=>n+x*axis[i],0);
 const step=()=>{state=advanceBodies(specs,state,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);return state.get(spec.id)!.angular!;};
 const first=step();
 expect(dot(first.angularVelocity)).toBeCloseTo(-1/(120*.375),8);
 let pose=first;
 for(let i=0;i<480;i++){pose=step();expect(Math.abs(dot(pose.angularVelocity))).toBeLessThanOrEqual(1+1e-8);}
 expect(hingeAngle(shape.initial.orientation,pose.orientation,axis)!*180/Math.PI).toBeCloseTo(-70,2);
 expect(dot(pose.angularVelocity)).toBeCloseTo(0,3);
 expect(p.entities[0].rotation).toEqual([.25,-.57,.31]);
});

it('keeps the authored angle while respecting the one-way stops and can return to zero',()=>{
 const p=fixture();
 const motor={targetDegrees:90,maxSpeed:2,maxTorque:100};
 p.entities[0].body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2,motor,limits:{minDegrees:0,maxDegrees:50}}};
 const specs=compileBodies(p),spec=specs[0],shape=spec.angularShape!;
 let state=initialBodies(specs);
 const step=()=>{state=advanceBodies(specs,state,[],[],[],0,-30,1/120,noContactPlayer,[0,0,0]);return hingeAngle(shape.initial.orientation,state.get(spec.id)!.angular!.orientation,shape.hingeWorld!)!*180/Math.PI;};
 let angle=0;
 for(let i=0;i<360;i++){angle=step();expect(angle).toBeLessThanOrEqual(50.001);}
 expect(angle).toBeCloseTo(50,2);
 expect(spec.settings.angular!.motor).toEqual(motor);
 spec.settings.angular!.motor={...motor,targetDegrees:0};
 for(let i=0;i<360;i++){angle=step();expect(angle).toBeGreaterThanOrEqual(-.001);}
 expect(angle).toBeCloseTo(0,2);
});

it('rejects invalid angle drives, hybrid settings and angle drives on free pins',()=>{
 const angular={velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2};
 const motor={targetDegrees:170,maxSpeed:.1,maxTorque:1000};
 expect(readBody({...defaultBody,angular:{...angular,motor}}).angular?.motor).toEqual(motor);
 for(const patch of [{targetDegrees:171},{targetDegrees:-171},{targetDegrees:NaN},{targetDegrees:'90'},{targetDegrees:undefined},{maxSpeed:0},{maxSpeed:21},{maxSpeed:undefined},{maxTorque:0},{speed:1}]){
  expect(()=>readBody({...defaultBody,angular:{...angular,motor:{...motor,...patch}}})).toThrow('Invalid hinge motor');
 }
 expect(()=>readBody({...defaultBody,angular:{...angular,hingeAxis:undefined,motor}})).toThrow('Invalid hinge motor');
});


it('selects a bounded alternate hinge target from simulated counter events and returns when cleared',()=>{
 const p=fixture(),lever=p.entities[0];
 const counterTarget={condition:{key:'keys',comparison:'gte' as const,value:1},targetDegrees:90};
 const motor={targetDegrees:0,maxSpeed:2,maxTorque:100,counterTarget};
 lever.body={...defaultBody,angular:{velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2,motor,limits:{minDegrees:0,maxDegrees:50}}};
 p.entities.push({...entity('box'),role:'player',position:[8,.75,0]});
 p.logic={autoWin:false,rules:[
  {id:'open',event:'second',minScore:0,timing:{start:1,repeat:0},action:{kind:'counter',key:'keys',mode:'set',amount:1}},
  {id:'close',event:'second',minScore:0,timing:{start:4,repeat:0},action:{kind:'counter',key:'keys',mode:'set',amount:0}},
 ]};
 const saved=parseProject(JSON.stringify(p)),authored=JSON.stringify(saved);
 expect(saved.entities[0].body?.angular?.motor).toEqual(motor);
 const world=compileWorld(saved),shape=world.bodies[0].angularShape!;
 let state=begin(saved);
 const angle=()=>hingeAngle(shape.initial.orientation,state.bodies.get(lever.id)!.angular!.orientation,shape.hingeWorld!)!*180/Math.PI;
 const play=(frames:number)=>{for(let i=0;i<frames;i++){state=advance(world,state,{x:0,z:0},1/120);expect(angle()).toBeLessThanOrEqual(50.001);}};
 play(100);expect(angle()).toBeCloseTo(0,4);
 play(360);expect(state.logic.counters?.keys).toBe(1);expect(angle()).toBeCloseTo(50,2);
 play(360);expect(state.logic.counters?.keys).toBe(0);expect(angle()).toBeCloseTo(0,2);
 state=begin(saved);expect(state.logic.counters).toBeUndefined();expect(angle()).toBeCloseTo(0,4);
 expect(JSON.stringify(saved)).toBe(authored);
});

it('rejects invalid conditional targets and prevents them on speed motors',()=>{
 const base={velocity:[0,0,0],damping:0,pin:[0,0,0],hingeAxis:2};
 const condition={key:'keys',comparison:'gte',value:1};
 const good={targetDegrees:0,maxSpeed:2,maxTorque:50,counterTarget:{condition,targetDegrees:90}};
 const read=(motor:unknown)=>readBody({...defaultBody,angular:{...base,motor}});
 for(const counterTarget of [null,[],{}, {condition,targetDegrees:171}, {condition,targetDegrees:Infinity},{targetDegrees:90},{condition:{...condition,key:'constructor'},targetDegrees:90},{condition:{...condition,comparison:'gt'},targetDegrees:90}]){
  expect(()=>read({...good,counterTarget})).toThrow(/Invalid (hinge motor|counter condition)/);
 }
 expect(()=>read({speed:1,maxTorque:50,counterTarget:good.counterTarget})).toThrow('Invalid hinge motor');
 const parsed=read(good);expect(parsed.angular?.motor).toEqual(good);
 expect(parsed.angular?.motor).not.toBe(good);
});

it('scales gravity per body without cancelling motion, blocking, or player gravity',()=>{
 const normal={...entity('box'),id:'normal',role:'dynamic' as const,position:[-4,4,0] as [number,number,number]};
 const floating={...entity('box'),id:'floating',role:'dynamic' as const,position:[0,4,0] as [number,number,number],body:{...defaultBody,gravityScale:0,restitution:0,velocity:[4,0,0] as [number,number,number]}};
 const wall={...entity('box'),id:'wall',role:'solid' as const,position:[2.5,4,0] as [number,number,number]};
 const p:Project={version:1,name:'Independent body gravity',entities:[normal,floating,wall,{...entity('box'),role:'player',position:[0,8,-6]}]};
 const parsed=parseProject(JSON.stringify(p));
 const world=compileWorld(parsed);let s=begin(parsed);
 for(let i=0;i<60;i++)s=advance(world,s,{x:0,z:0},1/120);
 expect(s.bodies.get('normal')!.position[1]).toBeLessThan(2);
 expect(s.bodies.get('floating')!.position).toEqual([1,4,0]);
 expect(s.bodies.get('floating')!.velocity[0]).toBe(0);
 expect(s.position[1]).toBeLessThan(6);
 expect(readBody({...defaultBody,gravityScale:1})).toEqual(defaultBody);
 expect(readBody({...defaultBody,gravityScale:.5}).gravityScale).toBe(.5);
 for(const gravityScale of [-.01,2.01,NaN,null,'0'])expect(()=>readBody({...defaultBody,gravityScale})).toThrow('Invalid body gravity scale');
});
