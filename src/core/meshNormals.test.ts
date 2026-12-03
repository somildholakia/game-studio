import {describe,it,expect} from 'vitest';
import {cornerNormals} from './meshNormals';
import {cubeMesh,type MeshData} from './mesh';
import {entity,initialProject,parseProject} from './project';
import {instantiatePrefab,savePrefab,updatePrefab} from './prefabs';
describe('mesh normals',()=>{
 it('uses consistent clockwise face normals and smooth shared corners',()=>{
 const m=cubeMesh(),flat=cornerNormals(m),smooth=cornerNormals(m,true);
 expect(flat[0].map(x=>x||0)).toEqual([0,0,-1]);expect(smooth).toHaveLength(36);
 expect(smooth[0]).toEqual(smooth[3]);expect(smooth[0][0]).toBeLessThan(0);
 expect(smooth.every(n=>Math.abs(Math.hypot(...n)-1)<1e-8)).toBe(true);
 });
 it('keeps degenerate normals finite',()=>{const m={vertices:[[0,0,0],[1,0,0],[2,0,0]],triangles:[[0,1,2]]} as import('./mesh').MeshData;expect(cornerNormals(m,true)).toEqual([[0,0,0],[0,0,0],[0,0,0]]);});
});


it('preserves cube corners, joins coplanar seams and blends an allowed shallow fold',()=>{
 const cube=cubeMesh(),flat=cornerNormals(cube),creased=cornerNormals(cube,true,60);
 expect(creased.map(n=>n.map(v=>v||0))).toEqual(flat.map(n=>n.map(v=>v||0)));
 const shallow:MeshData={vertices:[[0,0,0],[1,0,0],[0,1,0],[0,-Math.sqrt(3),1]],triangles:[[0,1,2],[1,0,3]]};
 const smooth=cornerNormals(shallow,true,35),hard=cornerNormals(shallow,true,25);
 expect(smooth[0]).toEqual(smooth[4]);expect(smooth[0][1]).toBeCloseTo(-1/Math.hypot(1,1+Math.sqrt(3)));
 expect(hard[0]).not.toEqual(hard[4]);expect(hard[0]).toEqual(cornerNormals(shallow)[0]);
 expect(cornerNormals(shallow,false,180)).toEqual(cornerNormals(shallow,false));
});

it('does not smooth through disconnected, non-manifold or incorrectly wound edges',()=>{
 const near:MeshData={vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,0,1]],triangles:[[0,1,2],[0,3,4]]};
 expect(cornerNormals(near,true,180)).toEqual(cornerNormals(near));
 const bad:MeshData={...near,triangles:[[0,1,2],[0,1,3]]};
 expect(cornerNormals(bad,true,180)).toEqual(cornerNormals(bad));
 const nonManifold:MeshData={...near,triangles:[[0,1,2],[1,0,3],[0,1,4]]};
 expect(cornerNormals(nonManifold,true,180)).toEqual(cornerNormals(nonManifold));
 const degenerate:MeshData={vertices:[[0,0,0],[1,0,0],[2,0,0],[0,1,0]],triangles:[[0,1,2],[1,0,3]]};
 expect(cornerNormals(degenerate,true,180)).toEqual(cornerNormals(degenerate));
});

it('validates smoothing angle on mesh imports and propagates it through linked prefab updates',()=>{
 const source={...entity('mesh'),smoothNormals:true,creaseDegrees:33.5},base={...initialProject(),entities:[source]};
 expect(parseProject(JSON.stringify(base)).entities[0].creaseDegrees).toBe(33.5);
 const copied=savePrefab(base,source),prefab=copied.prefabs![0],linked=instantiatePrefab(prefab,true);
 const updated=updatePrefab({...copied,entities:[source,linked]},prefab.id,{...source,creaseDegrees:45});
 expect(parseProject(JSON.stringify(updated)).entities[1].creaseDegrees).toBe(45);
 for(const angle of [-1,181,'45',null]){
  expect(()=>parseProject(JSON.stringify({...base,entities:[{...source,creaseDegrees:angle}]}))).toThrow('Invalid mesh smoothing angle');
 }
 expect(()=>parseProject(JSON.stringify({...base,entities:[{...entity('box'),creaseDegrees:45}]}))).toThrow('Invalid mesh smoothing angle');
 const legacy=entity('mesh');expect(parseProject(JSON.stringify({...base,entities:[legacy]})).entities[0].creaseDegrees).toBeUndefined();
});
