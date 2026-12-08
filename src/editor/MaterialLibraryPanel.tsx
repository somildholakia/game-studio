import {useRef,useState} from 'react';
import type {Entity} from '../core/project';
import {applyMaterial,builtInMaterials,captureMaterial,duplicateMaterialPreset,MAX_MATERIAL_PRESETS,readMaterialLibrary,renameMaterialPreset,updateMaterialPreset,type MaterialPreset} from '../core/materialLibrary';
export function MaterialLibraryPanel({entity,presets,onApply,onChange,onError}:{entity:Entity;presets:MaterialPreset[];onApply:(e:Entity)=>void;onChange:(p:MaterialPreset[])=>void;onError:(message:string)=>void}){
 const [name,setName]=useState('');
 const [selected,setSelected]=useState(''),[draft,setDraft]=useState(''),[renameError,setRenameError]=useState('');
 const [updateName,setUpdateName]=useState('');
 const [copySource,setCopySource]=useState(''),[copyName,setCopyName]=useState(''),[copyError,setCopyError]=useState('');
 const copyInput=useRef<HTMLInputElement>(null);
 const original=presets.find(p=>p.name===copySource)??presets[0];
 function duplicate(){
  if(!original||!copyName.trim()||presets.length>=MAX_MATERIAL_PRESETS)return;
  try{
   const next=duplicateMaterialPreset(presets,original.name,copyName);
   copyInput.current?.focus({preventScroll:true});
   onChange(next);setCopyName('');setCopyError('');
  }catch(error){setCopyError(error instanceof Error?error.message:String(error));}
 }
 const updateSource=presets.find(p=>p.name===updateName)??presets[0];
 const renameInput=useRef<HTMLInputElement>(null);
 const source=presets.find(p=>p.name===selected)??presets[0];
 function rename(){
  if(!source)return;
  try{
   const next=renameMaterialPreset(presets,source.name,draft);
   if(next===presets)return;
   renameInput.current?.focus({preventScroll:true});
   onChange(next);setSelected(draft.trim());setDraft('');setRenameError('');
  }catch(error){setRenameError(error instanceof Error?error.message:String(error));}
 }
 const safe=(f:()=>void)=>{try{f();}catch(e){onError(e instanceof Error?e.message:String(e));}};
 return <fieldset disabled={entity.kind==='model'}><legend>Material library</legend>
 <p className="hint">Apply a built-in or saved material to this object. Copies are independent; edits do not change the library.</p>
 <div className="tools">{builtInMaterials.map(p=><button key={p.name} onClick={()=>safe(()=>onApply(applyMaterial(entity,p)))}>Apply {p.name}</button>)}</div>
 <label>Preset name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
 <button disabled={!name.trim()||presets.length>=MAX_MATERIAL_PRESETS||!!entity.material?.imageTexture||!!entity.shader} onClick={()=>safe(()=>{onChange(readMaterialLibrary([...presets,captureMaterial(name,entity)]));setName('');})}>Save current material</button>
 {entity.shader&&<p className="hint">Restore PBR before saving a preset. Applying a saved material replaces the graph.</p>}{entity.material?.imageTexture&&<p className="hint">Image textures are not supported in saved material presets.</p>}
 <p>{presets.length} / {MAX_MATERIAL_PRESETS} saved materials</p>
 {source&&<details><summary>Rename a saved preset</summary>
  <label>Saved preset to rename<select value={source.name} onChange={e=>{setSelected(e.target.value);setDraft('');setRenameError('');}}>
   {presets.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}
  </select></label>
  <label>New preset name<input ref={renameInput} maxLength={80} value={draft} onChange={e=>{setDraft(e.target.value);setRenameError('');}}/></label>
  <button type="button" disabled={!draft.trim()||draft.trim()===source.name} onClick={rename}>Rename preset</button>
  <p className="hint">Only the saved preset name changes. Materials already applied to objects stay the same.</p>
  {renameError&&<p role="alert">{renameError}</p>}
 </details>}
 {original&&<details><summary>Duplicate a saved preset</summary>
  <label>Saved preset to copy<select value={original.name} onChange={e=>{setCopySource(e.target.value);setCopyError('');}}>
   {presets.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}
  </select></label>
  <label>New copy name<input ref={copyInput} maxLength={80} value={copyName} onChange={e=>{setCopyName(e.target.value);setCopyError('');}}/></label>
  <button type="button" disabled={!copyName.trim()||presets.length>=MAX_MATERIAL_PRESETS} onClick={duplicate}>Duplicate preset</button>
  <p className="hint">{presets.length>=MAX_MATERIAL_PRESETS?'The library is full.':'Creates a separate preset. Objects and the original preset stay unchanged.'}</p>
  {copyError&&<p role="alert">{copyError}</p>}
 </details>}
 {updateSource&&<details><summary>Update a saved preset</summary>
  <label>Saved preset to update<select value={updateSource.name} onChange={e=>setUpdateName(e.target.value)}>
   {presets.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}
  </select></label>
  <button type="button" disabled={!!entity.material?.imageTexture||!!entity.shader} onClick={()=>safe(()=>{
   const next=updateMaterialPreset(presets,updateSource.name,entity);
   if(next!==presets)onChange(next);
  })}>Update preset from this object</button>
  <p className="hint">Replaces the selected preset’s color and PBR settings, including its procedural texture. Other objects keep their current materials.</p>
 </details>}
 {presets.map(p=><div key={p.name} className="tools"><button onClick={()=>safe(()=>onApply(applyMaterial(entity,p)))}>Apply saved {p.name}</button><button onClick={()=>onChange(presets.filter(x=>x.name!==p.name))}>Delete saved {p.name}</button></div>)}
 </fieldset>;
}
