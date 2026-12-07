import {useEffect,useRef,useState} from 'react';
import type {Project} from '../core/project';
import {archiveProjectCopy} from '../core/persistence';
import {BackupRequestError,createBackupClient,validBackupTarget,type BackupRevision} from '../runtime/backupClient';
import {downloadProjectJson} from './projectDownload';
export function CloudBackupPanel({project,onOpen,onLibraryChange,disabled}:{project:Project;onOpen:(project:Project)=>void;onLibraryChange:()=>void;disabled:boolean}){
 const [id,setId]=useState('game'),[token,setToken]=useState(''),[history,setHistory]=useState<BackupRevision[]|null>(null),[selected,setSelected]=useState(0),[review,setReview]=useState<{record:BackupRevision;project:Project;base:Project}|null>(null);
 const [busy,setBusy]=useState(false),[copying,setCopying]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const pendingWrite=useRef<BackupRevision|null>(null),copyInFlight=useRef(false);
 const request=useRef<AbortController|null>(null),alive=useRef(true),latest=useRef({project,disabled});latest.current={project,disabled};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;const active=request.current;request.current=null;active?.abort();};},[]);
 const ready=validBackupTarget(id,token);
 const reset=(forgetWrite=true)=>{if(forgetWrite)pendingWrite.current=null;setHistory(null);setReview(null);setSelected(0);setMessage('');setError('');};
 function cancel(message:string){
  const active=request.current;request.current=null;active?.abort();setBusy(false);reset(!message);if(message)setError(message);
 }
 async function operation(fn:(client:ReturnType<typeof createBackupClient>,signal:AbortSignal,beforeWrite:(record:BackupRevision)=>void)=>Promise<void>,isWrite=false){
  if(request.current||copyInFlight.current||!ready||disabled)return;
  const c=new AbortController();request.current=c;setBusy(true);setError('');setMessage('');
  if(isWrite)pendingWrite.current=null;
  // Time covers the entire operation, including streamed response and integrity verification.
  const timeout=setTimeout(()=>{if(alive.current&&request.current===c)cancel('Backup request timed out. Refresh history before retrying; a remote write may have completed.');},30000);
  try{
   await fn(createBackupClient(id,token),c.signal,record=>{if(isWrite&&request.current===c&&!c.signal.aborted)pendingWrite.current=record;});
   if(isWrite&&request.current===c&&!c.signal.aborted)pendingWrite.current=null;
  }catch(e){if(alive.current&&request.current===c&&!c.signal.aborted){
   // These are explicit rejections, not uncertain transport or receipt failures.
   if(isWrite&&e instanceof BackupRequestError&&[400,401,403,404,409,413,415,429].includes(e.status))pendingWrite.current=null;
   setError(String(e));setHistory(null);setReview(null);setSelected(0);
  }}
  finally{clearTimeout(timeout);if(request.current===c){request.current=null;if(alive.current)setBusy(false);}}
 }
 async function refreshHistory(client:ReturnType<typeof createBackupClient>,signal:AbortSignal){
  const revisions=await client.list(signal);signal.throwIfAborted();
  const expectation=pendingWrite.current;
  let focus=revisions.at(-1)?.revision??0;
  let notice=revisions.length?'Loaded '+revisions.length+(revisions.length===1?' backup revision.':' backup revisions.'):'No backup revisions yet.';
  if(expectation){
   const found=revisions.find(entry=>entry.revision===expectation.revision);
   if(!found)notice='Your previous write is not visible yet. Refresh again before retrying if the request may still be processing.';
   else if(found.sha!==expectation.sha){
    focus=found.revision;notice='Revision '+found.revision+' contains different content. Inspect it before retrying.';
    pendingWrite.current=null;
   }else{
    await client.read(found,signal);signal.throwIfAborted();
    focus=found.revision;notice='Verified the contents of your previous write at backup revision '+found.revision+'.';
    pendingWrite.current=null;
   }
  }
  setHistory(revisions);setSelected(focus);setReview(null);setMessage(notice);
 }
 async function copyVerifiedBackup(){
  if(!review||request.current||copyInFlight.current||latest.current.disabled)return;
  const {record,project:snapshot}=review,suffix=' (backup r'+record.revision+')';
  const label=(snapshot.name.trim()||'Untitled project').slice(0,200-suffix.length)+suffix;
  copyInFlight.current=true;setCopying(true);setMessage('');setError('');
  try{
   await archiveProjectCopy(snapshot,label);
   if(alive.current){onLibraryChange();setMessage('Saved backup revision '+record.revision+' in Project library. Your current workspace and cloud history are unchanged.');}
  }catch{
   if(alive.current)setError('Could not save this verified backup locally. Your current workspace and cloud history are unchanged. Check browser storage and try again.');
  }finally{copyInFlight.current=false;if(alive.current)setCopying(false);}
 }
 function downloadVerifiedBackup(){
  if(!review||request.current||copyInFlight.current||latest.current.disabled)return;
  setError('');setMessage('');
  try{downloadProjectJson(review.project,id+'-backup-r'+review.record.revision+'.game-studio.json');setMessage('Download started for verified backup revision '+review.record.revision+'.');}
  catch{setError('Could not download this verified backup. Your local project and cloud history are unchanged.');}
 }
 const head=history?.length??0,record=history?.find(r=>r.revision===selected);
 const receiptUnresolved=!!history&&!!pendingWrite.current;
 const confirmBackupWrite=(action:string)=>window.confirm(receiptUnresolved
  ?'The previous backup write may still be processing. Refresh history first if you are unsure. Attempt another write anyway? '+action
  :action);

 return <fieldset disabled={disabled}><legend>Cloud backups</legend><details><summary>Connect private backup service</summary>
 <p className="hint">Requires a configured same-origin backup service. The access token stays in this panel's memory and is never saved in the project. Inspect history before saving. Backup data is sent only after explicit confirmation.</p>
 <fieldset disabled={busy||copying} aria-label="Backup history controls">
 <label>Backup project ID<input maxLength={64} value={id} onChange={e=>{setId(e.target.value);reset();}}/></label>
 <label>Backup access token<input type="password" autoComplete="off" maxLength={8000} value={token} onChange={e=>{setToken(e.target.value);reset();}}/></label>
 <button disabled={!ready} onClick={()=>void operation(refreshHistory)}>Refresh backup history</button>
 {history&&<><p>Current backup revision: {head}</p>
 {receiptUnresolved&&<p className="hint">A previous backup write is still unverified. Inspecting a different revision does not settle it. Refresh backup history to check again.</p>}
 <button disabled={head>=16} onClick={()=>{if(!confirmBackupWrite('Save a new private backup revision for '+id+'?'))return;void operation(async(client,signal,beforeWrite)=>{const saved=await client.save(project,head,signal,beforeWrite);if(signal.aborted)return;setHistory([...history,saved]);setSelected(saved.revision);setReview(null);setMessage('Saved backup revision '+saved.revision+'.');},true);}}>Save current backup</button>
 {history.length>0&&<><label>Backup revision<select aria-label="Backup revision" value={selected} onChange={e=>{setSelected(Number(e.target.value));setReview(null);}}>{history.map(r=><option key={r.revision} value={r.revision}>Revision {r.revision} · {r.sha.slice(0,12)}</option>)}</select></label>
 <button disabled={!record} onClick={()=>{if(!record)return;void operation(async(client,signal)=>{const candidate=await client.read(record,signal);if(signal.aborted)return;setReview({record,project:candidate,base:project});setMessage('Verified revision '+record.revision+': '+candidate.name);});}}>Inspect backup revision</button>
 {review&&<><p>Verified project: {review.project.name} · {review.project.entities.length} objects</p>
 <p className="hint">A library copy stays in this browser without replacing your workspace or writing remote history. Clearing credentials does not delete local copies.</p>
 <button type="button" onClick={downloadVerifiedBackup}>Download verified backup JSON</button>
 <button aria-busy={copying} onClick={()=>void copyVerifiedBackup()}>{copying?'Saving verified backup locally…':'Save verified backup in Project library'}</button>
 <button disabled={review.base!==project} onClick={()=>{if(latest.current.disabled||latest.current.project!==review.base)return;if(window.confirm('Open verified backup locally? The remote history will not change.')){onOpen(review.project);setReview(null);setMessage('Backup opened locally.');}}}>Open verified backup</button>
 <button disabled={head>=16||review.record.revision===head} onClick={()=>{if(!confirmBackupWrite('Restore revision '+review.record.revision+' as a new remote backup revision? Your local project will not change.'))return;void operation(async(client,signal,beforeWrite)=>{const saved=await client.restore(review.record,head,signal,beforeWrite);if(signal.aborted)return;setHistory([...history,saved]);setSelected(saved.revision);setReview(null);setMessage('Restored as backup revision '+saved.revision+'.');},true);}}>Restore as new backup</button></>}
 </>}</>}
 </fieldset>
 {busy&&<button onClick={()=>cancel('Backup request cancelled. Refresh history before retrying; a remote write may have completed.')}>Cancel backup request</button>}
 <button disabled={copying} onClick={()=>{cancel('');setToken('');}}>Clear backup credentials</button>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </details></fieldset>;
}
