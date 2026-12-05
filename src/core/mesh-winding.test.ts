import {expect,it} from 'vitest';
import {orientMeshFaces} from './meshOperations';
import type {MeshData} from './mesh';

const sheet:MeshData={vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[2,0,0],[3,0,0],[2,1,0]],triangles:[[0,1,2],[0,3,2],[4,6,5]]};
it('repairs mixed winding and keeps separate components, coordinates and order',()=>{
 const before=JSON.stringify(sheet);
 const fixed=orientMeshFaces(sheet);
 expect(fixed).toEqual({...sheet,triangles:[[0,1,2],[0,2,3],[4,6,5]]});
 expect(JSON.stringify(sheet)).toBe(before);
 expect(orientMeshFaces(fixed)).toBe(fixed);
});
it('rejects duplicate, degenerate and more-than-two-face edges',()=>{
 expect(()=>orientMeshFaces({...sheet,triangles:[...sheet.triangles,[2,1,0]]})).toThrow('duplicate');
 expect(()=>orientMeshFaces({...sheet,triangles:[[0,1,4]]})).toThrow('degenerate');
 expect(()=>orientMeshFaces({...sheet,triangles:[...sheet.triangles,[0,2,6]]})).toThrow('more than two faces');
});
it('rejects a topological Möbius strip with contradictory orientation',()=>{
 const twist:MeshData={vertices:[[0,0,0],[0,1,0],[1,0,0],[1,1,0],[2,0,0],[2,1,0]],triangles:[[0,1,2],[1,3,2],[2,3,4],[3,5,4],[4,5,1],[5,0,1]]};
 expect(()=>orientMeshFaces(twist)).toThrow('cannot be made consistent');
});
