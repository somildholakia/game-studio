import {useRef,useState} from 'react';
import {parseProject,type Project} from '../core/project';
import {mergeProjects,type MergeChoice,type MergeResult} from '../core/projectMerge';
export function CollaborationPanel({project,disabled,onApply}:{project:Project;disabled:boolean;onApply:(p:Project)=>boolean}){
 const [base,setBase]=useState<Project|null>(null),[incoming,setIncoming]=useState<Project|null>(null),[choices,setChoices]=useState<Record<string,MergeChoice>>({}),[review,setReview]=useState<{local:Project;result:MergeResult}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0),reviewButton=useRef<HTMLButtonElement>(null);
 const [applied,setApplied]=useState<Project|null>(null);
 async function load(file:File|undefined,target:'base'|'incoming'){
 if(!file||disabled)return;
 const id=++generation.current,update=target==='base'?setBase:setIncoming;
 const label=target==='base'?'Common base project':'Incoming project';
 update(null);setBusy(true);setReview(null);setChoices({});setError('');setApplied(null);
 try{
  if(file.size>10_000_000)throw Error('Project exceeds 10 MB');
  const raw=await file.text();
  if(generation.current===id)update(parseProject(raw));
 }catch(error){
  if(generation.current===id)setError(label+': '+(error instanceof Error?error.message:String(error))+' Choose a valid project file to continue.');
 }finally{if(generation.current===id)setBusy(false);}
 }
 function preview(next:Record<string,MergeChoice>){if(!base||!incoming)return;setReview({local:project,result:mergeProjects(base,project,incoming,next)});}
 const stale=review!==null&&review.local!==project;
 return <fieldset disabled={disabled||busy}><legend>Collaborative project merge</legend><details><summary>Merge a teammate's project</summary><p className="hint">Export a common base before working independently. Import that base and the teammate's edited project. Your current workspace is the local version. No changes are applied until review.</p>
 <label>Common base project<input type="file" accept=".json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void load(f,'base');}}/></label>{base&&<p>Base: {base.name}</p>}
 <label>Incoming project<input type="file" accept=".json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void load(f,'incoming');}}/></label>{incoming&&<p>Incoming: {incoming.name}</p>}
 <button ref={reviewButton} disabled={!base||!incoming} onClick={()=>{setApplied(null);setChoices({});preview({});}}>Review project merge</button>
 <div role="status">{applied===project?'Merge applied. Use Undo to reverse it.':''}</div>
 {review&&<><p role="status">{review.result.conflicts.length} merge conflicts{stale?' · Workspace changed; review again.':''}</p>{review.result.conflicts.map(c=><fieldset key={c.path}><legend>{c.path}</legend><p>Local: {c.local}</p><p>Incoming: {c.incoming}</p><label>Resolve {c.path}<select disabled={stale} value={choices[c.path]??''} onChange={e=>{const next={...choices};if(e.target.value)next[c.path]=e.target.value as MergeChoice;else delete next[c.path];setChoices(next);preview(next);}}><option value="">Choose version</option><option value="local">Keep local</option><option value="incoming">Use incoming</option></select></label></fieldset>)}
 {review.result.error&&<p role="alert">{review.result.error}</p>}
 {review.result.project&&<p>Validated merge ready · {review.result.project.entities.length} active level objects</p>}
 <button disabled={stale||!review.result.project} onClick={event=>{
  if(review.local!==project||!review.result.project||!onApply(review.result.project))return;
  if(document.activeElement===event.currentTarget)reviewButton.current?.focus({preventScroll:true});
  setReview(null);setChoices({});setApplied(review.result.project);
 }}>Apply reviewed merge</button></>}
 {error&&<p role="alert">{error}</p>}</details></fieldset>;
}
