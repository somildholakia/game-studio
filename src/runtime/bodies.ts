import type {Project,Vec3} from '../core/project';
import {bounds,moveAxis,overlaps,combineBounds,type Bounds,type BoundsSource} from './collision';
import {spherePenetration,sweepSphereAxis,sphereContactNormal,sweepSphereBounds} from './sphereContacts';
import {eulerQuaternion,integrateAngular,inverseInertia,rotatedHalf,rotate,solveWorldPointPin,solveWorldHinge,driveWorldHinge,driveWorldHingeAngle,limitWorldHinge,solveAngularContact,type HingeLimits,type AngularState,type InertialBody} from './angularContacts';
import {matchesCounter,readCounterCondition,type CounterCondition,type LogicState} from './rules';
export type HingeCounterTarget={condition:CounterCondition;targetDegrees:number};
export type HingeMotor={speed:number;maxTorque:number}|{targetDegrees:number;maxSpeed:number;maxTorque:number;counterTarget?:HingeCounterTarget};
export type AngularSettings={velocity:Vec3;damping:number;pin?:Vec3;hingeAxis?:0|1|2;motor?:HingeMotor;limits?:HingeLimits};
export type BodySettings={mass:number;restitution:number;friction:number;velocity:Vec3;gravityScale?:number;angular?:AngularSettings};
export const defaultBody:BodySettings={mass:1,restitution:.2,friction:4,velocity:[0,0,0]};
export const MAX_BODIES=64;
export const MAX_BODY_GRAVITY_SCALE=2;
export function validBodyGravityScale(n:unknown):n is number{
 return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=MAX_BODY_GRAVITY_SCALE;
}
export function readBody(raw:unknown):BodySettings{
 if(raw===undefined)return structuredClone(defaultBody);
 const b=raw as BodySettings;if(!b||!Array.isArray(b.velocity)||b.velocity.length!==3||!b.velocity.every(n=>Number.isFinite(n)&&Math.abs(n)<=20))throw Error('Invalid body velocity');
 for(const [v,min,max] of [[b.mass,.1,100],[b.restitution,0,.9],[b.friction,0,20]])if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid body settings');
 const gravityScale=b.gravityScale===undefined?1:b.gravityScale;
 if(!validBodyGravityScale(gravityScale))throw Error('Invalid body gravity scale');
 const a=b.angular;if(a!==undefined&&(!a||!Array.isArray(a.velocity)||a.velocity.length!==3||!a.velocity.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=20)||typeof a.damping!=='number'||!Number.isFinite(a.damping)||a.damping<0||a.damping>10))throw Error('Invalid angular body settings');
 if(a?.pin!==undefined&&(!Array.isArray(a.pin)||a.pin.length!==3||!a.pin.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=20)))throw Error('Invalid local pin offset');
 if(a?.hingeAxis!==undefined&&(!a.pin||![0,1,2].includes(a.hingeAxis)))throw Error('Invalid hinge axis');
 const motor=a?.motor===undefined?undefined:readHingeMotor(a.motor,a.hingeAxis);
 const l=a?.limits;
 if(l!==undefined&&(!l||a?.hingeAxis===undefined||!Number.isFinite(l.minDegrees)||!Number.isFinite(l.maxDegrees)||l.minDegrees < -170||l.minDegrees>0||l.maxDegrees<0||l.maxDegrees>170))throw Error('Invalid hinge travel limits');
 return {mass:b.mass,restitution:b.restitution,friction:b.friction,velocity:[...b.velocity],...(gravityScale!==1?{gravityScale}:{}),...(a?{angular:{velocity:[...a.velocity],damping:a.damping,...(a.pin?{pin:[...a.pin]}:{}),...(a.hingeAxis!==undefined?{hingeAxis:a.hingeAxis}:{}),...(motor?{motor}:{}),...(l?{limits:{minDegrees:l.minDegrees,maxDegrees:l.maxDegrees}}:{})}}:{})};
}
function readHingeMotor(raw:unknown,axis:AngularSettings['hingeAxis']):HingeMotor{
 const invalid=()=>Error('Invalid hinge motor');
 if(axis===undefined||!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid();
 const {maxTorque,speed,targetDegrees,maxSpeed,counterTarget}=raw as Record<string,unknown>;
 const inRange=(value:unknown,min:number,max:number):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
 if(!inRange(maxTorque,.01,1000))throw invalid();
 if(targetDegrees!==undefined||maxSpeed!==undefined||counterTarget!==undefined){
  if(speed!==undefined||!inRange(targetDegrees,-170,170)||!inRange(maxSpeed,.1,20))throw invalid();
  if(counterTarget===undefined)return {targetDegrees,maxSpeed,maxTorque};
  if(!counterTarget||typeof counterTarget!=='object'||Array.isArray(counterTarget))throw invalid();
  const alternate=counterTarget as Record<string,unknown>;
  if(!inRange(alternate.targetDegrees,-170,170))throw invalid();
  return {targetDegrees,maxSpeed,maxTorque,counterTarget:{condition:readCounterCondition(alternate.condition),targetDegrees:alternate.targetDegrees}};
 }
 if(!inRange(speed,-20,20))throw invalid();
 return {speed,maxTorque};
}
export type BodySpec={id:string;bounds:Bounds;settings:BodySettings;angularShape?:{half:Vec3;sphere:boolean;initial:AngularState;inverseInertia:Vec3;pinAnchor?:Vec3;hingeWorld?:Vec3;hingeLocal?:Vec3}};
export type BodyState={position:Vec3;velocity:Vec3;angular?:AngularState};
export type BodyStates=ReadonlyMap<string,BodyState>;
export function compileBodies(p:Project):BodySpec[]{
 const objects=p.entities.filter(e=>e.role==='dynamic');
 if(objects.length>MAX_BODIES)throw Error('Maximum 64 dynamic bodies per level');
 return objects.map(e=>{
  const settings=readBody(e.body),base={id:e.id,bounds:bounds(e),settings};
  if(!settings.angular)return base;
  const half=e.scale.map(v=>Math.max(.05,.75*Math.abs(v))) as Vec3;
  const sphere=e.kind==='sphere'&&Math.max(...half)-Math.min(...half)<1e-6;
  const orientation=eulerQuaternion(e.rotation),pin=settings.angular.pin;
  const pinAnchor=pin?base.bounds.center.map((v,i)=>v+rotate(orientation,pin)[i]) as Vec3:undefined;
  const hingeLocal=settings.angular.hingeAxis===undefined?undefined:([0,1,2].map(i=>i===settings.angular!.hingeAxis?1:0) as Vec3);
  return {...base,angularShape:{half,sphere,initial:{orientation,angularVelocity:[...settings.angular.velocity]},inverseInertia:inverseInertia(settings.mass,half,sphere),...(pinAnchor?{pinAnchor}:{}),...(hingeLocal?{hingeLocal,hingeWorld:rotate(orientation,hingeLocal)}:{})}};
 });
}
export function initialBodies(specs:readonly BodySpec[]):BodyStates{return new Map(specs.map(b=>[b.id,{position:[...b.bounds.center],velocity:[...b.settings.velocity],...(b.angularShape?{angular:structuredClone(b.angularShape.initial)}:{})}]));}
export function bodyBounds(spec:BodySpec,state:BodyState):Bounds{const shape=spec.angularShape;return {center:state.position,half:shape&&state.angular?(shape.sphere?shape.half:rotatedHalf(state.angular.orientation,shape.half)):spec.bounds.half};}
type Surface={height(x:number,z:number):number|null};
/** Resolve initially overlapping dynamic AABBs using inverse-mass position corrections.
 * Correct only where both proposed positions are clear of static geometry and floor surfaces. */
function separateBodies(specs:readonly BodySpec[],states:Map<string,BodyState>,cached:ReadonlyMap<string,Bounds>,solids:BoundsSource,floors:readonly Bounds[],terrains:readonly Surface[],player:Bounds){
 function clear(position:Vec3,half:Vec3){
  if(overlaps(position,half,player))return false;
  const obstacles='query' in solids?solids.query(position,half,0,0):solids;
  if(obstacles.some(b=>overlaps(position,half,b)))return false;
  if(floors.some(f=>overlaps(position,half,f,[0,2])&&position[1]-half[1]<f.center[1]+f.half[1]-1e-6))return false;
  for(const t of terrains){const h=t.height(position[0],position[2]);if(h!==null&&position[1]-half[1]<h-1e-6)return false;}
  return true;
 }
 for(let pass=0;pass<4;pass++){
  let changed=false;
  for(let i=0;i<specs.length;i++)for(let j=i+1;j<specs.length;j++){
   const sa=specs[i],sb=specs[j],a=states.get(sa.id)!,b=states.get(sb.id)!;
   const ah=cached.get(sa.id)!.half,bh=cached.get(sb.id)!.half;
   if(sa.angularShape?.sphere&&sb.angularShape?.sphere){
    const contact=spherePenetration(a.position,b.position,ah[0]+bh[0]);if(!contact)continue;
    const ia=1/sa.settings.mass,ib=1/sb.settings.mass,sum=ia+ib,depth=contact.depth+1e-6;
    const pa=a.position.map((v,k)=>v+contact.normal[k]*depth*ia/sum) as Vec3,pb=b.position.map((v,k)=>v-contact.normal[k]*depth*ib/sum) as Vec3;
    if(clear(pa,ah)&&clear(pb,bh)){a.position=pa;b.position=pb;changed=true;}
    else{
     const fa=a.position.map((v,k)=>v+contact.normal[k]*depth) as Vec3,fb=b.position.map((v,k)=>v-contact.normal[k]*depth) as Vec3;
     if(clear(fa,ah)){a.position=fa;changed=true;}else if(clear(fb,bh)){b.position=fb;changed=true;}
    }
    continue;
   }
   if(!overlaps(a.position,ah,{center:b.position,half:bh}))continue;
   const depths=ah.map((h,k)=>h+bh[k]-Math.abs(a.position[k]-b.position[k]));
   const axes=([0,1,2] as const).slice().sort((x,y)=>depths[x]-depths[y]);
   const ia=1/sa.settings.mass,ib=1/sb.settings.mass,sum=ia+ib;
   for(const axis of axes){
    const direction=a.position[axis]<=b.position[axis]?1:-1,depth=depths[axis]+1e-6;
    const pa=[...a.position] as Vec3,pb=[...b.position] as Vec3;
    pa[axis]-=direction*depth*ia/sum;pb[axis]+=direction*depth*ib/sum;
    if(clear(pa,ah)&&clear(pb,bh)){a.position=pa;b.position=pb;changed=true;break;}
    // If one side is pinned against a static surface, try moving only the free body.
    pa[axis]=a.position[axis]-direction*depth;pb[axis]=b.position[axis]+direction*depth;
    if(clear(pa,ah)){a.position=pa;changed=true;break;}
    if(clear(pb,bh)){b.position=pb;changed=true;break;}
   }
  }
  if(!changed)break;
 }
}

export function advanceBodies(specs:readonly BodySpec[],previous:BodyStates,solids:BoundsSource,floors:readonly Bounds[],terrains:readonly Surface[],gravity:number,fallLimit:number,dt:number,player:Bounds,push:Vec3,logic?:LogicState):BodyStates{
 const next=new Map<string,BodyState>();for(const spec of specs){const b=previous.get(spec.id)!;next.set(spec.id,{position:[...b.position],velocity:[...b.velocity],...(b.angular?{angular:structuredClone(b.angular)}:{})});}
 // Positions may change within this sequential solver; angular geometry only
 // changes after accepted integration or respawn. Reuse one bound per body.
 const cached=new Map(specs.map(spec=>[spec.id,bodyBounds(spec,next.get(spec.id)!)]));
 separateBodies(specs,next,cached,solids,floors,terrains,player);
 for(const [id,b] of next)cached.get(id)!.center=b.position;
 const obstacles=combineBounds(solids,[player]);
 for(const spec of specs){
 const b=next.get(spec.id)!,bound=cached.get(spec.id)!,half=bound.half,settings=spec.settings;
 const other=specs.filter(s=>s.id!==spec.id);
 // Contact-driven horizontal force; player remains a kinematic controller.
 if(overlaps(b.position,half,{center:[player.center[0]+push[0]*dt,player.center[1],player.center[2]+push[2]*dt],half:player.half})){
 for(const axis of [0,2] as const){if(push[axis]*(b.position[axis]-player.center[axis])>0)b.velocity[axis]=Math.max(-20,Math.min(20,b.velocity[axis]+push[axis]*dt*12/settings.mass));}
 }
 b.velocity[1]=Math.max(-40,b.velocity[1]-gravity*(settings.gravityScale??1)*dt);
 if(spec.angularShape?.pinAnchor&&settings.angular?.pin&&b.angular){
  const body:InertialBody={mass:settings.mass,position:b.position,velocity:b.velocity,angular:b.angular,inverseInertia:spec.angularShape.inverseInertia};
  const {hingeLocal,hingeWorld}=spec.angularShape;
  if(hingeLocal&&hingeWorld){
   const {motor,limits}=settings.angular;
   if(motor){
    if('speed' in motor)driveWorldHinge(body,hingeWorld,motor.speed,motor.maxTorque,dt);
    else{
     const alternate=motor.counterTarget;
     const target=alternate&&logic&&matchesCounter(logic,alternate.condition)?alternate.targetDegrees:motor.targetDegrees;
     driveWorldHingeAngle(body,spec.angularShape.initial.orientation,hingeWorld,motor,target,limits,dt);
    }
   }
   // Alternate coupled point and angular constraints. Existing ball pins retain their original solver.
   for(let pass=0;pass<6;pass++){solveWorldPointPin(body,settings.angular.pin,spec.angularShape.pinAnchor,dt);solveWorldHinge(body,hingeLocal,hingeWorld,dt);if(settings.angular.limits)limitWorldHinge(body,spec.angularShape.initial.orientation,hingeWorld,settings.angular.limits,dt);}
  }else solveWorldPointPin(body,settings.angular.pin,spec.angularShape.pinAnchor,dt);
 }
 let grounded=false;
 for(const axis of [0,2,1] as const){
 const delta=b.velocity[axis]*dt;const sphere=spec.angularShape?.sphere;
 const moved=moveAxis(b.position,half,axis,delta,sphere?[player]:obstacles);
 let target=moved.position,hit=moved.hit,contact:BodySpec|undefined,staticNormal:Vec3|undefined;
 if(sphere){const sweep=sweepSphereBounds(b.position,half[0],axis,delta,solids);if(sweep.hit&&(!hit||(delta>0?sweep.position<target:sweep.position>target))){target=sweep.position;hit=true;staticNormal=sweep.normal;}}
 // Pick the nearest swept contact; a static collider wins exact ties.
 if(delta!==0)for(const candidate of other){const peer=next.get(candidate.id)!;const sweep=spec.angularShape?.sphere&&candidate.angularShape?.sphere?sweepSphereAxis(b.position,peer.position,half[0]+candidate.angularShape.half[0],axis,delta):moveAxis(b.position,half,axis,delta,[cached.get(candidate.id)!]);if(sweep.hit&&(delta>0?sweep.position<target:sweep.position>target)){target=sweep.position;hit=true;contact=candidate;staticNormal=undefined;}}
 if(axis===1&&delta<0){
 let surface=-Infinity;
 for(const floor of floors)if(overlaps(b.position,half,floor,[0,2])&&floor.center[1]+floor.half[1]+half[1]<=b.position[1]+.0001)surface=Math.max(surface,floor.center[1]+floor.half[1]);
 for(const t of terrains){const h=t.height(b.position[0],b.position[2]);if(h!==null&&h+half[1]<=b.position[1]+.0001)surface=Math.max(surface,h);}
 const top=surface+half[1];if(Number.isFinite(top)&&target<top&&b.position[1]>=top-.0001){target=top;hit=true;contact=undefined;staticNormal=undefined;}
 grounded=hit;
 }
 if(axis!==1){const candidate=[...b.position] as Vec3;candidate[axis]=target;for(const t of terrains){const h=t.height(candidate[0],candidate[2]);if(h!==null&&candidate[1]-half[1]<h-.001){target=b.position[axis];hit=true;contact=undefined;staticNormal=undefined;break;}}}
 b.position[axis]=target;
 if(hit){
 if(b.angular||(contact&&next.get(contact.id)?.angular)){
  const direction=Math.sign(delta),normal=[0,0,0] as Vec3,ra=[0,0,0] as Vec3,rb=[0,0,0] as Vec3;
  normal[axis]=-direction;ra[axis]=direction*half[axis];
  const inertial=(s:BodySpec,state:BodyState):InertialBody=>({mass:s.settings.mass,position:state.position,velocity:state.velocity,angular:state.angular,inverseInertia:s.angularShape?.inverseInertia});
  if(contact){
   const peer=next.get(contact.id)!,peerHalf=cached.get(contact.id)!.half;
   if(spec.angularShape?.sphere&&contact.angularShape?.sphere){
    const n=sphereContactNormal(b.position,peer.position);
    for(const k of [0,1,2] as const){normal[k]=n[k];ra[k]=-n[k]*half[0];rb[k]=n[k]*peerHalf[0];}
   }else{
    rb[axis]=-direction*peerHalf[axis];
    for(const k of [0,1,2] as const)if(k!==axis){const middle=(Math.max(b.position[k]-half[k],peer.position[k]-peerHalf[k])+Math.min(b.position[k]+half[k],peer.position[k]+peerHalf[k]))/2;ra[k]=middle-b.position[k];rb[k]=middle-peer.position[k];}
   }
   solveAngularContact(inertial(spec,b),inertial(contact,peer),ra,rb,normal,Math.min(settings.restitution,contact.settings.restitution),Math.min(settings.friction,contact.settings.friction)/20);
  }else{
  if(staticNormal)for(const k of [0,1,2] as const){normal[k]=staticNormal[k];ra[k]=-staticNormal[k]*half[0];}
  solveAngularContact(inertial(spec,b),null,ra,rb,normal,settings.restitution,settings.friction/20);
 }
 }else if(contact){
  // Equal and opposite normal impulses conserve linear momentum. Only approaching pairs collide.
  const peer=next.get(contact.id)!,direction=Math.sign(delta),closing=(b.velocity[axis]-peer.velocity[axis])*direction;
  if(closing>0){
   const invA=1/settings.mass,invB=1/contact.settings.mass,denom=invA+invB,restitution=closing<.15?0:Math.min(settings.restitution,contact.settings.restitution);
   const impulse=(1+restitution)*closing/denom;b.velocity[axis]-=direction*impulse*invA;peer.velocity[axis]+=direction*impulse*invB;
   // Coulomb-bounded tangential impulse. Existing ground damping remains separate.
   const tangents=([0,1,2] as const).filter(k=>k!==axis),relative=tangents.map(k=>b.velocity[k]-peer.velocity[k]),speed=Math.hypot(...relative);
   const friction=Math.min(settings.friction,contact.settings.friction)/20,limit=Math.min(speed/denom,friction*impulse);
   if(speed>1e-9&&limit>0)for(let i=0;i<tangents.length;i++){const k=tangents[i],j=limit*relative[i]/speed;b.velocity[k]-=j*invA;peer.velocity[k]+=j*invB;}
  }
 }else{b.velocity[axis]=-b.velocity[axis]*settings.restitution;if(Math.abs(b.velocity[axis])<.15)b.velocity[axis]=0;}
 }
 }
 if(grounded&&!b.angular){const factor=Math.max(0,1-settings.friction*dt);b.velocity[0]*=factor;b.velocity[2]*=factor;}
 if(b.angular&&spec.angularShape&&settings.angular){
  // A contact applied after the joint solve can add outward spin. Apply the stop
  // again before accepting the angular step, without bypassing collision checks.
  if(settings.angular.limits&&spec.angularShape.hingeWorld)limitWorldHinge({mass:settings.mass,position:b.position,velocity:b.velocity,angular:b.angular,inverseInertia:spec.angularShape.inverseInertia},spec.angularShape.initial.orientation,spec.angularShape.hingeWorld,settings.angular.limits,dt);
  // Bound extreme impulses from tiny inertia and keep a finite normalized orientation.
  const speed=Math.hypot(...b.angular.angularVelocity);if(speed>80)b.angular.angularVelocity=b.angular.angularVelocity.map(v=>v*80/speed) as Vec3;
  const rotated=integrateAngular(b.angular,dt,settings.angular.damping,spec.angularShape.inverseInertia),newHalf=spec.angularShape.sphere?spec.angularShape.half:rotatedHalf(rotated.orientation,spec.angularShape.half);
  const candidates='query' in solids?solids.query(b.position,newHalf,0,0):solids;
  const blocked=!spec.angularShape.sphere&&(candidates.some(o=>overlaps(b.position,newHalf,o))||overlaps(b.position,newHalf,player)||other.some(s=>overlaps(b.position,newHalf,cached.get(s.id)!))||floors.some(f=>overlaps(b.position,newHalf,f,[0,2])&&b.position[1]-newHalf[1]<f.center[1]+f.half[1]-1e-6)||terrains.some(t=>{const h=t.height(b.position[0],b.position[2]);return h!==null&&b.position[1]-newHalf[1]<h-1e-6;}));
  if(blocked)b.angular.angularVelocity=[0,0,0];else{const finalSpeed=Math.hypot(...rotated.angularVelocity);if(finalSpeed>80)rotated.angularVelocity=rotated.angularVelocity.map(v=>v*80/finalSpeed) as Vec3;b.angular=rotated;bound.half=newHalf;}
 }
 if(b.position[1]<fallLimit){b.position=[...spec.bounds.center];b.velocity=[...settings.velocity];if(spec.angularShape)b.angular=structuredClone(spec.angularShape.initial);bound.center=b.position;bound.half=bodyBounds(spec,b).half;}
 }
 settleRestingStacks(specs,next,cached,floors,terrains,gravity,dt);
 return next;
}

/** Remove only substep-sized downward drift after all sequential body contacts.
 * A later body in authored order may transfer a small impulse into a body whose
 * floor contact was already processed. Resolve settled supports bottom-up so
 * stable stacks do not keep carrying that one-step gravity velocity. Angular
 * bodies qualify only with no world pin and negligible angular velocity. */
function settleRestingStacks(specs:readonly BodySpec[],states:Map<string,BodyState>,cached:ReadonlyMap<string,Bounds>,floors:readonly Bounds[],terrains:readonly Surface[],gravity:number,dt:number){
 const tolerance=Math.max(.02,Math.abs(gravity*dt)*1.01),contactEpsilon=.002;
 const movable=specs.filter(spec=>{
  if(!spec.angularShape)return true;
  const state=states.get(spec.id)!;
  return !spec.angularShape.pinAnchor&&Math.hypot(...(state.angular?.angularVelocity??[0,0,0]))<=1e-6;
 }).map(spec=>({spec,state:states.get(spec.id)!,bound:cached.get(spec.id)!})).sort((a,b)=>a.state.position[1]-b.state.position[1]);
 for(const {state,bound} of movable){
  if(state.velocity[1]>=0||state.velocity[1]<-tolerance)continue;
  const bottom=state.position[1]-bound.half[1];
  const grounded=floors.some(f=>overlaps(state.position,bound.half,f,[0,2])&&Math.abs(bottom-(f.center[1]+f.half[1]))<=contactEpsilon)
   ||terrains.some(t=>{const h=t.height(state.position[0],state.position[2]);return h!==null&&Math.abs(bottom-h)<=contactEpsilon;});
  if(grounded)state.velocity[1]=0;
 }
 for(let i=0;i<movable.length;i++){
  const upper=movable[i];
  if(upper.state.velocity[1]>=0||upper.state.velocity[1]<-tolerance)continue;
  const bottom=upper.state.position[1]-upper.bound.half[1];
  for(let j=i-1;j>=0;j--){
   const lower=movable[j];
   if(Math.abs(bottom-(lower.state.position[1]+lower.bound.half[1]))>contactEpsilon)continue;
   if(Math.abs(upper.state.position[0]-lower.state.position[0])>=upper.bound.half[0]+lower.bound.half[0]-contactEpsilon
    ||Math.abs(upper.state.position[2]-lower.state.position[2])>=upper.bound.half[2]+lower.bound.half[2]-contactEpsilon)continue;
   if(upper.state.velocity[1]<lower.state.velocity[1])upper.state.velocity[1]=lower.state.velocity[1];
   break;
  }
 }
}
