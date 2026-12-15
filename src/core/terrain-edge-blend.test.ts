import {expect,it} from 'vitest';
import {entity} from './project';
import {bakeTerrainMesh,compileTerrain,defaultTerrain,makeTerrain,readTerrain,terrainGeometry} from './terrain';

it('fades all edges to base height without changing the center or legacy hills',()=>{
 const original={...defaultTerrain,resolution:8,amplitude:1.5};
 const initial=makeTerrain(original);const blended={...original,edgeBlend:25};
 const {n,heights}=makeTerrain(blended);
 expect(makeTerrain({...original,edgeBlend:0})).toEqual(initial);
 expect(readTerrain({...original,edgeBlend:0})).toEqual(original);
 const index=(x:number,z:number)=>z*(n+1)+x;
 for(let i=0;i<=n;i++){
  for(const [x,z] of [[i,0],[0,i],[i,n],[n,i]])expect(heights[index(x,z)]).toBe(0);
 }
 expect(heights[index(4,4)]).toBe(initial.heights[index(4,4)]);
 expect(heights[index(1,4)]).toBeCloseTo(initial.heights[index(1,4)]*.5,7);
 const mesh=bakeTerrainMesh(blended);
 expect(mesh.vertices.flat()).toEqual(terrainGeometry(blended).positions);
 const placed={...entity('terrain'),position:[12,3,-2] as [number,number,number],scale:[2,4,1] as [number,number,number],terrain:blended};
 const surface=compileTerrain(placed);
 expect(surface.height(0,-2)).toBe(3);
 expect(surface.height(24,4)).toBe(3);
 expect(surface.height(12,-2)).toBe(3+4*heights[index(4,4)]);
 expect(surface.height(24.01,4)).toBeNull();
 for(const edgeBlend of [-1,51,.1,NaN,'25',null])expect(()=>readTerrain({...original,edgeBlend})).toThrow('Invalid terrain edge blend');
});
