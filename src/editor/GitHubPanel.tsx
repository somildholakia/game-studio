import {useEffect,useRef,useState} from 'react';
import {parseProject,type Project} from '../core/project';
import {downloadProjectJson} from './projectDownload';
type Kind='branch'|'history'|'save';
type Target={repository:string;branch:string;path:string;token:string};
type Remote={exists:boolean;sha:string|null;project?:string};
async function request(target:Target,action:'inspect'|'save',extra:object,signal:AbortSignal){
 const res=await fetch('/api/github/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...target,action,...extra}),signal,cache:'no-store'});
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('GitHub integration requires the local development server.');
 const data=await res.json();signal.throwIfAborted();if(!res.ok)throw Error(data.error??'GitHub request failed');return data;
}
export function GitHubPanel({project,onOpen,disabled}:{project:Project;onOpen:(p:Project)=>void;disabled:boolean}){
 const [repository,setRepository]=useState(''),[branch,setBranch]=useState('main'),[path,setPath]=useState('games/world.game-studio.json'),[token,setToken]=useState('');
 const [revision,setRevision]=useState(''),[historical,setHistorical]=useState<{sha:string;project:Project;base:Project}|null>(null);
 const [remote,setRemote]=useState<Remote|null>(null),[pending,setPending]=useState<Kind|null>(null),[message,setMessage]=useState(''),[error,setError]=useState('');
 const requestRef=useRef<{kind:Kind;controller:AbortController}|null>(null);
 const cancelButton=useRef<HTMLButtonElement>(null),branchButton=useRef<HTMLButtonElement>(null),historyButton=useRef<HTMLButtonElement>(null);
 const focusReturn=useRef<'branch'|'history'|null>(null);
 useEffect(()=>()=>{const active=requestRef.current;requestRef.current=null;active?.controller.abort();},[]);
 useEffect(()=>{
  if(pending==='branch'||pending==='history')cancelButton.current?.focus();
  else if(!pending&&focusReturn.current){
   const control=focusReturn.current==='branch'?branchButton:historyButton;
   focusReturn.current=null;control.current?.focus();
  }
 },[pending]);

 const ready=repository.trim()&&branch.trim()&&path.trim()&&token.trim();
 const target={repository:repository.trim(),branch:branch.trim(),path:path.trim(),token:token.trim()};
 function reset(){setHistorical(null);setRevision('');setRemote(null);setMessage('');setError('');}
 async function operation(kind:Kind,fn:(signal:AbortSignal)=>Promise<void>){
  if(requestRef.current||disabled)return;
  const controller=new AbortController(),active={kind,controller};
  requestRef.current=active;setPending(kind);setError('');setMessage('');
  try{await fn(controller.signal);}
  catch(e){if(requestRef.current===active&&!controller.signal.aborted)setError(String(e));}
  finally{if(requestRef.current===active){
   if((kind==='branch'||kind==='history')&&document.activeElement===cancelButton.current)focusReturn.current=kind;
   requestRef.current=null;setPending(null);
  }}
 }
 function cancelInspection(){
  const active=requestRef.current;if(!active||active.kind==='save')return;
  requestRef.current=null;active.controller.abort();focusReturn.current=active.kind;
  setPending(null);setError('');setMessage('GitHub inspection cancelled.');
 }
 function downloadHistorical(){
  if(!historical)return;
  try{
   downloadProjectJson(historical.project,'github-revision-'+historical.sha.slice(0,12)+'.game-studio.json');
   setError('');setMessage('Download started for historical revision '+historical.sha.slice(0,12)+'.');
  }catch(e){setError(String(e));}
 }
 return <fieldset disabled={disabled}><legend>GitHub · Project version control</legend>
 <details><summary>Connect a repository</summary><p className="hint">Local server only. Use a fine-grained token restricted to your intended repository. Keys are not saved with projects. A public repository makes saved game data public.</p>
 <fieldset aria-label="GitHub project controls" disabled={pending!==null}>
 <label>Repository (owner/repo)<input value={repository} onChange={e=>{setRepository(e.target.value);reset();}}/></label><label>Branch<input value={branch} onChange={e=>{setBranch(e.target.value);reset();}}/></label><label>Project file path<input value={path} onChange={e=>{setPath(e.target.value);reset();}}/></label><label>GitHub token<input type="password" autoComplete="off" value={token} onChange={e=>{setToken(e.target.value);reset();}}/></label>
 <button ref={branchButton} disabled={!ready} onClick={()=>void operation('branch',async signal=>{setRemote(null);const data:Remote=await request(target,'inspect',{},signal);setRemote(data);setMessage(data.exists?'Remote project found. Review before opening or saving.':'No visible file at this path. Confirm repository and branch permissions before creating it.');})}>Inspect remote project</button>
 {remote?.exists&&<button onClick={()=>{try{const p=parseProject(remote.project??'');if(window.confirm('Open the remote project in the current workspace?'))onOpen(p);}catch(e){setError(String(e));}}}>Open remote project</button>}
 <button disabled={!ready||!remote} onClick={()=>{if(!remote||!window.confirm('Commit the current project to '+target.repository+' on '+target.branch+' at '+target.path+'?'))return;void operation('save',async signal=>{const data=await request(target,'save',{expectedSha:remote.sha,project:JSON.stringify(project,null,2)},signal);setRemote(null);setMessage('Committed: '+String(data.commit??'success')+'. Inspect again before saving.');setToken('');});}}>Commit current project</button>
 <fieldset><legend>Restore an older project revision</legend><p className="hint">Paste a full commit SHA from GitHub history. Inspecting an old revision never changes the branch or its save target.</p><label>Historical commit SHA<input value={revision} maxLength={40} onChange={e=>{setRevision(e.target.value);setHistorical(null);}}/></label><button ref={historyButton} disabled={!ready||!/^[0-9a-f]{40}$/i.test(revision.trim())} onClick={()=>void operation('history',async signal=>{setHistorical(null);const sha=revision.trim().toLowerCase();const data:Remote=await request({...target,branch:sha},'inspect',{},signal);if(!data.exists)throw Error('Project not found at this commit.');setHistorical({sha,project:parseProject(data.project??''),base:project});})}>Inspect historical revision</button>{historical&&<><p>Validated revision {historical.sha.slice(0,12)}: {historical.project.name}</p><button type="button" onClick={downloadHistorical}>Download historical project</button><button disabled={historical.base!==project} onClick={()=>{if(window.confirm('Open this historical project in the current workspace? The GitHub branch is unchanged.')){onOpen(historical.project);setHistorical(null);setRemote(null);setMessage('Historical project opened locally. Inspect the current branch before committing a restoration.');}}}>Open historical project</button>{historical.base!==project&&<p>Workspace changed; inspect again before opening this revision in the editor.</p>}</>}</fieldset><button onClick={()=>{setToken('');reset();}}>Clear credentials</button></fieldset>
 {(pending==='branch'||pending==='history')&&<button type="button" ref={cancelButton} onClick={cancelInspection}>Cancel GitHub inspection</button>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details></fieldset>;
}
