import {useEffect,useRef,useState} from 'react';
import {parseProject,type Project} from '../core/project';
import {downloadProjectJson} from './projectDownload';
type Target={repository:string;branch:string;path:string;token:string};
type Remote={exists:boolean;sha:string|null;project?:string};
async function request(target:Target,action:'inspect'|'save',extra:object,signal:AbortSignal){
 const res=await fetch('/api/github/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...target,action,...extra}),signal,cache:'no-store'});
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('GitHub integration requires the local development server.');
 const data=await res.json();if(!res.ok)throw Error(data.error??'GitHub request failed');return data;
}
export function GitHubPanel({project,onOpen,disabled}:{project:Project;onOpen:(p:Project)=>void;disabled:boolean}){
 const [repository,setRepository]=useState(''),[branch,setBranch]=useState('main'),[path,setPath]=useState('games/world.game-studio.json'),[token,setToken]=useState('');
 const [revision,setRevision]=useState(''),[historical,setHistorical]=useState<{sha:string;project:Project;base:Project}|null>(null);
 const [remote,setRemote]=useState<Remote|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const controller=useRef<AbortController|null>(null);useEffect(()=>()=>controller.current?.abort(),[]);
 const ready=repository.trim()&&branch.trim()&&path.trim()&&token.trim();
 const target={repository:repository.trim(),branch:branch.trim(),path:path.trim(),token:token.trim()};
 function reset(){setHistorical(null);setRevision('');setRemote(null);setMessage('');setError('');}
 async function operation(fn:(signal:AbortSignal)=>Promise<void>){if(controller.current)return;const c=new AbortController();controller.current=c;setBusy(true);setError('');setMessage('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(String(e));}finally{controller.current=null;setBusy(false);}}
 function downloadHistorical(){
  if(!historical)return;
  try{
   downloadProjectJson(historical.project,'github-revision-'+historical.sha.slice(0,12)+'.game-studio.json');
   setError('');setMessage('Download started for historical revision '+historical.sha.slice(0,12)+'.');
  }catch(e){setError(String(e));}
 }
 return <fieldset disabled={disabled||busy}><legend>GitHub · Project version control</legend>
 <details><summary>Connect a repository</summary><p className="hint">Local server only. Use a fine-grained token restricted to your intended repository. Keys are not saved with projects. A public repository makes saved game data public.</p>
 <label>Repository (owner/repo)<input value={repository} onChange={e=>{setRepository(e.target.value);reset();}}/></label><label>Branch<input value={branch} onChange={e=>{setBranch(e.target.value);reset();}}/></label><label>Project file path<input value={path} onChange={e=>{setPath(e.target.value);reset();}}/></label><label>GitHub token<input type="password" autoComplete="off" value={token} onChange={e=>{setToken(e.target.value);reset();}}/></label>
 <button disabled={!ready} onClick={()=>void operation(async signal=>{setRemote(null);const data:Remote=await request(target,'inspect',{},signal);setRemote(data);setMessage(data.exists?'Remote project found. Review before opening or saving.':'No visible file at this path. Confirm repository and branch permissions before creating it.');})}>Inspect remote project</button>
 {remote?.exists&&<button onClick={()=>{try{const p=parseProject(remote.project??'');if(window.confirm('Open the remote project in the current workspace?'))onOpen(p);}catch(e){setError(String(e));}}}>Open remote project</button>}
 <button disabled={!ready||!remote} onClick={()=>{if(!remote||!window.confirm('Commit the current project to '+target.repository+' on '+target.branch+' at '+target.path+'?'))return;void operation(async signal=>{const data=await request(target,'save',{expectedSha:remote.sha,project:JSON.stringify(project,null,2)},signal);setRemote(null);setMessage('Committed: '+String(data.commit??'success')+'. Inspect again before saving.');setToken('');});}}>Commit current project</button>
 <fieldset><legend>Restore an older project revision</legend><p className="hint">Paste a full commit SHA from GitHub history. Inspecting an old revision never changes the branch or its save target.</p><label>Historical commit SHA<input value={revision} maxLength={40} onChange={e=>{setRevision(e.target.value);setHistorical(null);}}/></label><button disabled={!ready||!/^[0-9a-f]{40}$/i.test(revision.trim())} onClick={()=>void operation(async signal=>{setHistorical(null);const sha=revision.trim().toLowerCase();const data:Remote=await request({...target,branch:sha},'inspect',{},signal);if(!data.exists)throw Error('Project not found at this commit.');setHistorical({sha,project:parseProject(data.project??''),base:project});})}>Inspect historical revision</button>{historical&&<><p>Validated revision {historical.sha.slice(0,12)}: {historical.project.name}</p><button type="button" onClick={downloadHistorical}>Download historical project</button><button disabled={historical.base!==project} onClick={()=>{if(window.confirm('Open this historical project in the current workspace? The GitHub branch is unchanged.')){onOpen(historical.project);setHistorical(null);setRemote(null);setMessage('Historical project opened locally. Inspect the current branch before committing a restoration.');}}}>Open historical project</button>{historical.base!==project&&<p>Workspace changed; inspect again before opening this revision in the editor.</p>}</>}</fieldset><button onClick={()=>{setToken('');reset();}}>Clear credentials</button>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details></fieldset>;
}
