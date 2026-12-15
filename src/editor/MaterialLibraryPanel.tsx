import {useEffect,useRef,useState} from 'react';
import type {Entity} from '../core/project';
import {downloadJson} from './projectDownload';
import {applyMaterial,builtInMaterials,captureMaterial,decodePortableMaterialPreset,duplicateMaterialPreset,MAX_MATERIAL_PRESETS,MAX_PORTABLE_MATERIAL_BYTES,portableMaterialPreset,readMaterialLibrary,renameMaterialPreset,updateMaterialPreset,type MaterialPreset} from '../core/materialLibrary';
export function MaterialLibraryPanel({entity,presets,onApply,onChange,onError}:{entity:Entity;presets:MaterialPreset[];onApply:(e:Entity)=>void;onChange:(p:MaterialPreset[])=>void;onError:(message:string)=>void}){
 const [name,setName]=useState('');
 const nameInput=useRef<HTMLInputElement>(null),presetRows=useRef(new Map<string,HTMLDivElement>());
 const [pendingPreset,setPendingPreset]=useState<MaterialPreset|null>(null),[transferError,setTransferError]=useState(''),[importBusy,setImportBusy]=useState(false);
 const transferInput=useRef<HTMLInputElement>(null),importing=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function inspectPreset(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||importing.current)return;
  importing.current=true;setImportBusy(true);setPendingPreset(null);setTransferError('');
  try{
   if(file.size>MAX_PORTABLE_MATERIAL_BYTES)throw Error('Material preset file exceeds 4 KiB');
   const preset=decodePortableMaterialPreset(new Uint8Array(await file.arrayBuffer()));
   if(alive.current)setPendingPreset(preset);
  }catch(error){if(alive.current)setTransferError(error instanceof Error?error.message:String(error));}
  finally{importing.current=false;if(alive.current)setImportBusy(false);}
 }
 function addPreset(){
  if(!pendingPreset||importing.current)return;
  try{
   const next=readMaterialLibrary([...presets,pendingPreset]);
   transferButton.current?.focus({preventScroll:true});
   onChange(next);setPendingPreset(null);setTransferError('');
  }catch(error){setTransferError(error instanceof Error?error.message:String(error));}
 }
 const transferButton=useRef<HTMLButtonElement>(null);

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
 function deletePreset(preset:MaterialPreset,trigger:HTMLButtonElement){
  const index=presets.indexOf(preset);
  if(index<0)return;
  if(document.activeElement===trigger){
   const neighbor=presets[index+1]??presets[index-1];
   const target=(neighbor&&presetRows.current.get(neighbor.name))||nameInput.current;
   target?.focus();
  }
  onChange(presets.filter(x=>x!==preset));
 }
 const safe=(f:()=>void)=>{try{f();}catch(e){onError(e instanceof Error?e.message:String(e));}};
 return <fieldset disabled={entity.kind==='model'}><legend>Material library</legend>
 <p className="hint">Apply a built-in or saved material to this object. Copies are independent; edits do not change the library.</p>
 <div className="tools">{builtInMaterials.map(p=><button key={p.name} onClick={()=>safe(()=>onApply(applyMaterial(entity,p)))}>Apply {p.name}</button>)}</div>
 <label>Preset name<input ref={nameInput} maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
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
 <details><summary>Transfer a material preset</summary>
  <button ref={transferButton} type="button" aria-disabled={importBusy} aria-busy={importBusy} onClick={()=>{if(!importing.current)transferInput.current?.click();}}>Inspect material preset JSON</button>
  <input ref={transferInput} hidden type="file" accept=".json,application/json" disabled={importBusy} onChange={e=>void inspectPreset(e.currentTarget)}/>
  <p aria-live="polite" aria-atomic="true">{importBusy?'Reading material preset…':pendingPreset?'Validated preset: '+pendingPreset.name:''}</p>
  {pendingPreset&&<button type="button" onClick={addPreset}>Add validated preset</button>}
  <p className="hint">Adds one saved preset without painting an object or replacing another saved name.</p>
  {transferError&&<p role="alert">{transferError}</p>}
 </details>
 {presets.map(p=><div key={p.name} className="tools material-preset-row" role="group" aria-label={'Saved material '+p.name} tabIndex={-1} ref={node=>{if(node)presetRows.current.set(p.name,node);else presetRows.current.delete(p.name);}}><button onClick={()=>safe(()=>onApply(applyMaterial(entity,p)))}>Apply saved {p.name}</button><button type="button" onClick={()=>safe(()=>downloadJson(portableMaterialPreset(p),'game-studio-material-preset.json'))}>Download saved {p.name}</button><button type="button" onClick={e=>deletePreset(p,e.currentTarget)}>Delete saved {p.name}</button></div>)}
 </fieldset>;
}
