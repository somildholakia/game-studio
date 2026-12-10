import {duplicateEntity,parseProject,type Entity,type Project} from './project';
import {validateAssets,type ModelAsset} from './assets';
import {orderedScenes} from './scenes';
export type Prefab={id:string;name:string;source:Entity};
export function savePrefab(p:Project,e:Entity):Project {
 const source=structuredClone(e);delete source.prefabId;source.role=source.role==='player'?'decoration':source.role;
 return {...p,prefabs:[...(p.prefabs??[]),{id:crypto.randomUUID(),name:e.name.slice(0,200),source}]};
}
export function renamePrefab(p:Project,id:string,draft:string):Project {
 const name=draft.trim();
 if(!name||name.length>200)throw Error('Enter a prefab name of 1–200 characters.');
 const prefab=p.prefabs?.find(item=>item.id===id);
 if(!prefab)throw Error('Prefab not found.');
 if(prefab.name===name)return p;
 return {...p,prefabs:p.prefabs!.map(item=>item.id===id?{...item,name}:item)};
}
export function duplicatePrefab(p:Project,id:string):Project&{prefabs:Prefab[]} {
 const prefabs=p.prefabs??[];
 const original=prefabs.find(f=>f.id===id);
 if(!original)throw Error('Prefab not found.');
 if(prefabs.length>=1000)throw Error('Prefab limit reached.');
 const suffix=' (copy)';
 const name=original.name.slice(0,200-suffix.length)+suffix;
 const copy={id:crypto.randomUUID(),name,source:structuredClone(original.source)};
 // Reuse the normal project budgets (including embedded texture/shader references).
 const next={...p,prefabs:[...prefabs,copy]};
 parseProject(JSON.stringify(next));
 return next;
}
export function instantiatePrefab(prefab:Prefab,linked=false):Entity {
 const instance=duplicateEntity(prefab.source);instance.name=prefab.name;if(linked)instance.prefabId=prefab.id;return instance;
}
export function addModel(p:Project,asset:ModelAsset):Project{
 const existing=(p.assets??[]).find(a=>a.id===asset.id);
 if(existing&&existing.data!==asset.data)throw Error('Model identity conflict');
 return existing?p:{...p,assets:validateAssets([...(p.assets??[]),asset])};
}
export function removeModel(p:Project,id:string):Project {
 if(p.entities.some(e=>e.assetId===id)||p.levels?.some(l=>l.entities.some(e=>e.assetId===id))||p.prefabs?.some(f=>f.source.assetId===id))throw Error('Remove all scene and prefab references first.');
 return {...p,assets:(p.assets??[]).filter(a=>a.id!==id)};
}

type UsageLevel={id:string;name:string;count:number;order:number;firstObjectId:string};
export function indexPrefabUsage(project:Project):Map<string,{total:number;levels:UsageLevel[]}>{
 const usage=new Map<string,{total:number;levels:UsageLevel[]}>();
 for(const [levelIndex,level] of orderedScenes(project).entries()){
  const counts=new Map<string,{count:number;firstObjectId:string}>();
  for(const object of level.entities){
   const id=object.prefabId;
   if(!id)continue;
   const previous=counts.get(id);
   if(previous)previous.count++;
   else counts.set(id,{count:1,firstObjectId:object.id});
  }
  for(const [id,use] of counts){
   const entry=usage.get(id)??{total:0,levels:[]};
   entry.total+=use.count;entry.levels.push({id:level.id,name:level.name,order:levelIndex+1,...use});usage.set(id,entry);
  }
 }
 return usage;
}
export function indexModelUsage(project:Project):Map<string,{levels:UsageLevel[];prefabs:{id:string;name:string}[]}>{
 const usage=new Map<string,{levels:UsageLevel[];prefabs:{id:string;name:string}[]}>();
 function entry(id:string){
  let found=usage.get(id);if(!found){found={levels:[],prefabs:[]};usage.set(id,found);}return found;
 }
 for(const [index,level] of orderedScenes(project).entries()){
  const counts=new Map<string,{count:number;firstObjectId:string}>();
  for(const entity of level.entities)if(entity.assetId){
   const previous=counts.get(entity.assetId);
   if(previous)previous.count++;
   else counts.set(entity.assetId,{count:1,firstObjectId:entity.id});
  }
  for(const [id,use] of counts)entry(id).levels.push({id:level.id,name:level.name,order:index+1,...use});
 }
 for(const prefab of project.prefabs??[])if(prefab.source.assetId)entry(prefab.source.assetId).prefabs.push({id:prefab.id,name:prefab.name});
 return usage;
}
export function countInstances(p:Project,id:string):number{return [...p.entities,...(p.levels??[]).flatMap(l=>l.entities)].filter(e=>e.prefabId===id).length;}
// Appearance propagation leaves each scene object's name, transform and gameplay data intact.
function withPrefabAppearance(e:Entity,source:Entity):Entity{return {...e,color:source.color,material:structuredClone(source.material),shader:structuredClone(source.shader),character:structuredClone(source.character),rig:structuredClone(source.rig),mesh:structuredClone(source.mesh),meshModifiers:structuredClone(source.meshModifiers),uvProjection:source.uvProjection,uvTransform:structuredClone(source.uvTransform),smoothNormals:source.smoothNormals,creaseDegrees:source.creaseDegrees,terrain:structuredClone(source.terrain),assetId:source.assetId};}
export function linkExistingPrefab(p:Project,prefabId:string,entityId:string):Project{
 const prefab=p.prefabs?.find(f=>f.id===prefabId);
 const current=p.entities.find(e=>e.id===entityId);
 if(!prefab||!current||current.kind!==prefab.source.kind)throw Error('Select a compatible object and prefab.');
 if(current.prefabId)throw Error('Detach the existing prefab link first.');
 const linked={...withPrefabAppearance(current,prefab.source),prefabId};
 return parseProject(JSON.stringify({...p,entities:p.entities.map(e=>e.id===entityId?linked:e)}));
}
export function updatePrefab(p:Project,id:string,selected:Entity):Project{
 const old=p.prefabs?.find(f=>f.id===id);if(!old||selected.kind!==old.source.kind)throw Error('Select an object of the same kind as the prefab');
 const source=structuredClone(selected);delete source.prefabId;if(source.role==='player')source.role='decoration';
 const apply=(e:Entity):Entity=>e.prefabId!==id?e:withPrefabAppearance(e,source);
 return parseProject(JSON.stringify({...p,prefabs:p.prefabs!.map(f=>f.id===id?{...f,source}:f),entities:p.entities.map(apply),levels:p.levels?.map(l=>({...l,entities:l.entities.map(apply)}))}));
}
export function detachPrefab(e:Entity):Entity{const next={...e};delete next.prefabId;return next;}
export function removePrefab(p:Project,id:string):Project{
 const detach=(e:Entity)=>e.prefabId===id?detachPrefab(e):e;
 return {...p,prefabs:(p.prefabs??[]).filter(f=>f.id!==id),entities:p.entities.map(detach),levels:p.levels?.map(l=>({...l,entities:l.entities.map(detach)}))};
}
