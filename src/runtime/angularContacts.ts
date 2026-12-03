import type {Vec3} from '../core/project';
export type Quaternion=[number,number,number,number];
export type AngularState={orientation:Quaternion;angularVelocity:Vec3};
export type InertialBody={mass:number;position:Vec3;velocity:Vec3;angular?:AngularState;inverseInertia?:Vec3};
export const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
export function multiplyQuaternion(a:Quaternion,b:Quaternion):Quaternion{
 const [x,y,z,w]=a,[u,v,t,s]=b;return [w*u+x*s+y*t-z*v,w*v-x*t+y*s+z*u,w*t+x*v-y*u+z*s,w*s-x*u-y*v-z*t];
}
function normalize(q:Quaternion):Quaternion{const n=Math.hypot(...q);return n>1e-12&&Number.isFinite(n)?q.map(v=>v/n) as Quaternion:[0,0,0,1];}
export function eulerQuaternion(rotation:Vec3):Quaternion{
 const [x,y,z]=rotation.map(v=>v/2);return normalize(multiplyQuaternion(multiplyQuaternion([0,Math.sin(y),0,Math.cos(y)],[Math.sin(x),0,0,Math.cos(x)]),[0,0,Math.sin(z),Math.cos(z)]));
}
export function rotate(q:Quaternion,v:Vec3):Vec3{
 const u:Vec3=[q[0],q[1],q[2]],t=scale(cross(u,v),2);return add(v,add(scale(t,q[3]),cross(u,t)));
}
export function rotatedHalf(q:Quaternion,half:Vec3):Vec3{
 const x=rotate(q,[half[0],0,0]),y=rotate(q,[0,half[1],0]),z=rotate(q,[0,0,half[2]]);return x.map((v,i)=>Math.abs(v)+Math.abs(y[i])+Math.abs(z[i])) as Vec3;
}
export function inverseInertia(mass:number,half:Vec3,sphere=false):Vec3{
 const [x,y,z]=half;const factor=sphere?1/5:1/3;
 return [y*y+z*z,x*x+z*z,x*x+y*y].map(v=>1/Math.max(1e-8,mass*factor*v)) as Vec3;
}
function tensorWorld(q:Quaternion,diagonal:Vec3,v:Vec3):Vec3{
 const local=rotate([-q[0],-q[1],-q[2],q[3]],v);
 return rotate(q,local.map((n,i)=>n*diagonal[i]) as Vec3);
}
function advanceOrientation(q:Quaternion,velocity:Vec3,dt:number):Quaternion{
 const speed=Math.hypot(...velocity),angle=speed*dt/2;
 const delta:Quaternion=speed>1e-9?[...scale(velocity,Math.sin(angle)/speed),Math.cos(angle)]:[0,0,0,1];
 return normalize(multiplyQuaternion(delta,q));
}
/** Torque-free rotation in world angular momentum coordinates, with exponential drag.
 * The explicit midpoint orientation update approximates energy conservation while
 * reconstructing velocity from the same world momentum after every step. */
export function integrateAngular(s:AngularState,dt:number,damping:number,inverse?:Vec3):AngularState{
 const drag=Math.exp(-Math.max(0,damping)*dt);
 if(!inverse){const velocity=scale(s.angularVelocity,drag);return {orientation:advanceOrientation(s.orientation,velocity,dt),angularVelocity:velocity};}
 const inertia=inverse.map(v=>1/v) as Vec3;
 const momentum=tensorWorld(s.orientation,inertia,s.angularVelocity);
 const halfMomentum=scale(momentum,Math.sqrt(drag));
 const start=tensorWorld(s.orientation,inverse,halfMomentum);
 const mid=advanceOrientation(s.orientation,start,dt/2);
 const velocity=tensorWorld(mid,inverse,halfMomentum);
 const orientation=advanceOrientation(s.orientation,velocity,dt);
 return {orientation,angularVelocity:tensorWorld(orientation,inverse,scale(momentum,drag))};
}
function worldInverse(body:InertialBody,v:Vec3):Vec3{
 if(!body.angular||!body.inverseInertia)return [0,0,0];
 const q=body.angular.orientation,local=rotate([-q[0],-q[1],-q[2],q[3]],v);
 return rotate(q,local.map((n,i)=>n*body.inverseInertia![i]) as Vec3);
}
function pointVelocity(b:InertialBody,r:Vec3):Vec3{return add(b.velocity,b.angular?cross(b.angular.angularVelocity,r):[0,0,0]);}
function effective(b:InertialBody,r:Vec3,n:Vec3){return 1/b.mass+dot(n,cross(worldInverse(b,cross(r,n)),r));}
function apply(b:InertialBody,r:Vec3,j:Vec3){
 const v=add(b.velocity,scale(j,1/b.mass));for(let i=0;i<3;i++)b.velocity[i]=v[i];
 if(b.angular)b.angular.angularVelocity=add(b.angular.angularVelocity,worldInverse(b,cross(r,j)));
}
/** Normal points from body B (or static surface) toward A. One contact point, world-space
 * angular velocity, inverse inertia, restitution and Coulomb-bounded friction. */
export function solveAngularContact(a:InertialBody,b:InertialBody|null,ra:Vec3,rb:Vec3,normal:Vec3,restitution:number,friction:number){
 const relative=()=>sub(pointVelocity(a,ra),b?pointVelocity(b,rb):[0,0,0]);
 const vn=dot(relative(),normal);if(vn>=0)return {normalImpulse:0,tangentImpulse:0};
 const denom=effective(a,ra,normal)+(b?effective(b,rb,normal):0);if(!Number.isFinite(denom)||denom<1e-9)return {normalImpulse:0,tangentImpulse:0};
 const j=-(1+(vn>-.15?0:restitution))*vn/denom;
 const normalJ=scale(normal,j);apply(a,ra,normalJ);if(b)apply(b,rb,scale(normalJ,-1));
 const v=relative(),t=sub(v,scale(normal,dot(v,normal))),speed=Math.hypot(...t);
 if(speed<1e-9||friction<=0)return {normalImpulse:j,tangentImpulse:0};
 const tangent=scale(t,1/speed),d=effective(a,ra,tangent)+(b?effective(b,rb,tangent):0);
 if(!Number.isFinite(d)||d<1e-9)return {normalImpulse:j,tangentImpulse:0};
 const jt=Math.min(speed/d,friction*j),tangentJ=scale(tangent,-jt);apply(a,ra,tangentJ);if(b)apply(b,rb,scale(tangentJ,-1));return {normalImpulse:j,tangentImpulse:jt};
}

/** Bilateral world-point pin. Unlike a unilateral contact, it can pull and push.
 * The anchor is fixed; the local offset rotates with the body. Bias corrects drift
 * through velocity rather than teleporting through collision geometry. */
export function solveWorldPointPin(body:InertialBody,local:Vec3,anchor:Vec3,dt:number){
 if(!body.angular||!body.inverseInertia||!Number.isFinite(dt)||dt<=0)return;
 const r=rotate(body.angular.orientation,local),error=sub(add(body.position,r),anchor);
 const bias=scale(error,Math.min(.2/dt,24));
 const speed=Math.hypot(...bias);const target=scale(bias,speed>10?-10/speed:-1);
 // Sequential bilateral impulses account for the complete angular effective mass.
 // A fixed iteration budget keeps even very elongated bodies bounded.
 const axes:Vec3[]=[[1,0,0],[0,1,0],[0,0,1]];
 for(let pass=0;pass<12;pass++)for(const n of axes){
  const denom=effective(body,r,n);if(!Number.isFinite(denom)||denom<1e-9)continue;
  const j=dot(sub(target,pointVelocity(body,r)),n)/denom;
  if(Number.isFinite(j))apply(body,r,scale(n,j));
 }
}

/** World hinge angular constraint: remove two transverse degrees of freedom.
 * Apply a bounded alignment bias using the world inverse inertia tensor. */
export function solveWorldHinge(body:InertialBody,local:Vec3,axis:Vec3,dt:number){
 if(!body.angular||!body.inverseInertia||!Number.isFinite(dt)||dt<=0)return;
 const current=rotate(body.angular.orientation,local),error=cross(current,axis);
 const bias=scale(error,Math.min(.2/dt,24));
 const reference:Vec3=Math.abs(axis[0])<.8?[1,0,0]:[0,1,0];
 const tangent=cross(axis,reference),u=scale(tangent,1/Math.hypot(...tangent)),v=cross(axis,u);
 for(let pass=0;pass<8;pass++)for(const n of [u,v]){
  const inverse=worldInverse(body,n),denom=dot(n,inverse);
  if(!Number.isFinite(denom)||denom<1e-9)continue;
  const impulse=dot(sub(bias,body.angular.angularVelocity),n)/denom;
  if(Number.isFinite(impulse))body.angular.angularVelocity=add(body.angular.angularVelocity,scale(inverse,impulse));
 }
}

/** Velocity motor, applying one bounded axial torque impulse per simulation step.
 * The existing coupled pin/hinge solver handles the reaction at the attachment. */
export function driveWorldHinge(body:InertialBody,axis:Vec3,speed:number,maxTorque:number,dt:number){
 if(!body.angular||!body.inverseInertia||!Number.isFinite(dt)||dt<=0||!Number.isFinite(speed)||!Number.isFinite(maxTorque)||maxTorque<=0)return;
 const inverse=worldInverse(body,axis),denom=dot(axis,inverse);if(!Number.isFinite(denom)||denom<1e-9)return;
 const maxImpulse=maxTorque*dt,desired=(speed-dot(body.angular.angularVelocity,axis))/denom;
 const impulse=Math.max(-maxImpulse,Math.min(maxImpulse,desired));
 if(Number.isFinite(impulse))body.angular.angularVelocity=add(body.angular.angularVelocity,scale(inverse,impulse));
}

// Relative twist of the current orientation about the authored unit world axis.
// atan2(sin(theta),cos(theta)) is invariant under the quaternion sign change q -> -q.
// A 180-degree swing perpendicular to the hinge has no defined twist.
export function hingeAngle(initial:Quaternion,current:Quaternion,axis:Vec3):number|null{
 const q=multiplyQuaternion(current,[-initial[0],-initial[1],-initial[2],initial[3]]);
 const along=q[0]*axis[0]+q[1]*axis[1]+q[2]*axis[2],w=q[3];
 if(!Number.isFinite(along)||!Number.isFinite(w)||w*w+along*along<1e-12)return null;
 return Math.atan2(2*w*along,w*w-along*along);
}
export type HingeLimits={minDegrees:number;maxDegrees:number};
/** An angle motor shares the velocity motor's single torque budget. The reference
 * is the authored pose; with stops the direct interior route is mandatory. */
export function driveWorldHingeAngle(body:InertialBody,initial:Quaternion,axis:Vec3,motor:{targetDegrees:number;maxSpeed:number;maxTorque:number},limits:HingeLimits|undefined,dt:number){
 if(!body.angular)return;
 const angle=hingeAngle(initial,body.angular.orientation,axis);if(angle===null)return;
 const degrees=limits?Math.max(limits.minDegrees,Math.min(limits.maxDegrees,motor.targetDegrees)):motor.targetDegrees;
 const delta=degrees*Math.PI/180-angle;
 const error=limits?delta:Math.atan2(Math.sin(delta),Math.cos(delta));
 // Slow proportionally near the target. Actual angular speed can exceed the
 // commanded limit after contacts or when the available torque cannot brake.
 const speed=Math.max(-motor.maxSpeed,Math.min(motor.maxSpeed,error*4));
 driveWorldHinge(body,axis,speed,motor.maxTorque,dt);
}
/** A frictionless hard stop. Restrict only the velocity that would cross an endpoint
 * this substep; motion back into the interval stays free. Correct existing drift
 * through a bounded bias, never by teleporting past collision geometry. */
export function limitWorldHinge(body:InertialBody,initial:Quaternion,axis:Vec3,limits:HingeLimits,dt:number){
 if(!body.angular||!body.inverseInertia||!Number.isFinite(dt)||dt<=0)return;
 const angle=hingeAngle(initial,body.angular.orientation,axis);if(angle===null)return;
 const low=(limits.minDegrees*Math.PI/180-angle)/dt,high=(limits.maxDegrees*Math.PI/180-angle)/dt;
 const omega=dot(body.angular.angularVelocity,axis);
 const target=Math.max(Math.min(6,low),Math.min(Math.max(-6,high),omega));
 if(target===omega)return;
 const inverse=worldInverse(body,axis),denom=dot(axis,inverse);
 if(!Number.isFinite(denom)||denom<1e-9)return;
 const impulse=(target-omega)/denom;
 if(Number.isFinite(impulse))body.angular.angularVelocity=add(body.angular.angularVelocity,scale(inverse,impulse));
}
