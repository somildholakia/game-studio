import {useRef,useState} from 'react';
import {copyDecorationToLevel,MAIN_SCENE,orderedScenes} from '../core/scenes';
import type {Entity,Project} from '../core/project';

export function DecorationTransferPanel({project,object,onChange}:{project:Project;object:Entity;onChange:(project:Project)=>void}){
 const [targetId,setTargetId]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState('');
 const destination=useRef<HTMLSelectElement>(null);
 if(object.role&&object.role!=='decoration')return null;
 const scenes=orderedScenes(project);
 const candidates=scenes.map((level,index)=>({level,index})).filter(({level})=>level.id!==(project.sceneId??MAIN_SCENE));
 if(!candidates.length)return null;
 const target=candidates.find(({level})=>level.id===targetId)?.level;
 const campaignFull=scenes.reduce((total,level)=>total+level.entities.length,0)>=20000;
 return <details><summary>Copy decoration to another level</summary>
  <label>Decoration destination<select ref={destination} value={target?.id??''} onChange={e=>{setTargetId(e.target.value);setStatus('');setError('');}}>
   <option value="">Choose a level</option>{candidates.map(({level,index})=><option key={level.id} value={level.id} disabled={level.entities.length>=10000}>{level.name} · level {index+1}</option>)}
  </select></label>
  <p className="hint">Keeps the authored position and appearance. Shared assets and prefab links stay shared. Does not copy gameplay rules.</p>
  {campaignFull&&<p className="hint">The campaign has reached its object limit.</p>}
  <button type="button" disabled={!target||campaignFull||target.entities.length>=10000} onClick={()=>{
   if(!target)return;
   try{
    const next=copyDecorationToLevel(project,object.id,target.id);
    destination.current?.focus({preventScroll:true});setTargetId('');setError('');setStatus('Copied '+object.name+' into '+target.name+'.');onChange(next);
   }catch(error){setStatus('');setError(error instanceof Error?error.message:String(error));}
  }}>Copy decoration</button>
  <p role="status" className="hint">{status}</p>
  {error&&<p role="alert">{error}</p>}
 </details>;
}
