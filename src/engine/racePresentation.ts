import type {Vec3} from '../core/project';
import {RACE_STEP} from '../runtime/raceMatch';

type Pose={tick:number;respawns:number;position:Readonly<Vec3>};
const same=(a:Readonly<Vec3>,b:Readonly<Vec3>)=>a.every((n,i)=>n===b[i]);

/** Local avatar/camera display only. Never predicts, supplies input, or changes
 * the authoritative pose; a missing packet simply lets the display settle. */
export function createRacePresentation(){
 let previous:{tick:number;respawns:number}|undefined;
 let from:Readonly<Vec3>=[0,0,0],target:Readonly<Vec3>=from;
 let started=0,duration=0;

 function at(now:number):Readonly<Vec3>{
  if(!duration||now>=started+duration)return target;
  if(now<=started)return from;
  const t=(now-started)/duration;
  return [from[0]+(target[0]-from[0])*t,from[1]+(target[1]-from[1])*t,from[2]+(target[2]-from[2])*t];
 }

 return {
  at,
  reset(){previous=undefined;duration=0;},
  receive(pose:Pose,now:number,snap=false){
   const tickDelta=previous?pose.tick-previous.tick:0;
   const changedLife=previous?.respawns!==pose.respawns;
   previous={tick:pose.tick,respawns:pose.respawns};
   // Match/recovery discontinuities should never glide through a wall or
   // across the course. Reduced motion uses the authoritative pose directly.
   const distance=Math.hypot(pose.position[0]-target[0],pose.position[1]-target[1],pose.position[2]-target[2]);
   const immediate=snap||changedLife||tickDelta<0||tickDelta>18||distance>5;
   if(!immediate&&same(target,pose.position))return;
   const to:Vec3=[...pose.position];
   from=immediate||tickDelta===0?to:at(now);
   target=to;started=now;
   duration=immediate||tickDelta===0?0:Math.max(50,Math.min(150,tickDelta*RACE_STEP*1000));
  }
 };
}
