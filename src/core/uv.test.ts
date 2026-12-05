import {expect,it} from 'vitest';
import {cubeMesh} from './mesh';
import {entity,parseProject,type Project} from './project';
import {instantiatePrefab,savePrefab,updatePrefab} from './prefabs';
import {defaultUvTransform,projectUV,readUvTransform,type UvTransform} from './uv';

const placement:UvTransform={scaleU:2,scaleV:.5,offsetU:.25,offsetV:-.125,rotation:90};

it('preserves legacy projection and adjusts corners around the center before offset',()=>{
 const cube=cubeMesh();
 for(const mode of ['auto','xy','xz','yz'] as const)expect(projectUV(cube,mode,defaultUvTransform)).toEqual(projectUV(cube,mode));
 expect(projectUV(cube,'xy',placement).slice(0,6)).toEqual([[1,-.625],[1,1.375],[.5,1.375],[1,-.625],[.5,1.375],[.5,-.625]]);
 const corners=[180,270].map(rotation=>projectUV(cube,'xy',readUvTransform({...placement,rotation}))[0]);
 expect(corners).toEqual([[1.75,.625],[.5,1.375]]);
});

it('validates persisted placement without coercion and rejects it on non-mesh objects',()=>{
 const mesh=entity('mesh'),read=(e:unknown)=>parseProject(JSON.stringify({version:1,name:'UV test',entities:[e]})).entities[0];
 expect(read(mesh).uvTransform).toBeUndefined();
 expect(read({...mesh,uvTransform:placement}).uvTransform).toEqual(placement);
 for(const extra of [{scaleU:'2'},{scaleV:0},{scaleU:16.01},{offsetU:4.01},{offsetV:NaN},{rotation:45},{rotation:'90'}]){
  expect(()=>read({...mesh,uvTransform:{...placement,...extra}})).toThrow('Invalid mesh UV placement');
 }
 expect(()=>read({...entity('box'),uvTransform:placement})).toThrow('UV placement requires custom mesh geometry');
});

it('propagates placement and its reset to linked prefabs, not independent copies',()=>{
 const source=entity('mesh'),project:Project=savePrefab({version:1,name:'UV test',entities:[source]},source), prefab=project.prefabs![0];
 const linked=instantiatePrefab(prefab,true),copy=instantiatePrefab(prefab,false);
 project.entities.push(linked,copy);
 const updated=updatePrefab(project,prefab.id,{...source,uvTransform:placement});
 expect(updated.prefabs![0].source.uvTransform).toEqual(placement);
 expect(updated.entities.find(e=>e.id===linked.id)).toMatchObject({uvTransform:placement,position:linked.position});
 expect(updated.entities.find(e=>e.id===copy.id)?.uvTransform).toBeUndefined();
 expect(updatePrefab(updated,prefab.id,source).entities.find(e=>e.id===linked.id)?.uvTransform).toBeUndefined();
});

it('mirrors projected axes after scale and rotation but before offsets, without changing legacy data',()=>{
 const cube=cubeMesh();
 const read=(extra:Record<string,unknown>)=>readUvTransform({...placement,...extra});
 expect(read({flipU:false,flipV:false})).toEqual(placement);
 for(const extra of [{flipU:'true'},{flipV:1},{flipU:null}])expect(()=>read(extra)).toThrow('Invalid mesh UV placement');
 expect(projectUV(cube,'xy',read({flipU:true}))[0]).toEqual([.5,-.625]);
 expect(projectUV(cube,'xy',read({flipV:true}))[0]).toEqual([1,1.375]);
 expect(projectUV(cube,'xy',read({flipU:true,flipV:true}))[0]).toEqual([.5,1.375]);
});
