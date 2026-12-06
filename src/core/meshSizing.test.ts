import {expect,it} from 'vitest';
import {fitMeshLongestSide,meshSurfaceDimensions} from './meshOperations';
import type {MeshData} from './mesh';
it('fits referenced dimensions around the same local center and preserves triangle order',()=>{
 const mesh:MeshData={vertices:[[1,1,0],[5,1,0],[1,3,0],[31,81,50]],triangles:[[0,1,2]]};
 const snapshot=structuredClone(mesh);
 const fitted=fitMeshLongestSide(mesh,8);
 expect(meshSurfaceDimensions(fitted)).toEqual({center:[3,2,0],size:[8,4,0]});
 expect(fitted.triangles).toEqual(mesh.triangles);expect(mesh).toEqual(snapshot);
 expect(fitMeshLongestSide(mesh,4)).toBe(mesh);
});
it('rejects collapsed or out-of-bound geometry before committing',()=>{
 const collapsed:MeshData={vertices:[[0,0,0],[0,0,0],[0,0,0]],triangles:[[0,1,2]]};
 const edge:MeshData={...collapsed,vertices:[[998,0,0],[999,0,0],[998,1,0]]};
 expect(()=>fitMeshLongestSide(collapsed,2)).toThrow('no measurable');
 expect(()=>fitMeshLongestSide(edge,10)).toThrow('coordinate limit');
 for(const length of [0,1001,NaN,Infinity])expect(()=>fitMeshLongestSide(edge,length)).toThrow('Choose a longest side');
});
