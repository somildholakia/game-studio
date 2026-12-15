import type {MeshData} from './mesh';
import type {Vec3} from './project';

function unit(n:Vec3):Vec3{const length=Math.hypot(...n);return length>1e-9?n.map(x=>x/length) as Vec3:[0,0,0];}
function faceArea(mesh:MeshData,face:MeshData['triangles'][number]):Vec3{
 // Babylon's clockwise, left-handed front faces use the negative cross product.
 const [a,b,c]=face.map(i=>mesh.vertices[i]);const u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j]);
 return [u[2]*v[1]-u[1]*v[2],u[0]*v[2]-u[2]*v[0],u[1]*v[0]-u[0]*v[1]];
}
const add=(a:Vec3,b:Vec3)=>{for(let i=0;i<3;i++)a[i]+=b[i];};
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** Equal normals are computed on authored indices, before the renderer splits
 * corners at UV seams. Omitting a crease angle preserves legacy smoothing. */
export function cornerNormals(mesh:MeshData,smooth=false,creaseDegrees?:number):Vec3[]{
 const area=mesh.triangles.map(face=>faceArea(mesh,face)),normals=area.map(unit);
 if(!smooth)return normals.flatMap(n=>[n,n,n]);
 if(creaseDegrees!==undefined)return creaseNormals(mesh,area,normals,creaseDegrees);
 const sums:Vec3[]=mesh.vertices.map(()=>[0,0,0]);
 mesh.triangles.forEach((face,i)=>{for(const vertex of face)add(sums[vertex],area[i]);});
 const averaged=sums.map(unit);
 return mesh.triangles.flatMap((face,i)=>face.map(j=>dot(averaged[j],averaged[j])>0?averaged[j]:normals[i]));
}

/** Form a separate smoothing fan for each connected group of corners at a
 * vertex. Join only across consistently wound two-face edges. The graph is
 * bounded to three uses per triangle, with path-compressed union by rank. */
function creaseNormals(mesh:MeshData,areas:Vec3[],normals:Vec3[],degrees:number):Vec3[]{
 const size=mesh.triangles.length*3,parent=Int32Array.from({length:size},(_,i)=>i),rank=new Uint8Array(size);
 function root(i:number){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
 function join(i:number,j:number){
  let a=root(i),b=root(j);if(a===b)return;
  if(rank[a]<rank[b])[a,b]=[b,a];
  parent[b]=a;if(rank[a]===rank[b])rank[a]++;
 }
 type Use={face:number;lo:number;hi:number;forward:boolean};
 const edges=new Map<number,Use[]>(),vertices=mesh.vertices.length;
 mesh.triangles.forEach((tri,face)=>{
  for(let i=0;i<3;i++){
   const j=(i+1)%3,a=tri[i],b=tri[j],forward=a<b;
   const key=(forward?a:b)*vertices+(forward?b:a);
   let edge=edges.get(key);if(!edge){edge=[];edges.set(key,edge);}
   if(edge.length<3)edge.push({face,lo:face*3+(forward?i:j),hi:face*3+(forward?j:i),forward});
  }
 });
 const minimumDot=Math.cos(degrees*Math.PI/180);
 for(const edge of edges.values()){
  if(edge.length!==2)continue;
  const [a,b]=edge,na=normals[a.face],nb=normals[b.face];
  if(a.forward===b.forward||dot(na,na)===0||dot(nb,nb)===0||dot(na,nb)+1e-10<minimumDot)continue;
  join(a.lo,b.lo);join(a.hi,b.hi);
 }
 const sums:Vec3[]=Array.from({length:size},()=>[0,0,0]);
 for(let i=0;i<size;i++)add(sums[root(i)],areas[Math.floor(i/3)]);
 const averaged=sums.map(unit);
 return Array.from(parent,(_,i)=>{const n=averaged[root(i)];return dot(n,n)>0?n:normals[Math.floor(i/3)];});
}
