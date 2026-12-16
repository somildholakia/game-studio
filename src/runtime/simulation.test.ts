import {describe,it,expect} from 'vitest';
import {advance,begin,compileWorld,step} from './simulation';
import {entity,type Project} from '../core/project';
function world():Project {
 const player={...entity('box'),role:'player' as const,position:[0,1,0] as [number,number,number]};
 const coin={...entity('sphere'),role:'collectible' as const,position:[2,1,0] as [number,number,number]};
 const goal={...entity('box'),role:'goal' as const,position:[4,1,0] as [number,number,number]};
 return {version:1,name:'Test',entities:[player,coin,goal]};
}
describe('runtime',()=>{
 it('collects before winning without editing the source project',()=>{const p=world();const original=JSON.stringify(p);let s=begin(p);for(let i=0;i<30;i++)s=step(p,s,{x:1,z:0},.05);expect(s.collected.size).toBe(1);expect(s.won).toBe(true);expect(JSON.stringify(p)).toBe(original);});
 it('blocks movement into a solid',()=>{const p=world();p.entities.push({...entity('box'),role:'solid',position:[2,1,0]});let s=begin(p);for(let i=0;i<30;i++)s=step(p,s,{x:1,z:0},.05);expect(s.position[0]).toBeLessThan(1);expect(s.won).toBe(false);});
 it('requires a player',()=>expect(()=>begin({...world(),entities:[]})).toThrow());
 it('normalizes diagonal movement',()=>{const p=world();const s=step(p,begin(p),{x:1,z:1},.05);expect(Math.hypot(s.position[0],s.position[2])).toBeCloseTo(.2);});
});

describe('vertical physics',()=>{
 it('lands on the ground and jumps only once per held input',()=>{
 const p=world();let state=begin(p);
 for(let i=0;i<60;i++)state=step(p,state,{x:0,z:0},1/60);
 expect(state.grounded).toBe(true);expect(state.position[1]).toBeCloseTo(.75);
 state=step(p,state,{x:0,z:0,jump:true},1/60);expect(state.velocityY).toBeGreaterThan(0);
 for(let i=0;i<120;i++)state=step(p,state,{x:0,z:0,jump:true},1/60);
 expect(state.grounded).toBe(true);expect(state.position[1]).toBeCloseTo(.75);
 });
 it('lands on a raised platform',()=>{
 const p=world();p.entities[0].position=[0,5,0];p.entities.push({...entity('box'),role:'solid',position:[0,1,0]});
 let state=begin(p);for(let i=0;i<120;i++)state=step(p,state,{x:0,z:0},1/60);
 expect(state.position[1]).toBeCloseTo(2.5);expect(state.grounded).toBe(true);
 });
 it('does not collect items far above the player',()=>{
 const p=world();p.entities[1].position=[0,20,0];const state=step(p,begin(p),{x:0,z:0},.05);expect(state.collected.size).toBe(0);
 });
 it('respawns when falling outside a finite ground',()=>{
 const p=world();p.entities[0].position=[0,.75,0];p.entities.push({...entity('ground'),scale:[.1,1,.1]});
 let state=begin(p);for(let i=0;i<400&&state.respawns===0;i++)state=step(p,state,{x:-1,z:0},1/60);
 expect(state.respawns).toBe(1);expect(state.collected.size).toBe(0);
 });
});

it('dispatches collect events only once per item and preserves the authored rules',()=>{
 const p=world();p.logic={autoWin:false,rules:[{id:'s',event:'start',minScore:0,action:{kind:'message',text:'Begin'}},{id:'a',event:'collect',minScore:0,action:{kind:'score',amount:10}},{id:'b',event:'goal',minScore:10,action:{kind:'win'}}]};
 let state=begin(p);expect(state.logic.message).toBe('Begin');
 for(let i=0;i<60;i++)state=step(p,state,{x:1,z:0},.05);
 expect(state.logic.score).toBe(10);expect(state.won).toBe(true);
});

it('keeps a guided multi-key objective closed until every key is collected and the exit is re-entered',()=>{
 const p=world();
 p.entities[1]={...p.entities[1],id:'key-a',position:[1,1,0],scale:[.2,.2,.2]};
 p.entities[2]={...p.entities[2],position:[2,1,0],scale:[.5,.5,.5]};
 p.entities.push({...entity('sphere'),id:'key-b',role:'collectible',position:[4,1,0],scale:[.2,.2,.2]});
 p.logic={autoWin:false,rules:[
  {id:'key-a',event:'collect',sourceId:'key-a',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
  {id:'key-b',event:'collect',sourceId:'key-b',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
  {id:'exit',event:'goal',sourceId:p.entities[2].id,minScore:0,condition:{key:'keys',comparison:'gte',value:2},action:{kind:'win'}}
 ]};
 let state=begin(p);
 for(let i=0;i<6;i++)state=step(p,state,{x:1,z:0},.05);
 expect(state.logic.counters?.keys).toBe(1);expect(state.insideGoal).toBe(true);expect(state.won).toBe(false);
 for(let i=0;i<14;i++)state=step(p,state,{x:1,z:0},.05);
 expect(state.logic.counters?.keys).toBe(2);expect(state.insideGoal).toBe(false);expect(state.won).toBe(false);
 for(let i=0;i<10&&!state.won;i++)state=step(p,state,{x:-1,z:0},.05);
 expect(state.insideGoal).toBe(true);expect(state.won).toBe(true);
});

describe('checkpoints and hazards',()=>{
 it('sets a checkpoint once, then respawns there on hazard contact',()=>{
 const p:Project={version:1,name:'Checkpoint',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('box'),id:'checkpoint',role:'checkpoint',position:[2,.2,0],scale:[.5,.2,.5]},{...entity('box'),role:'hazard',position:[5,.75,0],scale:[.6,1,.6]}],logic:{autoWin:false,rules:[{id:'cp',event:'checkpoint',minScore:0,action:{kind:'score',amount:10}},{id:'r',event:'respawn',minScore:0,action:{kind:'message',text:'Try again'}}]}};
 let s=begin(p);for(let i=0;i<15;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.checkpointId).toBe('checkpoint');expect(s.logic.score).toBe(10);
 for(let i=0;i<40&&s.respawns===0;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.respawns).toBe(1);expect(s.position[0]).toBeCloseTo(2,0);expect(s.logic.message).toBe('Try again');expect(s.logic.score).toBe(0);expect(s.checkpointId).toBe('checkpoint');
 });
 it('returns to the original spawn when no checkpoint is active',()=>{const p:Project={version:1,name:'Hazard',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('box'),role:'hazard',position:[3,.75,0]}]};let s=begin(p);for(let i=0;i<40&&s.respawns===0;i++)s=step(p,s,{x:1,z:0},.05);expect(s.respawns).toBe(1);expect(s.position[0]).toBeLessThan(.3);expect(s.checkpointId).toBeNull();});
});

it('collects distinct items and dispatches scoped rules to the correct object',()=>{
 const p=world();p.entities[1].id='ruby';p.entities.push({...entity('sphere'),id:'emerald',role:'collectible',position:[5,1,0]});
 p.logic={autoWin:false,rules:[
  {id:'ruby-score',event:'collect',sourceId:'ruby',minScore:0,action:{kind:'score',amount:10}},
  {id:'emerald-score',event:'collect',sourceId:'emerald',minScore:0,action:{kind:'score',amount:20}}
 ]};
 let s=begin(p);for(let i=0;i<40;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.collected.size).toBe(2);expect(s.logic.score).toBe(30);
});
it('dispatches a second goal entry even if its bounds overlap the first goal',()=>{
 const p=world();p.entities[2].id='first-goal';p.entities.push({...entity('box'),id:'second-goal',role:'goal',position:[5,1,0]});
 p.logic={autoWin:false,rules:[
  {id:'first',event:'goal',sourceId:'first-goal',minScore:0,action:{kind:'score',amount:1}},
  {id:'second',event:'goal',sourceId:'second-goal',minScore:0,action:{kind:'score',amount:10}}
 ]};
 let s=begin(p);for(let i=0;i<28;i++)s=step(p,s,{x:1,z:0},.05);expect(s.logic.score).toBe(11);
 for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(11);
});

it('dispatches timed rules on simulated second boundaries and stops at win',()=>{
 const p=world();p.logic={autoWin:false,rules:[
  {id:'tick',event:'second',minScore:0,timing:{start:1,repeat:1},action:{kind:'score',amount:1}},
  {id:'once',event:'second',minScore:0,once:true,action:{kind:'score',amount:10}},
  {id:'end',event:'second',minScore:0,timing:{start:3,repeat:0},action:{kind:'win'}}
 ]};
 let s=begin(p);for(let i=0;i<19;i++)s=step(p,s,{x:0,z:0},.05);
 expect(s.logic.score).toBe(0);s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(11);
 for(let i=0;i<40;i++)s=step(p,s,{x:0,z:0},.05);
 expect(s.won).toBe(true);expect(s.logic.score).toBe(13);expect(step(p,s,{x:0,z:0},.1)).toBe(s);
});
it('resets once-only rules on respawn while keeping the level clock',()=>{
 const p=world();p.logic={autoWin:false,rules:[{id:'one',event:'second',once:true,minScore:0,action:{kind:'score',amount:1}}]};
 let s=begin(p);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);
 expect(s.logic.score).toBe(1);s=step(p,{...s,position:[0,-1000,0]},{x:0,z:0},.05);
 expect(s.respawns).toBe(1);expect(s.logic.score).toBe(0);expect(s.elapsed).toBeGreaterThan(1);
 for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(1);
});

it('stops a timed defeat, prevents automatic win, and restarts fresh',()=>{
 const p=world();p.logic={autoWin:true,rules:[{id:'timeout',event:'second',minScore:0,timing:{start:1,repeat:0},action:{kind:'lose'}}]};
 let s=begin(p);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);
 expect(s.logic.lost).toBe(true);expect(s.won).toBe(false);
 expect(step(p,s,{x:1,z:0},.1)).toBe(s);
 const fresh=begin(p);expect(fresh.logic.lost).toBeUndefined();expect(fresh.elapsed).toBe(0);
});
it('uses limited lives per level and preserves final score instead of respawning on last death',()=>{
 const p=world();p.logic={autoWin:false,maxLives:2,rules:[{id:'respawn',event:'respawn',minScore:0,action:{kind:'score',amount:5}}]};
 let s=begin(p);
 s=step(p,{...s,position:[0,-1000,0]},{x:0,z:0},.05);
 expect(s.respawns).toBe(1);expect(s.logic.lost).toBeUndefined();expect(s.logic.score).toBe(5);
 s=step(p,{...s,position:[0,-1000,0]},{x:0,z:0},.05);
 expect(s.respawns).toBe(2);expect(s.logic.lost).toBe(true);expect(s.won).toBe(false);
 expect(s.logic.score).toBe(5);expect(s.logic.message).toBe('No lives remaining');
 expect(step(p,s,{x:1,z:0},.05)).toBe(s);expect(begin(p).respawns).toBe(0);
});

it('tracks independent trigger zone entry and exit without blocking movement',()=>{
 const p:Project={version:1,name:'Zones',entities:[
 {...entity('box'),role:'player',position:[0,.75,0]},
 {...entity('box'),id:'a',role:'trigger',position:[3,.75,0],scale:[1,2,2]},
 {...entity('box'),id:'b',role:'trigger',position:[4,.75,0],scale:[1,2,2]}
 ],logic:{autoWin:false,rules:[
 {id:'any',event:'zone-enter',minScore:0,action:{kind:'score',amount:1}},
 {id:'a',event:'zone-enter',sourceId:'a',minScore:0,action:{kind:'score',amount:10}},
 {id:'out',event:'zone-exit',sourceId:'a',minScore:0,action:{kind:'score',amount:100}}
 ]}};
 let s=begin(p);for(let i=0;i<16;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.insideZoneIds).toEqual(new Set(['a','b']));expect(s.logic.score).toBe(12);
 for(let i=0;i<5;i++)s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(12);
 for(let i=0;i<12;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.insideZoneIds.size).toBe(0);expect(s.logic.score).toBe(112);expect(s.position[0]).toBeGreaterThan(5);
});
it('clears zone occupancy on respawn and does not dispatch synthetic exits',()=>{
 const p:Project={version:1,name:'Zone spawn',entities:[
 {...entity('box'),role:'player',position:[0,.75,0]},
 {...entity('box'),id:'zone',role:'trigger',position:[0,.75,0],scale:[2,2,2]}
 ],logic:{autoWin:false,rules:[
 {id:'in',event:'zone-enter',minScore:0,action:{kind:'score',amount:1}},
 {id:'out',event:'zone-exit',minScore:0,action:{kind:'score',amount:100}}
 ]}};
 let s=step(p,begin(p),{x:0,z:0},.05);expect(s.logic.score).toBe(1);
 s=step(p,{...s,position:[0,-1000,0]},{x:0,z:0},.005);expect(s.insideZoneIds.size).toBe(0);expect(s.logic.score).toBe(0);
 s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(1);
});

it('allows a coyote jump just after leaving a platform but never a second aerial jump',()=>{
 const p:Project={version:1,name:'Grace',entities:[{...entity('box'),role:'player',position:[0,.75,0]}, {...entity('ground'),scale:[.1,1,.1]}],physics:{gravity:20,moveSpeed:4,jumpSpeed:7,fallLimit:-30,coyoteTime:.15}};
 let s=step(p,begin(p),{x:0,z:0},.05);expect(s.grounded).toBe(true);
 for(let i=0;i<20&&s.grounded;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.grounded).toBe(false);expect(s.coyoteRemaining).toBeGreaterThan(0);
 s=step(p,s,{x:0,z:0,jump:true},.01);expect(s.velocityY).toBeGreaterThan(0);expect(s.jumps).toBe(1);
 s=step(p,s,{x:0,z:0},.01);s=step(p,s,{x:0,z:0,jump:true},.01);expect(s.jumps).toBe(1);
});
it('buffers a single early jump press until landing, then consumes it',()=>{
 const p:Project={version:1,name:'Buffer',entities:[{...entity('box'),role:'player',position:[0,.85,0]}],physics:{gravity:20,moveSpeed:4,jumpSpeed:7,fallLimit:-30,jumpBuffer:.2}};
 let s=step(p,begin(p),{x:0,z:0,jump:true},.02);expect(s.jumps).toBe(0);expect(s.bufferRemaining).toBeGreaterThan(0);
 for(let i=0;i<10&&s.jumps===0;i++)s=step(p,s,{x:0,z:0,jump:true},.02);
 expect(s.jumps).toBe(1);expect(s.velocityY).toBeGreaterThan(0);expect(s.bufferRemaining).toBe(0);
 for(let i=0;i<60;i++)s=step(p,s,{x:0,z:0,jump:true},.02);expect(s.jumps).toBe(1);
});
it('expires buffered presses and clears both aids on respawn',()=>{
 const p:Project={version:1,name:'Expiry',entities:[{...entity('box'),role:'player',position:[0,3,0]}],physics:{gravity:20,moveSpeed:4,jumpSpeed:7,fallLimit:-30,jumpBuffer:.05,coyoteTime:.1}};
 let s=step(p,begin(p),{x:0,z:0,jump:true},.02);for(let i=0;i<35;i++)s=step(p,s,{x:0,z:0,jump:true},.02);
 expect(s.jumps).toBe(0);expect(s.bufferRemaining).toBe(0);
 s=step(p,{...s,position:[0,-1000,0],bufferRemaining:.05,coyoteRemaining:.1},{x:0,z:0},.005);
 expect(s.bufferRemaining).toBe(0);expect(s.coyoteRemaining).toBe(0);
});

it('opens a counter gate after collecting a key and uses the same state for collision',()=>{
 const p:Project={version:1,name:'Door',entities:[
 {...entity('box'),role:'player',position:[0,.75,0]},
 {...entity('box'),id:'door',role:'solid',position:[3,.75,0],gate:{key:'keys',comparison:'gte',value:1}},
 {...entity('sphere'),role:'collectible',position:[-3,.75,0]}],
 logic:{autoWin:false,rules:[{id:'key',event:'collect',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}}]}};
 let s=begin(p);for(let i=0;i<25;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.position[0]).toBeCloseTo(1.5);expect(s.openGates.size).toBe(0);
 for(let i=0;i<25;i++)s=step(p,s,{x:-1,z:0},.05);
 expect(s.openGates.has('door')).toBe(true);
 for(let i=0;i<40;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.position[0]).toBeGreaterThan(3);
});
it('defers closing an open gate while the player occupies it',()=>{
 const p:Project={version:1,name:'Door',entities:[
 {...entity('box'),role:'player',position:[0,.75,0]},
 {...entity('box'),id:'door',role:'solid',position:[0,.75,0],gate:{key:'keys',comparison:'eq',value:0}}],
 logic:{autoWin:false,rules:[{id:'close',event:'second',minScore:0,action:{kind:'counter',key:'keys',mode:'set',amount:1}}]}};
 let s=begin(p);expect(s.openGates.has('door')).toBe(true);
 for(let i=0;i<25;i++)s=step(p,s,{x:0,z:0},.05);
 expect(s.openGates.has('door')).toBe(true);
 for(let i=0;i<15;i++)s=step(p,s,{x:1,z:0},.05);
 expect(s.openGates.size).toBe(0);
 for(let i=0;i<15;i++)s=step(p,s,{x:-1,z:0},.05);
 expect(s.position[0]).toBeCloseTo(1.5);
});

it('blocks movement and supports landing on transformed custom mesh bounds',()=>{
 const platform={...entity('mesh'),role:'solid' as const,position:[3,1,0] as [number,number,number],scale:[1,1,1] as [number,number,number]};
 const p:Project={version:1,name:'Custom collider',entities:[{...entity('box'),role:'player',position:[0,.75,0]},platform]};
 let s=begin(p);for(let i=0;i<30;i++)s=step(p,s,{x:1,z:0},.05);expect(s.position[0]).toBeCloseTo(1.5);
 p.entities[0].position=[3,4,0];s=begin(p);for(let i=0;i<40;i++)s=step(p,s,{x:0,z:0},.05);expect(s.grounded).toBe(true);expect(s.position[1]).toBeCloseTo(2.5);
});

describe('moving one-way platforms',()=>{
 function stage(offset:[number,number,number],period=4):Project{return {version:1,name:'Ride',entities:[{...entity('box'),role:'player',position:[0,1.9,0]},{...entity('box'),id:'ride',role:'platform',position:[0,1,0],scale:[2,.2,2],patrol:{offset,period}}]};}
 it('carries the player horizontally and detaches when jumping',()=>{const p=stage([4,0,0]);let s=begin(p);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.platformId).toBe('ride');expect(s.position[0]).toBeGreaterThan(1.5);expect(s.position[1]).toBeCloseTo(1.9);const x=s.position[0];s=step(p,s,{x:0,z:0,jump:true},.05);expect(s.platformId).toBeNull();expect(s.position[0]).toBeCloseTo(x);expect(s.velocityY).toBeGreaterThan(0);});
 it('supports ascending and descending elevators',()=>{const p=stage([0,2,0],2);let s=begin(p);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.platformId).toBe('ride');expect(s.position[1]).toBeCloseTo(3.9);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.platformId).toBe('ride');expect(s.position[1]).toBeCloseTo(1.9);});
 it('does not block horizontal motion beneath the support',()=>{const p=stage([0,0,0]);p.entities[0].position=[-3,.75,0];p.entities[1].position=[0,3,0];let s=begin(p);for(let i=0;i<30;i++)s=step(p,s,{x:1,z:0},.05);expect(s.position[0]).toBeGreaterThan(2);expect(s.platformId).toBeNull();});
});

import {skyTransitTemplate} from '../core/templates';
it('completes Sky Transit by riding the shuttle, collecting its key and opening the gate',()=>{const p=skyTransitTemplate();const gate=p.entities.find(e=>e.gate)!;let s=begin(p);expect(s.openGates.has(gate.id)).toBe(false);for(let i=0;i<100&&!s.won;i++)s=step(p,s,{x:0,z:0},.05);expect(s.logic.counters?.keys).toBe(1);expect(s.openGates.has(gate.id)).toBe(true);expect(s.won).toBe(true);});

describe('opt-in checkpoint progress',()=>{
 it('restores the activated checkpoint score, pickups and counters before respawn rules',()=>{
  const p:Project={version:1,name:'Persistent camp',entities:[
   {...entity('box'),role:'player',position:[0,.75,0]},
   {...entity('box'),id:'first',role:'collectible',position:[1.5,.75,0],scale:[.25,.25,.25]},
   {...entity('box'),id:'checkpoint',role:'checkpoint',position:[3,.2,0],scale:[.25,.2,.45]},
   {...entity('box'),id:'late',role:'collectible',position:[6,.75,0],scale:[.25,.25,.25]},
   {...entity('box'),id:'hazard',role:'hazard',position:[10,.75,0]},
   {...entity('box'),id:'gate',role:'solid',position:[12,1,3],gate:{key:'keys',comparison:'eq',value:1}},
  ],logic:{autoWin:false,maxLives:3,preserveCheckpointProgress:true,rules:[
   {id:'points',event:'collect',minScore:0,action:{kind:'score',amount:10}},
   {id:'key',event:'collect',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
   {id:'cp',event:'checkpoint',once:true,minScore:0,action:{kind:'score',amount:5}},
   {id:'back',event:'respawn',minScore:15,condition:{key:'keys',comparison:'eq',value:1},action:{kind:'message',text:'Back to camp'}},
  ]}};
  const world=compileWorld(p);let state=begin(p);
  const until=(condition:()=>boolean,x:number)=>{for(let i=0;i<600&&!condition();i++)state=advance(world,state,{x,z:0},1/60);expect(condition()).toBe(true);};
  until(()=>state.collected.size===2,1);
  expect(state.logic.score).toBe(25);
  expect(state.logic.counters?.keys).toBe(2);
  expect(state.openGates.has('gate')).toBe(false);
  expect(state.logic.firedRules?.has('cp')).toBe(true);
  until(()=>state.position[0]<3,-1);
  expect(state.checkpointProgress?.score).toBe(15);
  const elapsed=state.elapsed;
  until(()=>state.respawns===1,1);
  expect(state.position[0]).toBeCloseTo(3);
  expect([...state.collected]).toEqual(['first']);
  expect(state.logic.score).toBe(15);
  expect(state.logic.counters?.keys).toBe(1);
  expect(state.logic.message).toBe('Back to camp');
  expect(state.logic.firedRules?.has('cp')??false).toBe(false);
  expect(state.openGates.has('gate')).toBe(true);
  expect(state.elapsed).toBeGreaterThan(elapsed);
  until(()=>state.collected.size===2,1);
  expect(state.logic.score).toBe(25);
  expect(state.logic.counters?.keys).toBe(2);
  expect(begin(p).checkpointProgress).toBeUndefined();
 });
 it('still resets before a checkpoint and does not grant more lives',()=>{
  const p:Project={version:1,name:'Before camp',entities:[
   {...entity('box'),role:'player',position:[0,.75,0]},
   {...entity('box'),id:'first',role:'collectible',position:[1.5,.75,0]},
   {...entity('box'),role:'hazard',position:[4,.75,0]},
   {...entity('box'),role:'checkpoint',position:[10,.2,0]},
  ],logic:{autoWin:false,maxLives:2,preserveCheckpointProgress:true,rules:[{id:'points',event:'collect',minScore:0,action:{kind:'score',amount:10}}]}};
  const world=compileWorld(p);let state=begin(p);
  for(let i=0;i<240&&state.respawns<1;i++)state=advance(world,state,{x:1,z:0},1/60);
  expect(state.respawns).toBe(1);expect(state.checkpointProgress).toBeUndefined();expect(state.collected.size).toBe(0);expect(state.logic.score).toBe(0);
  for(let i=0;i<240&&!state.logic.lost;i++)state=advance(world,state,{x:1,z:0},1/60);
  expect(state.respawns).toBe(2);expect(state.logic.lost).toBe(true);expect(state.logic.message).toBe('No lives remaining');
 });
});

it('captures a pickup on the same step as a newly activated checkpoint and replaces the previous snapshot',()=>{
 const camp={...entity('box'),id:'next',role:'checkpoint' as const,position:[6,.2,0] as [number,number,number],scale:[.25,.2,.4] as [number,number,number]};
 const p:Project={version:1,name:'Two camps',entities:[
  {...entity('box'),role:'player',position:[0,.75,0]},
  {...camp,id:'earlier',position:[3,.2,0]},camp,{...camp,id:'camp-key',role:'collectible'},
  {...entity('box'),role:'hazard',position:[10,.75,0]},
 ],logic:{autoWin:false,preserveCheckpointProgress:true,rules:[
  {id:'points',event:'collect',minScore:0,action:{kind:'score',amount:20}},
 ]}};
 const world=compileWorld(p);let state=begin(p);
 const until=(condition:()=>boolean)=>{for(let i=0;i<480&&!condition();i++)state=advance(world,state,{x:1,z:0},1/60);expect(condition()).toBe(true);};
 until(()=>state.checkpointId==='earlier');
 expect(state.checkpointProgress?.collected.size).toBe(0);
 until(()=>state.checkpointId==='next');
 expect([...state.checkpointProgress!.collected]).toEqual(['camp-key']);
 expect(state.checkpointProgress?.score).toBe(20);
 until(()=>state.respawns===1);
 expect([...state.collected]).toEqual(['camp-key']);
 expect(state.logic.score).toBe(20);
 expect(state.position[0]).toBeCloseTo(6);
});

it('takes a discrete local jump once without adding a held input',()=>{
 const project=world(),compiled=compileWorld(project);
 let state=begin(project);
 const neutral={x:0,z:0};
 for(let i=0;i<120;i++)state=advance(compiled,state,neutral,1/60);
 expect(state.grounded).toBe(true);
 expect(advance(compiled,state,neutral,0,true)).toBe(state);
 state=advance(compiled,state,neutral,1/60,true);
 expect(state.jumps).toBe(1);
 expect(state.jumpHeld).toBe(false);
 for(let i=0;i<120;i++)state=advance(compiled,state,neutral,1/60);
 expect(state.grounded).toBe(true);
 expect(state.jumps).toBe(1);
});

it('emits sound rule effects on start and a scheduled tick but does not store them in game state',()=>{
 const project=world();
 project.logic={autoWin:false,rules:[
  {id:'entry',event:'start',minScore:0,action:{kind:'sound',cue:'checkpoint'}},
  {id:'timer',event:'second',minScore:0,timing:{start:1,repeat:0},action:{kind:'sound',cue:'jump'}},
 ]};
 const sounds=new Set<import('./audio').Cue>(),compiled=compileWorld(project),initial=begin(project,sounds);
 expect([...sounds]).toEqual(['checkpoint']);
 sounds.clear();
 let state=initial;for(let i=0;i<120;i++)state=advance(compiled,state,{x:0,z:0},1/60,false,sounds);
 expect([...sounds]).toEqual(['jump']);
 expect(state.logic).not.toHaveProperty('sounds');
 const effectsDisabled=begin(project);expect(effectsDisabled).toEqual(initial);
});

it('ignores buffered jump input without detaching a walking-only player or triggering jump rules',()=>{
 const p:Project={version:1,name:'Walking only',entities:[{...entity('box'),role:'player',position:[0,.75,0]},entity('ground')],physics:{gravity:20,moveSpeed:4,jumpSpeed:0,fallLimit:-30,coyoteTime:.2,jumpBuffer:.2},
  logic:{autoWin:false,rules:[{id:'jump',event:'jump',minScore:0,action:{kind:'score',amount:10}}]}};
 let state=begin(p);for(let frame=0;frame<20;frame++)state=step(p,state,{x:1,z:0,jump:true},.05);
 expect(state.grounded).toBe(true);
 expect(state.position[0]).toBeCloseTo(4);
 expect(state.bufferRemaining).toBe(0);
 expect(state.jumps).toBe(0);
 expect(state.logic.score).toBe(0);
});
