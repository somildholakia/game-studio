import {useMemo,useRef,useState} from 'react';
import {decodeAsset,importGlb,validateGlb,type ModelAsset} from '../core/assets';
import {instantiatePrefab,removeModel,savePrefab,renamePrefab,duplicatePrefab,indexModelUsage,indexPrefabUsage,updatePrefab,removePrefab,detachPrefab,linkExistingPrefab} from '../core/prefabs';
import {entity,type Entity,type Project} from '../core/project';
type Props={project:Project;selected?:Entity;disabled:boolean;onChange:(project:Project)=>void;onSelect:(id:string)=>void;onInspectObject:(levelId:string,objectId:string)=>void;onImport:(asset:ModelAsset)=>void;onError:(message:string)=>void};
export function AssetPanel({project,selected,disabled,onChange,onSelect,onInspectObject,onImport,onError}:Props){
 const [busy,setBusy]=useState(false),[inspected,setInspected]=useState<string|null>(null);
 const [inspectedModel,setInspectedModel]=useState<string|null>(null);
 const [linkChoice,setLinkChoice]=useState<{object:string;prefab:string}|null>(null);
 const [renameChoice,setRenameChoice]=useState(''),[renameDraft,setRenameDraft]=useState('');
 const renameSource=project.prefabs?.find(item=>item.id===renameChoice);
 const canRename=!!renameSource&&!!renameDraft.trim()&&renameDraft.trim()!==renameSource.name;
 const renameField=useRef<HTMLInputElement>(null);
 const prefabPanel=useRef<HTMLFieldSetElement>(null);
 const modelInput=useRef<HTMLInputElement>(null),importing=useRef(false);
 const latestProject=useRef(project);latestProject.current=project;
 const compatible=selected&&!selected.prefabId?(project.prefabs??[]).filter(f=>f.source.kind===selected.kind):[];
 const chosen=linkChoice&&linkChoice.object===selected?.id?compatible.find(f=>f.id===linkChoice.prefab):undefined;
 const usage=useMemo(()=>indexPrefabUsage(project),[project]);
 const modelUsage=useMemo(()=>indexModelUsage(project),[project]);
 function insert(e:Entity){if(project.entities.length>=10000){onError('Scene entity limit reached');return;}onChange({...project,entities:[...project.entities,e]});onSelect(e.id);}
 async function readModel(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||disabled||importing.current)return;
  const openedFrom=latestProject.current;
  const active=()=>modelInput.current===input;
  const workspaceChanged=()=>latestProject.current!==openedFrom;
  const changedMessage='Workspace changed while reading the GLB. No model was added. Choose the file again to import it here.';
  importing.current=true;setBusy(true);
  try{
   const asset=await importGlb(file);
   if(!active())return;
   if(workspaceChanged()){onError(changedMessage);return;}
   onImport(asset);
  }catch(error){if(active())onError(workspaceChanged()?changedMessage:String(error));}
  finally{importing.current=false;if(active())setBusy(false);}
 }
 function downloadModel(asset:ModelAsset){
  try{
   const bytes=decodeAsset(asset.data);validateGlb(bytes);
   // Report the contained GLB, never an import path or an alternate extension.
   const stem=(asset.name.split(/[\\/]/).at(-1)??'').replace(/\.glb$/i,'')
    .replace(/[^a-zA-Z0-9 _.-]/g,'_').trim().replace(/ +/g,'_').slice(0,120).replace(/[. ]+$/g,'')||'model';
   const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
   try{const link=document.createElement('a');link.href=url;link.download=stem+'.glb';link.click();}
   finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch(error){onError(error instanceof Error?error.message:String(error));}
 }
 return <section className="asset-panel" aria-label="Asset library"><h2>Asset library</h2>
 <fieldset disabled={disabled}><legend>3D models</legend>
 <button type="button" aria-label="Import GLB" aria-busy={busy} aria-disabled={busy} onClick={()=>{if(!importing.current)modelInput.current?.click();}}>{busy?'Importing…':'Import GLB'}</button>
 <input ref={modelInput} hidden type="file" accept=".glb" disabled={busy} onChange={e=>void readModel(e.currentTarget)}/>
 <p className="hint">Embedded, uncompressed GLB · 2 MiB per file.</p>
 {(project.assets??[]).map(a=>{
  const uses=modelUsage.get(a.id),isOpen=inspectedModel===a.id;
  return <div className="asset-item" key={a.id}>
   <span>{a.name}</span><button disabled={busy} onClick={()=>insert({...entity('model'),name:a.name,assetId:a.id})}>Place</button>
   <button type="button" disabled={busy} aria-label={'Download original GLB for '+a.name} onClick={()=>downloadModel(a)}>Download GLB</button>
   {uses&&<button type="button" disabled={busy} aria-expanded={isOpen} onClick={()=>setInspectedModel(isOpen?null:a.id)}>{isOpen?'Hide':'Show'} usage for {a.name}</button>}
   <button aria-label={'Remove '+a.name} disabled={busy||!!uses} onClick={()=>{try{onChange(removeModel(project,a.id));}catch(err){onError(String(err));}}}>Remove</button>
   {uses&&isOpen&&<><p className="hint">This model cannot be removed while any object or prefab uses it.</p>
    <ul aria-label={'Model usage for '+a.name}>
     {uses.levels.map(level=><li key={'level:'+level.id}>{level.name}{level.id===(project.sceneId??'main')?' (current)':''}: {level.count} {level.count===1?'object':'objects'} <button type="button" disabled={busy}
      aria-label={'Inspect first model instance in level '+level.order+': '+level.name}
      onClick={()=>onInspectObject(level.id,level.firstObjectId)}>Inspect object</button></li>)}
     {uses.prefabs.map(prefab=><li key={'prefab:'+prefab.id}>Prefab: {prefab.name}</li>)}
    </ul></>}
  </div>;
 })}</fieldset>
 <fieldset ref={prefabPanel} tabIndex={-1} disabled={disabled}><legend>Reusable prefabs</legend><button disabled={!selected||(project.prefabs?.length??0)>=1000} onClick={()=>{if(selected)onChange(savePrefab(project,selected));}}>Save selected as prefab</button>
 <p className="hint">Place a snapshot or linked copy. Update a prefab explicitly to propagate appearance across levels; local transforms and roles stay unchanged.</p>
 {selected&&compatible.length>0&&<details><summary>Link existing object</summary>
  <label>Prefab for selected object<select value={chosen?.id??''} onChange={e=>setLinkChoice({object:selected.id,prefab:e.target.value})}>
   <option value="">Choose a compatible prefab</option>{compatible.map((f,i)=><option key={f.id} value={f.id}>{f.name} · prefab {i+1}</option>)}
  </select></label>
  <p className="hint">Apply prefab appearance to {selected.name} and link future updates. Its name, placement and gameplay setup stay unchanged.</p>
  <button type="button" disabled={!chosen} onClick={()=>{if(chosen)try{
   const next=linkExistingPrefab(project,chosen.id,selected.id);prefabPanel.current?.focus({preventScroll:true});setLinkChoice(null);onChange(next);
  }catch(error){onError(error instanceof Error?error.message:String(error));}}}>Apply appearance and link object</button>
 </details>}
 {!!project.prefabs?.length&&<details><summary>Rename saved prefab</summary>
  <label>Prefab to rename<select value={renameSource?.id??''} onChange={e=>{setRenameChoice(e.target.value);setRenameDraft('');}}>
   <option value="">Choose a prefab</option>{project.prefabs.map((item,index)=><option key={item.id} value={item.id}>{item.name} · prefab {index+1}</option>)}
  </select></label>
  {renameSource&&<><label>New prefab name<input ref={renameField} maxLength={200} value={renameDraft} onChange={e=>setRenameDraft(e.target.value)}/></label>
   <button type="button" disabled={!canRename} onClick={()=>{if(!canRename)return;try{
    const next=renamePrefab(project,renameSource.id,renameDraft);
    renameField.current?.focus({preventScroll:true});setRenameDraft('');onChange(next);
   }catch(error){onError(error instanceof Error?error.message:String(error));}}}>Apply prefab name</button>
  </>}
  <p className="hint">Changes the library label and names of future placements. Existing objects keep their names and links.</p>
 </details>}
 {(project.prefabs??[]).map(f=>{
  const entry=usage.get(f.id),total=entry?.total??0,levels=entry?.levels.length??0,isOpen=inspected===f.id;
  const impact=total===0?'no linked instances':`${total} linked ${total===1?'instance':'instances'} across ${levels} ${levels===1?'level':'levels'}`;
  return <div className="asset-item" key={f.id}><span>{f.name} · {total} linked</span><button onClick={()=>insert(instantiatePrefab(f))}>Place</button><button onClick={()=>insert(instantiatePrefab(f,true))}>Place linked</button>
  {entry&&<button type="button" aria-expanded={isOpen} onClick={()=>setInspected(isOpen?null:f.id)}>{isOpen?'Hide':'Show'} linked levels for {f.name}</button>}
  <button disabled={!selected||selected.kind!==f.source.kind} onClick={()=>{if(selected&&confirm(`Update this prefab? Appearance will change for ${impact}. Independent copies are unchanged.`))try{onChange(updatePrefab(project,f.id,selected));}catch(e){onError(String(e));}}}>Update from selected</button>
  <button type="button" disabled={(project.prefabs?.length??0)>=1000} aria-label={'Duplicate prefab '+f.name}
   onClick={()=>{try{onChange(duplicatePrefab(project,f.id));}catch(err){onError(err instanceof Error?err.message:String(err));}}}>Duplicate</button>
  <button aria-label={'Remove prefab '+f.name} onClick={()=>{if(confirm(`Remove prefab? This detaches ${impact}. Existing objects remain in their levels.`)){const next=removePrefab(project,f.id);prefabPanel.current?.focus({preventScroll:true});onChange(next);}}}>Remove</button>
  {entry&&isOpen&&<ul aria-label={'Linked levels for '+f.name}>{entry.levels.map(level=><li key={level.id}>{level.name}{level.id===(project.sceneId??'main')?' (current)':''}: {level.count} linked {level.count===1?'instance':'instances'} <button type="button"
  aria-label={'Inspect first linked prefab in level '+level.order+': '+level.name}
  onClick={()=>onInspectObject(level.id,level.firstObjectId)}>Inspect object</button></li>)}</ul>}
  </div>;
 })}{selected?.prefabId&&<button onClick={()=>onChange({...project,entities:project.entities.map(e=>e.id===selected.id?detachPrefab(e):e)})}>Detach selected instance</button>}</fieldset></section>;
}
