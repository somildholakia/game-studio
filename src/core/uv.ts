import type {MeshData} from './mesh';
import type {Vec3} from './project';
export type UV=[number,number];
export type Projection='auto'|'xy'|'xz'|'yz';
export const uvTurns=[0,90,180,270] as const;
export type UvTransform={scaleU:number;scaleV:number;offsetU:number;offsetV:number;rotation:typeof uvTurns[number];flipU?:boolean;flipV?:boolean};
export const defaultUvTransform:Readonly<UvTransform>={scaleU:1,scaleV:1,offsetU:0,offsetV:0,rotation:0};
export const uvTransformBounds={scale:[0.25,16],offset:[-4,4]} as const;
export function readUvTransform(raw:unknown):UvTransform{
 const t=raw as UvTransform;
 const within=(n:unknown,[min,max]:readonly [number,number])=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 if(!t||!within(t.scaleU,uvTransformBounds.scale)||!within(t.scaleV,uvTransformBounds.scale)||
    !within(t.offsetU,uvTransformBounds.offset)||!within(t.offsetV,uvTransformBounds.offset)||!uvTurns.includes(t.rotation)||
    (t.flipU!==undefined&&typeof t.flipU!=='boolean')||(t.flipV!==undefined&&typeof t.flipV!=='boolean'))throw Error('Invalid mesh UV placement');
 return {scaleU:t.scaleU,scaleV:t.scaleV,offsetU:t.offsetU,offsetV:t.offsetV,rotation:t.rotation,...(t.flipU?{flipU:true}:{}),...(t.flipV?{flipV:true}:{})};
}
export const projections=['auto','xy','xz','yz'] as const;
export function projectUV(mesh:MeshData,projection:Projection='auto',transform?:Readonly<UvTransform>):UV[]{
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const v of mesh.vertices)for(let i=0;i<3;i++){min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i]);}
 const norm=(v:Vec3,i:number)=>(v[i]-min[i])/Math.max(1e-8,max[i]-min[i]);
 const result:UV[]=[];
 for(const face of mesh.triangles){const [a,b,c]=face.map(i=>mesh.vertices[i]);let mode=projection;
 if(mode==='auto'){const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]);const n=[Math.abs(u[1]*v[2]-u[2]*v[1]),Math.abs(u[2]*v[0]-u[0]*v[2]),Math.abs(u[0]*v[1]-u[1]*v[0])];mode=n[0]>=n[1]&&n[0]>=n[2]?'yz':n[1]>=n[2]?'xz':'xy';}
 const axes=mode==='xy'?[0,1]:mode==='xz'?[0,2]:[2,1];
 for(const v of [a,b,c]){
  const u=norm(v,axes[0]),w=norm(v,axes[1]);
  if(!transform){result.push([u,w]);continue;}
  // Scale, rotate and mirror around the center, then shift in UV units.
  const x=(u-.5)*transform.scaleU,y=(w-.5)*transform.scaleV;
  const [s,t]=transform.rotation===90?[-y,x]:transform.rotation===180?[-x,-y]:transform.rotation===270?[y,-x]:[x,y];
  result.push([(transform.flipU?-s:s)+.5+transform.offsetU,(transform.flipV?-t:t)+.5+transform.offsetV]);
 }
 }return result;
}
