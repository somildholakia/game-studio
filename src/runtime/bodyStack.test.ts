import {it,expect} from 'vitest';
import {entity,type Project} from '../core/project';
import {advanceBodies,compileBodies,defaultBody,initialBodies} from './bodies';
import type {Bounds} from './collision';

const floor:Bounds={center:[0,0,0],half:[8,0,8]};
const player:Bounds={center:[100,5,100],half:[.5,.75,.5]};

function stack(order:'bottom-first'|'top-first'){
 const lowerId=order==='bottom-first'?'a-bottom':'z-bottom';
 const upperId=order==='bottom-first'?'z-top':'a-top';
 const p:Project={version:1,name:'Two-box stack',entities:[
  {...entity('box'),id:lowerId,role:'dynamic',position:[0,.75,0],body:{...defaultBody,restitution:0,friction:4}},
  {...entity('box'),id:upperId,role:'dynamic',position:[0,2.25,0],body:{...defaultBody,restitution:0,friction:4}}
 ]};
 const specs=compileBodies(p);let state=initialBodies(specs);
 for(let i=0;i<1200;i++)state=advanceBodies(specs,state,[],[floor],[],20,-30,1/120,player,[0,0,0]);
 return {lower:state.get(lowerId)!,upper:state.get(upperId)!};
}

function column(order:'bottom-first'|'top-first'){
 const layers=[{id:'bottom',y:.75},{id:'middle',y:2.25},{id:'top',y:3.75}];
 const authored=order==='bottom-first'?layers:[...layers].reverse();
 const p:Project={version:1,name:'Three-box column',entities:authored.map(layer=>
  ({...entity('box'),id:layer.id,role:'dynamic',position:[0,layer.y,0],body:{...defaultBody,restitution:0,friction:4}}))};
 const specs=compileBodies(p);let state=initialBodies(specs);
 for(let i=0;i<1200;i++)state=advanceBodies(specs,state,[],[floor],[],20,-30,1/120,player,[0,0,0]);
 return layers.map(layer=>state.get(layer.id)!);
}

function angularStack(order:'bottom-first'|'top-first'){
 const ids=order==='bottom-first'?['lower','upper']:['upper','lower'];
 const p:Project={version:1,name:'Angular-enabled resting stack',entities:ids.map(id=>
  ({...entity('box'),id,role:'dynamic',position:[0,id==='lower'?.75:2.25,0],body:{...defaultBody,restitution:0,friction:4,angular:{velocity:[0,0,0],damping:0}}}))};
 const specs=compileBodies(p);let state=initialBodies(specs);
 for(let i=0;i<1200;i++)state=advanceBodies(specs,state,[],[floor],[],20,-30,1/120,player,[0,0,0]);
 return {lower:state.get('lower')!,upper:state.get('upper')!};
}

it('settles a two-body stack independently of authored body ordering',()=>{
 const results=[stack('bottom-first'),stack('top-first')];
 for(const {lower,upper} of results){
  expect(lower.position[1]).toBeCloseTo(.75,1);
  expect(upper.position[1]).toBeCloseTo(2.25,1);
  expect(Math.abs(lower.velocity[1])).toBeLessThan(.001);
  expect(Math.abs(upper.velocity[1])).toBeLessThan(.001);
 }
 for(const key of ['lower','upper'] as const){
  expect(Math.abs(results[0][key].position[1]-results[1][key].position[1])).toBeLessThan(.02);
  expect(Math.abs(results[0][key].velocity[1]-results[1][key].velocity[1])).toBeLessThan(.001);
 }
});

it('settles a three-body column bottom-up when authored from the top downward',()=>{
 const states=column('top-first');
 for(const [index,state] of states.entries()){
  expect(state.position[1]).toBeCloseTo(.75+index*1.5,3);
  expect(Math.abs(state.velocity[1])).toBeLessThan(.001);
 }
});

it('settles non-spinning angular-enabled bodies',()=>{
 for(const order of ['bottom-first','top-first'] as const){
  const {lower,upper}=angularStack(order);
  expect(lower.position[1]).toBeCloseTo(.75,1);
  expect(upper.position[1]).toBeCloseTo(2.25,1);
  expect(Math.abs(lower.velocity[1])).toBeLessThan(.001);
  expect(Math.abs(upper.velocity[1])).toBeLessThan(.001);
  expect(Math.hypot(...lower.angular!.angularVelocity)).toBeLessThan(1e-6);
  expect(Math.hypot(...upper.angular!.angularVelocity)).toBeLessThan(1e-6);
 }
});
