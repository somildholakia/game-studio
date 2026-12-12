import {useEffect,useRef,useState} from 'react';
import {listProjects,saveProjectCopy,openProjectCopy,archiveProjectCopy,deleteProjectCopy,renameProjectCopy,type SavedProject} from '../core/persistence';
import {initialProject,type Project} from '../core/project';
import {downloadProjectJson} from './projectDownload';
export function ProjectPanel({project,onOpen,canOpen,disabled,refreshRevision=0}:{project:Project;onOpen:(p:Project)=>void;canOpen:(base:Project)=>boolean;disabled:boolean;refreshRevision?:number}){
 const [entries,setEntries]=useState<SavedProject[]>([]);const [name,setName]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const [rename,setRename]=useState<{id:string;name:string}|null>(null);
 const panel=useRef<HTMLFieldSetElement>(null),renameInput=useRef<HTMLInputElement>(null),focusRename=useRef<string|null>(null),renameButtons=useRef(new Map<string,HTMLButtonElement>());
 const copying=useRef(false),focusDuplicate=useRef<string|null>(null),labels=useRef(new Map<string,HTMLSpanElement>());
 const exporting=useRef(false),[downloading,setDownloading]=useState(false);
 const renameId=rename?.id;
 useEffect(()=>{if(renameId)renameInput.current?.focus();},[renameId]);
 useEffect(()=>{
  if(disabled||busy||renameId||!focusRename.current)return;
  const target=renameButtons.current.get(focusRename.current)??panel.current;
  focusRename.current=null;
  target?.focus({preventScroll:true});
 },[disabled,busy,renameId]);
 useEffect(()=>{
  if(disabled||busy||!focusDuplicate.current)return;
  const target=labels.current.get(focusDuplicate.current)??panel.current;
  focusDuplicate.current=null;
  target?.focus({preventScroll:true});
 },[disabled,busy,entries]);
 async function duplicate(entry:SavedProject){
  if(disabled||busy||copying.current)return;
  copying.current=true;
  await operation(async()=>{
   const saved=await openProjectCopy(entry.id);
   const existing=new Set((await listProjects()).map(row=>row.name));
   let number=1,label:string;
   do{
    const suffix=number===1?' (copy)':' (copy '+number+')';
    let base=entry.name.slice(0,200-suffix.length).trimEnd();
    if(/[\uD800-\uDBFF]$/.test(base))base=base.slice(0,-1);
    label=base+suffix;number++;
   }while(existing.has(label));
   focusDuplicate.current=(await archiveProjectCopy(saved,label)).id;
  });
  copying.current=false;
 }
 function closeRename(id:string){focusRename.current=id;setRename(null);}
 useEffect(()=>{let live=true;void listProjects().then(rows=>{if(live)setEntries(rows);}).catch(()=>{if(live)setError('Project library unavailable.');});return()=>{live=false;};},[refreshRevision]);
 async function operation(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();setEntries(await listProjects());}catch(e){setError(String(e));}finally{setBusy(false);}}
 const opening=useRef(false);
 async function openCopy(entry:SavedProject){
  if(disabled||busy||opening.current||!canOpen(project))return;
  opening.current=true;
  try{
   await operation(async()=>{
    const saved=await openProjectCopy(entry.id);
    function assertWorkspace(){
     if(!canOpen(project))throw Error('Workspace changed while reading the saved copy. Your current work is unchanged. Open the saved copy again to retry.');
    }
    assertWorkspace();
    if(window.confirm('Open this saved copy in the active workspace?')){
     assertWorkspace();
     onOpen(saved);
    }
   });
  }finally{opening.current=false;}
 }
 async function downloadCopy(entry:SavedProject){
  if(disabled||busy||exporting.current)return;
  exporting.current=true;setDownloading(true);setError('');
  try{
   const saved=await openProjectCopy(entry.id);
   const label=entry.name.normalize('NFKC').replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,80)||'saved-copy';
   downloadProjectJson(saved,label+'.game-studio.json');
  }catch(error){setError(String(error));}
  finally{exporting.current=false;setDownloading(false);}
 }
 return <fieldset ref={panel} tabIndex={-1} disabled={disabled||busy}><legend>Project library</legend><p className="hint">Save named copies independently from the active autosaved workspace.</p>
 <label>Project name<input value={name} placeholder={project.name} maxLength={200} onChange={e=>setName(e.target.value)}/></label>
 <button onClick={()=>void operation(async()=>{await saveProjectCopy(project,name.trim()||project.name);setName('');})}>Save project copy</button>
 <button onClick={()=>{if(window.confirm('Start a new workspace? Save a copy of the current project first if needed.'))onOpen(initialProject());}}>New project</button>
 {entries.map(entry=><div className="asset-item" key={entry.id}><span tabIndex={-1} ref={node=>{if(node)labels.current.set(entry.id,node);else labels.current.delete(entry.id);}}>{entry.name}</span><button type="button" onClick={()=>void openCopy(entry)}>Open</button><button type="button" aria-label={'Download saved copy '+entry.name+' as JSON'} aria-disabled={downloading} onClick={()=>void downloadCopy(entry)}>Download JSON</button><button type="button" aria-label={'Duplicate saved copy '+entry.name} onClick={()=>void duplicate(entry)}>Duplicate</button><button onClick={()=>void operation(async()=>{if(window.confirm('Replace this saved copy with the current project?'))await saveProjectCopy(project,entry.name,entry.id);})}>Update</button><button type="button" ref={button=>{if(button)renameButtons.current.set(entry.id,button);else renameButtons.current.delete(entry.id);}} aria-label={'Rename saved copy '+entry.name} onClick={()=>{setError('');setRename({id:entry.id,name:entry.name});}}>Rename</button>{rename?.id===entry.id&&<form onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeRename(entry.id);}}} onSubmit={e=>{
  e.preventDefault();
  if(!rename.name.trim()||rename.name.trim()===entry.name)return;
  void operation(async()=>{await renameProjectCopy(entry.id,rename.name);closeRename(entry.id);});
 }}>
  <label>New library label<input ref={renameInput} maxLength={200} required value={rename.name} onChange={e=>setRename({id:entry.id,name:e.target.value})}/></label>
  <p className="hint">Only this library label changes. The saved game title and open workspace stay the same.</p>
  <button type="submit" disabled={!rename.name.trim()||rename.name.trim()===entry.name}>Save library label</button>
  <button type="button" onClick={()=>closeRename(entry.id)}>Cancel rename</button>
 </form>}<button onClick={()=>void operation(async()=>{if(window.confirm('Delete this saved copy?'))await deleteProjectCopy(entry.id);})}>Delete</button></div>)}
 {error&&<p role="alert">{error}</p>}</fieldset>;
}
