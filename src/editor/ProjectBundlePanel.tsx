import {useRef,useState} from 'react';
import type {Project} from '../core/project';
import {encodeProjectBundle,decodeProjectBundle} from '../core/projectBundle';
import {downloadProjectJson} from './projectDownload';
export function ProjectBundlePanel({project,onOpen,disabled}:{project:Project;onOpen:(p:Project)=>void;disabled:boolean}){
 const [busy,setBusy]=useState<'import'|'export'|null>(null),[error,setError]=useState(''),[incoming,setIncoming]=useState<{base:Project;project:Project}|null>(null);const loading=useRef(false),fileInput=useRef<HTMLInputElement>(null);
 const supported=typeof CompressionStream!=='undefined'&&typeof DecompressionStream!=='undefined'&&!!globalThis.crypto?.subtle;
 function downloadValidatedBackup(){
  if(!incoming||disabled||loading.current)return;
  setError('');
  try{downloadProjectJson(incoming.project,'validated-backup.game-studio.json');}
  catch{setError('Could not download the validated backup. Your workspace is unchanged.');}
 }
 async function operation(kind:'import'|'export',fn:()=>Promise<void>){if(disabled||!supported||loading.current)return;loading.current=true;setBusy(kind);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{loading.current=false;setBusy(null);}}
 function inspectFile(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||disabled||!supported||loading.current)return;
  setIncoming(null);
  void operation('import',async()=>{
   if(file.size>8_000_048)throw Error('Compressed project exceeds size limit');
   setIncoming({base:project,project:await decodeProjectBundle(new Uint8Array(await file.arrayBuffer()))});
  });
 }
 return <fieldset disabled={disabled||!supported}><legend>Compressed project backup</legend><p className="hint">Portable gzip bundle with bounded decompression and SHA-256 integrity checking. Existing plain JSON exports still work.</p>
 {!supported&&<p>Compressed backups require browser compression and secure context support.</p>}
 <button type="button" aria-disabled={!!busy} aria-busy={busy==='export'} onClick={()=>void operation('export',async()=>{const bytes=await encodeProjectBundle(project),url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download='project.gstudio';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})}>Export compressed project</button>
 <button type="button" aria-disabled={!!busy} aria-busy={busy==='import'} onClick={()=>{if(!loading.current)fileInput.current?.click();}}>Import compressed project</button>
 <input ref={fileInput} hidden type="file" disabled={!!busy} accept=".gstudio" onChange={e=>inspectFile(e.currentTarget)}/>
 <p aria-live="polite" aria-atomic="true">{busy==='import'?'Verifying compressed backup…':incoming?'Validated backup: '+incoming.project.name+' · '+incoming.project.entities.length+' active objects':''}</p>
 {incoming&&<><button type="button" aria-disabled={!!busy} onClick={downloadValidatedBackup}>Download validated backup JSON</button><button disabled={!!busy||incoming.base!==project} onClick={()=>{onOpen(incoming.project);setIncoming(null);}}>Open validated backup</button>{incoming.base!==project&&<p>Workspace changed; import again before opening.</p>}</>}{error&&<p role="alert">{error}</p>}</fieldset>;
}
