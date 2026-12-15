import {describe,it,expect} from 'vitest';import {patrolPosition,readPatrol} from './patrol';import {entity,type Project} from '../core/project';import {begin,step} from './simulation';
describe('moving triggers',()=>{
 it('moves deterministically along a repeating path',()=>{const p={offset:[4,0,-2] as [number,number,number],period:4};expect(patrolPosition([0,1,0],p,1)).toEqual([2,1,-1]);expect(patrolPosition([0,1,0],p,2)).toEqual([4,1,-2]);expect(patrolPosition([0,1,0],p,4)).toEqual([0,1,0]);expect(()=>readPatrol({...p,period:0})).toThrow();});
 it('collects a moving pickup using its current position',()=>{const p:Project={version:1,name:'Moving pickup',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('sphere'),role:'collectible',position:[4,.75,0],patrol:{offset:[-4,0,0],period:2}}]};let s=begin(p);for(let i=0;i<30;i++)s=step(p,s,{x:0,z:0},.05);expect(s.collected.size).toBe(1);});
 it('respawns when a moving hazard reaches the player',()=>{const p:Project={version:1,name:'Moving hazard',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('box'),role:'hazard',position:[4,.75,0],patrol:{offset:[-4,0,0],period:2}}]};let s=begin(p);for(let i=0;i<30&&s.respawns===0;i++)s=step(p,s,{x:0,z:0},.05);expect(s.respawns).toBeGreaterThan(0);});
});

it('fires one second event per simulated second and one jump event per held input',()=>{const p:Project={version:1,name:'Timer',entities:[{...entity('box'),role:'player',position:[0,.75,0]}],logic:{autoWin:false,rules:[{id:'timer',event:'second',minScore:0,action:{kind:'score',amount:1}},{id:'jump',event:'jump',minScore:0,action:{kind:'score',amount:100}}]}};let s=begin(p);for(let i=0;i<20;i++)s=step(p,s,{x:0,z:0},.05);expect(s.logic.score).toBe(1);for(let i=0;i<40;i++)s=step(p,s,{x:0,z:0,jump:true},.05);expect(s.logic.score).toBe(103);});

it('holds a patrol at the origin once, then follows its unchanged repeating path',()=>{
 const base={offset:[4,0,-2] as [number,number,number],period:4},origin:[number,number,number]=[0,1,0];
 const patrol=readPatrol({...base,startDelay:3.5});
 expect(patrol.startDelay).toBe(3.5);
 expect(patrolPosition(origin,patrol,2)).toEqual(origin);
 expect(patrolPosition(origin,patrol,3.5)).toEqual(origin);
 for(const time of [0,1,2,3,4,5,9])expect(patrolPosition(origin,patrol,time+3.5)).toEqual(patrolPosition(origin,base,time));
 expect(readPatrol({...base,startDelay:0})).toEqual(base);
 expect(readPatrol({...base,startDelay:120}).startDelay).toBe(120);
 for(const startDelay of [-.1,120.1,NaN,Infinity,'3',null])expect(()=>readPatrol({...base,startDelay})).toThrow('Invalid patrol start delay');
});

it('holds a one-way patrol at the source during delay and at the destination after arrival',()=>{
 const origin:[number,number,number]=[2,1,3];
 const one=readPatrol({offset:[4,0,-2],period:2,startDelay:1,mode:'once'});
 expect(one.mode).toBe('once');
 expect(patrolPosition(origin,one,-1)).toEqual(origin);
 expect(patrolPosition(origin,one,.99)).toEqual(origin);
 expect(patrolPosition(origin,one,2)).toEqual([4,1,2]);
 expect(patrolPosition(origin,one,3)).toEqual([6,1,1]);
 expect(patrolPosition(origin,one,40)).toEqual([6,1,1]);
 for(const mode of ['loop',null,1])expect(()=>readPatrol({...one,mode})).toThrow('Invalid patrol mode');
});

it('eases each leg without changing endpoints, delay, or legacy speed',()=>{
 const origin:[number,number,number]=[0,1,0];
 const base=readPatrol({offset:[16,0,-16],period:8,startDelay:1});
 const loop=readPatrol({...base,easing:'smooth'});
 expect(loop.easing).toBe('smooth');
 expect(patrolPosition(origin,base,2)).toEqual([4,1,-4]);
 expect(patrolPosition(origin,loop,0)).toEqual(origin);
 expect(patrolPosition(origin,loop,2)).toEqual([2.5,1,-2.5]);
 expect(patrolPosition(origin,loop,4)).toEqual([13.5,1,-13.5]);
 expect(patrolPosition(origin,loop,5)).toEqual([16,1,-16]);
 expect(patrolPosition(origin,loop,6)).toEqual([13.5,1,-13.5]);
 expect(patrolPosition(origin,loop,8)).toEqual([2.5,1,-2.5]);
 expect(patrolPosition(origin,loop,9)).toEqual(origin);
 const once=readPatrol({...loop,mode:'once'});
 expect(patrolPosition(origin,once,3)).toEqual([2.5,1,-2.5]);
 expect(patrolPosition(origin,once,10)).toEqual([16,1,-16]);
 for(const easing of ['linear','burst',null,1])expect(()=>readPatrol({...base,easing})).toThrow('Invalid patrol easing');
});
