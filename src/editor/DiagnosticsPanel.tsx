import {useMemo,useRef,useState} from 'react';
import {diagnose,type Diagnostic} from '../core/diagnostics';
import {orderedScenes} from '../core/scenes';
import type {Project} from '../core/project';
import {downloadJson} from './projectDownload';

const PAGE_SIZE=100;
export function DiagnosticsPanel({project,disabled,onOpenObject,onOpenLevel}:{project:Project;disabled:boolean;onOpenLevel:(levelId:string)=>void;onOpenObject:(levelId:string,entityId:string)=>void}){
 const issues=useMemo(()=>diagnose(project),[project]);
 const levels=useMemo(()=>orderedScenes(project),[project]);
 const [requestedLevel,setLevel]=useState(''),[severity,setSeverity]=useState<''|Diagnostic['severity']>(''),[requestedPage,setPage]=useState(0);
 const [downloadError,setDownloadError]=useState('');
 const resultCount=useRef<HTMLParagraphElement>(null);
 const levelId=levels.some(level=>level.id===requestedLevel)?requestedLevel:'';
 const errors=useMemo(()=>issues.reduce((n,i)=>n+Number(i.severity==='error'),0),[issues]);
 const matched=useMemo(()=>!levelId&&!severity?issues:issues.filter(i=>(!levelId||i.levelId===levelId)&&(!severity||i.severity===severity)),[issues,levelId,severity]);
 const last=Math.max(0,Math.ceil(matched.length/PAGE_SIZE)-1);
 const page=Math.min(requestedPage,last),start=page*PAGE_SIZE,end=Math.min(start+PAGE_SIZE,matched.length);
 function navigate(index:number){
  if(index===0||index===last)resultCount.current?.focus({preventScroll:true});
  setPage(index);
 }
 function downloadReport(){
  setDownloadError('');
  try{
   downloadJson({
    format:'game-studio-diagnostics',version:1,
    scope:'Structural and initial collision checks only; does not verify solvability or performance.',
    filters:{levelId:levelId||null,severity:severity||null},
    totals:{errors,warnings:issues.length-errors,matches:matched.length},
    diagnostics:matched
   },'game-studio-diagnostics.json');
  }catch{setDownloadError('Could not download the diagnostics report. Your project is unchanged.');}
 }
 return <fieldset><legend>Project diagnostics</legend><p className="hint">Structural and initial collision checks across all levels. Does not prove that a game is solvable or performant.</p>
 <p>{errors} errors · {issues.length-errors} warnings</p>
 <label>Diagnostic level<select value={levelId} onChange={e=>{setLevel(e.target.value);setPage(0);}}>
  <option value="">All levels</option>{levels.map((level,index)=><option key={level.id} value={level.id}>Level {index+1} · {level.name}</option>)}
 </select></label>
 <label>Diagnostic severity<select value={severity} onChange={e=>{setSeverity(e.target.value as typeof severity);setPage(0);}}>
  <option value="">Errors and warnings</option><option value="error">Errors only</option><option value="warning">Warnings only</option>
 </select></label>
 <p ref={resultCount} aria-live="polite" aria-atomic="true" tabIndex={-1}>{issues.length===0?'No structural issues detected.':matched.length===0?'No matching diagnostics.':`Showing ${start+1}–${end} of ${matched.length} matching issues.`}</p>
 <button type="button" onClick={downloadReport}>Download diagnostics JSON</button>
 <p className="hint">Downloads all matching issues, not just this page. The report contains finding text and level or object references, not the project file.</p>
 {downloadError&&<p role="alert">{downloadError}</p>}
 {matched.length>PAGE_SIZE&&<div className="tools">
  <button type="button" disabled={page===0} onClick={()=>navigate(page-1)}>Previous diagnostics page</button>
  <button type="button" disabled={page===last} onClick={()=>navigate(page+1)}>Next diagnostics page</button>
 </div>}
 {matched.length>0&&<ul>{matched.slice(start,end).map((issue,i)=><li key={start+i}><strong>{issue.severity==='error'?'Error':'Warning'} · {issue.level}</strong>: {issue.message}{issue.entityId?<> <button type="button" disabled={disabled} aria-label={'Inspect object for '+issue.message} onClick={()=>onOpenObject(issue.levelId,issue.entityId!)}>Inspect object</button></>:<> <button type="button" disabled={disabled} aria-label={'Edit level '+(levels.findIndex(level=>level.id===issue.levelId)+1)+' for '+issue.message} onClick={()=>onOpenLevel(issue.levelId)}>Edit level</button></>}</li>)}</ul>}
</fieldset>;
}
