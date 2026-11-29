import type {Vec3} from '../core/project';
import type {Axis} from './collision';
const EPS=1e-6;
export function spherePenetration(a:Vec3,b:Vec3,radius:number):{normal:Vec3;depth:number}|null{
 const d=a.map((v,i)=>v-b[i]) as Vec3,length=Math.hypot(...d),depth=radius-length;
 if(depth<=EPS)return null;
 return {normal:length>EPS?d.map(v=>v/length) as Vec3:[-1,0,0],depth};
}
/** Exact sphere-pair narrow phase for one axis of the existing sequential sweep.
 * The other sphere is held at its current position; this is not a simultaneous
 * continuous collision detector for all moving objects. */
export function sweepSphereAxis(a:Vec3,b:Vec3,radius:number,axis:Axis,delta:number):{position:number;hit:boolean}{
 const end=a[axis]+delta;
 let transverse=0;for(let k=0;k<3;k++)if(k!==axis)transverse+=(a[k]-b[k])**2;
 if(transverse>=radius*radius||delta===0)return {position:end,hit:false};
 const extent=Math.sqrt(Math.max(0,radius*radius-transverse)),near=b[axis]-extent,far=b[axis]+extent;
 if(delta>0&&a[axis]<=near+EPS&&end>near+EPS)return {position:Math.max(a[axis],near),hit:true};
 if(delta<0&&a[axis]>=far-EPS&&end<far-EPS)return {position:Math.min(a[axis],far),hit:true};
 return {position:end,hit:false};
}
export function sphereContactNormal(a:Vec3,b:Vec3):Vec3{
 const d=a.map((v,i)=>v-b[i]) as Vec3,length=Math.hypot(...d);
 return length>EPS?d.map(v=>v/length) as Vec3:[-1,0,0];
}
