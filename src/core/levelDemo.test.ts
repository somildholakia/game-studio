import {expect,it} from 'vitest';
import {entity,parseProject,type Project} from './project';
import {currentLevelDemo} from './levelDemo';
import {meshToGlb} from './glbExport';
import {campaign} from './scenes';

it('keeps the current playable level and its GLBs without packaging inactive or editor-only data',()=>{
 const asset=(digit:string,name:string)=>({
  id:'sha256:'+digit.repeat(64),name,format:'glb' as const,
  data:btoa(String.fromCharCode(...meshToGlb(entity('mesh')))),
 });
 const current=asset('a','current.glb'),earlier=asset('b','earlier.glb'),unused=asset('c','library.glb');
 const model={...entity('model'),name:'Active model',assetId:current.id,prefabId:'model-prefab'};
 const p:Project={
  version:1,name:'Private campaign',sceneId:'b',sceneName:'Public level',sceneOrder:['a','b'],
  entities:[{...entity('box'),role:'player'},model],
  levels:[{id:'a',name:'Private earlier level',entities:[{...entity('model'),assetId:earlier.id}]}],
  assets:[earlier,current,unused],prefabs:[{id:'model-prefab',name:'Private prefab',source:{...entity('model'),assetId:unused.id}}],
 };
 const before=JSON.stringify(p);
 expect(()=>campaign(p)).toThrow('Add a player to Private earlier level');
 const demo=currentLevelDemo(p);
 expect(demo).toMatchObject({name:'Public level',sceneId:'b',sceneName:'Public level',assets:[current]});
 expect(demo.levels).toBeUndefined();
 expect(demo.sceneOrder).toBeUndefined();
 expect(demo.prefabs).toBeUndefined();
 expect(demo.materialPresets).toBeUndefined();
 expect(demo.entities[1]).toMatchObject({name:'Active model',assetId:current.id});
 expect(demo.entities[1].prefabId).toBeUndefined();
 expect(campaign(parseProject(JSON.stringify(demo)))).toHaveLength(1);
 expect(JSON.stringify(p)).toBe(before);
});
