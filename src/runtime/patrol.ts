import type {Entity,Vec3} from '../core/project';
import {bounds,type Bounds} from './collision';
export type Patrol={offset:Vec3;period:number;startDelay?:number;mode?:'once';easing?:'smooth'};
export const MAX_PLATFORMS=128;
export const MAX_PATROL_START_DELAY=120;
export const MAX_PATROL_OFFSET=100;
export const defaultPatrol:Patrol={offset:[3,0,0],period:4};
export function readPatrol(raw:unknown):Patrol{
 const p=raw as Patrol;if(!p||!Array.isArray(p.offset)||p.offset.length!==3||!p.offset.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=MAX_PATROL_OFFSET)||typeof p.period!=='number'||!Number.isFinite(p.period)||p.period<.5||p.period>120)throw Error('Invalid patrol settings');
 if(p.mode!==undefined&&p.mode!=='once')throw Error('Invalid patrol mode');
 if(p.easing!==undefined&&p.easing!=='smooth')throw Error('Invalid patrol easing');
 const startDelay=p.startDelay;
 if(startDelay!==undefined&&(!Number.isFinite(startDelay)||startDelay<0||startDelay>MAX_PATROL_START_DELAY))throw Error('Invalid patrol start delay');
 return {offset:[...p.offset],period:p.period,...(startDelay?{startDelay}:{}),...(p.mode?{mode:p.mode}:{}),...(p.easing?{easing:p.easing}:{})};
}
export function patrolPosition(origin:Vec3,patrol:Patrol,time:number):Vec3{
 const delay=patrol.startDelay??0;
 const elapsed=delay>0?Math.max(0,time-delay):time;
 const phase=patrol.mode==='once'?Math.min(1,Math.max(0,elapsed/patrol.period)):((elapsed%patrol.period)+patrol.period)%patrol.period/patrol.period;
 const linear=patrol.mode==='once'?phase:phase<.5?phase*2:2-phase*2;
 const f=patrol.easing==='smooth'?linear*linear*(3-2*linear):linear;
 return origin.map((n,i)=>n+patrol.offset[i]*f) as Vec3;
}
export type MovingTrigger={id:string;bounds:Bounds;patrol?:Patrol};
export function triggerSpec(e:Entity):MovingTrigger{return {id:e.id,bounds:bounds(e),patrol:e.role==='hazard'||e.role==='collectible'||e.role==='platform'?e.patrol:undefined};}
export function triggerBounds(spec:MovingTrigger,time:number):Bounds{return spec.patrol?{...spec.bounds,center:patrolPosition(spec.bounds.center,spec.patrol,time)}:spec.bounds;}
