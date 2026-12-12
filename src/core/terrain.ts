import type {Entity,Vec3} from './project';
import {MAX_VERTICES,MAX_TRIANGLES,readMesh,type MeshData} from './mesh';
export type TerrainSettings={resolution:number;seed:number;amplitude:number;frequency:number;edgeBlend?:number};
export const MAX_EDGE_BLEND=50;
export const MAX_EDITABLE_TERRAIN_GRID=Math.min(Math.floor(Math.sqrt(MAX_VERTICES))-1,Math.floor(Math.sqrt(MAX_TRIANGLES/2)));
export const defaultTerrain:TerrainSettings={resolution:32,seed:42,amplitude:.7,frequency:2};
export function readTerrain(raw:unknown):TerrainSettings{
 const t=(raw??defaultTerrain) as TerrainSettings;
 if(!t||!Number.isInteger(t.resolution)||t.resolution<8||t.resolution>64||!Number.isInteger(t.seed)||Math.abs(t.seed)>1000000||typeof t.amplitude!=='number'||!Number.isFinite(t.amplitude)||t.amplitude<0||t.amplitude>5||typeof t.frequency!=='number'||!Number.isFinite(t.frequency)||t.frequency<.25||t.frequency>8)throw Error('Invalid terrain settings');
 const edgeBlend=t.edgeBlend===undefined?0:t.edgeBlend;
 if(!Number.isInteger(edgeBlend)||edgeBlend<0||edgeBlend>MAX_EDGE_BLEND)throw Error('Invalid terrain edge blend');
 return {resolution:t.resolution,seed:t.seed,amplitude:t.amplitude,frequency:t.frequency,...(edgeBlend?{edgeBlend}:{})};
}
export function validTerrainTransform(e:Pick<Entity,'rotation'|'scale'>):boolean{return e.rotation.every(n=>Math.abs(n)<1e-7)&&e.scale.every(n=>Number.isFinite(n)&&n>=.1&&n<=1000);}
export type TerrainGrid={n:number;heights:Float32Array};
const SIZE=12;
export function makeTerrain(settings:TerrainSettings):TerrainGrid{
 const {resolution:n,seed,amplitude,frequency}=settings;const heights=new Float32Array((n+1)*(n+1));
 const phase=seed*.0137,width=n*(settings.edgeBlend??0)/100;
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
 const u=x/n*frequency*Math.PI*2,v=z/n*frequency*Math.PI*2;
 const height=amplitude*(.5*Math.sin(u+phase)*Math.cos(v-phase)+.25*Math.sin(u*.53+v*.81+phase*2)+.15*Math.cos(u*1.5-v*.5+phase));
 const fraction=width>0?Math.min(1,Math.min(x,z,n-x,n-z)/width):1;
 heights[z*(n+1)+x]=fraction===0?0:height*fraction*fraction*(3-2*fraction);
 }
 return {n,heights};
}
// Same diagonal as the generated triangles: a--b / c--d, shared edge b--c.
export function localHeight(grid:TerrainGrid,x:number,z:number):number|null{
 if(Math.abs(x)>SIZE/2||Math.abs(z)>SIZE/2)return null;
 const n=grid.n,u=(x/SIZE+.5)*n,v=(z/SIZE+.5)*n;
 const i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v)),fx=u-i,fz=v-j;
 const a=grid.heights[j*(n+1)+i],b=grid.heights[j*(n+1)+i+1],c=grid.heights[(j+1)*(n+1)+i],d=grid.heights[(j+1)*(n+1)+i+1];
 return fx+fz<=1?a+(b-a)*fx+(c-a)*fz:d+(c-d)*(1-fx)+(b-d)*(1-fz);
}
export function compileTerrain(e:Entity){
 const grid=makeTerrain(readTerrain(e.terrain));const [px,py,pz]=e.position,[sx,sy,sz]=e.scale;
 return {height(x:number,z:number){const h=localHeight(grid,(x-px)/sx,(z-pz)/sz);return h===null?null:py+h*sy;}};
}
export function terrainGeometry(t:TerrainSettings){return geometryFromGrid(makeTerrain(t));}
function geometryFromGrid(grid:TerrainGrid){
 const n=grid.n;const positions:number[]=[],indices:number[]=[],uvs:number[]=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){positions.push((x/n-.5)*SIZE,grid.heights[z*(n+1)+x],(z/n-.5)*SIZE);uvs.push(x/n,z/n);}
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){const a=z*(n+1)+x,b=a+1,c=a+n+1,d=c+1;indices.push(a,b,c,b,d,c);}
 return {positions,indices,uvs};
}

export function terrainMeshFits(resolution:number):boolean{
 return (resolution+1)**2<=MAX_VERTICES&&2*resolution**2<=MAX_TRIANGLES;
}
export function bakeTerrainMesh(value:TerrainSettings|undefined,{sample=false}:{sample?:boolean}={}):MeshData{
 const t=readTerrain(value),fits=terrainMeshFits(t.resolution);
 if(!fits&&!sample)throw Error('Grid resolution exceeds the editable mesh limit');
 let grid=makeTerrain(t);
 if(!fits){
  // Resample the original triangle surface, not a regenerated lower-resolution heightfield.
  const original=grid,n=MAX_EDITABLE_TERRAIN_GRID,heights=new Float32Array((n+1)**2);
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)heights[z*(n+1)+x]=localHeight(original,(x/n-.5)*SIZE,(z/n-.5)*SIZE)!;
  grid={n,heights};
 }
 const {positions,indices}=geometryFromGrid(grid),vertices:Vec3[]=[],triangles:MeshData['triangles']=[];
 for(let i=0;i<positions.length;i+=3)vertices.push([positions[i],positions[i+1],positions[i+2]]);
 for(let i=0;i<indices.length;i+=3)triangles.push([indices[i],indices[i+1],indices[i+2]]);
 return readMesh({vertices,triangles});
}
