import {useRef,useState} from 'react';import {createPack,readPack,installPack,type Pack} from '../core/packs';import type {Project} from '../core/project';
export function PackPanel({project,onChange,disabled}:{project:Project;onChange:(p:Project)=>void;disabled:boolean}){
 const [name,setName]=useState(''),[review,setReview]=useState<{id:number;pack:Pack}|null>(null),[reading,setReading]=useState(false),[error,setError]=useState('');
 const generation=useRef(0),fileInput=useRef<HTMLInputElement>(null),importButton=useRef<HTMLButtonElement>(null);
 const pack=review?.pack;
 async function inspect(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||disabled)return;
  const id=++generation.current;
  setReview(null);setError('');setReading(true);
  try{
   if(file.size>8_000_000)throw Error('Pack exceeds 8 MB');
   const raw=await file.text();
   if(generation.current!==id)return;
   setReview({id,pack:readPack(raw)});
  }catch(err){if(generation.current===id)setError(String(err));}
  finally{if(generation.current===id)setReading(false);}
 }
 function cancel(){
  ++generation.current;
  setReview(null);setReading(false);setError('');
  importButton.current?.focus({preventScroll:true});
 }
 function install(){
  if(disabled||!review||review.id!==generation.current)return;
  try{onChange(installPack(project,review.pack));cancel();}catch(err){setError(String(err));}
 }
 function exportPack(){try{const value=createPack(project,name.trim()||project.name+' library');const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='library.game-studio-pack.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setError('');}catch(e){setError(String(e));}}
 return <fieldset disabled={disabled}><legend>Extension packs</legend><p className="hint">Share reusable prefabs and gameplay rules. Only rules that apply to any matching object are exported; level-specific event object references are excluded. Packs contain data only and cannot run JavaScript.</p>
 <label>Pack name<input maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label><button onClick={exportPack}>Export reusable pack</button>
 <button ref={importButton} type="button" onClick={()=>fileInput.current?.click()}>Import extension pack</button>
 <input ref={fileInput} type="file" hidden accept=".json,application/json" onChange={e=>void inspect(e.currentTarget)}/>
 <p aria-live="polite" aria-atomic="true">{reading?'Reading extension pack…':pack?'Extension pack ready to review.':''}</p>
 {reading&&<button type="button" onClick={cancel}>Cancel pack inspection</button>}
 {pack&&<div><strong>{pack.name}</strong><p>{pack.prefabs.length} prefabs · {pack.assets.length} models · {pack.rules.length} gameplay rules</p><p>Rules may change score or game completion. They will be appended to the active project's rules.</p><button type="button" onClick={install}>Install as one undoable edit</button><button type="button" onClick={cancel}>Cancel</button></div>}
 {error&&<p role="alert">{error}</p>}</fieldset>;
}
