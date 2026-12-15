import type {Vec3} from '../core/project';
export type EditorFrame={target:Vec3;distance:number;farPlane:number};

/** Fit a padded bounding sphere in the narrower of the two perspective axes. */
export function frameEditorBounds(min:Vec3,max:Vec3,fov:number,aspect:number,defaultFar:number):EditorFrame|null{
 if(![...min,...max,fov,aspect,defaultFar].every(Number.isFinite)||fov<=0||fov>=Math.PI||aspect<=0||defaultFar<=0||min.some((lo,i)=>lo>max[i]))return null;
 const target=min.map((lo,i)=>lo+(max[i]-lo)/2) as Vec3;
 const radius=Math.hypot(...max.map((hi,i)=>(hi-min[i])/2));
 const vertical=fov/2,horizontal=Math.atan(Math.tan(vertical)*aspect);
 const distance=Math.max(1.5,radius*1.15/Math.sin(Math.min(vertical,horizontal)));
 const farPlane=Math.max(defaultFar,distance+radius*2);
 if(!target.every(Number.isFinite)||!Number.isFinite(farPlane)||farPlane>1e7)return null;
 return {target,distance,farPlane};
}
