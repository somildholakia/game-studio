import {useRef,useState} from 'react';
import type {Project} from '../core/project';
import {copyRuleToLevel,MAIN_SCENE,orderedScenes} from '../core/scenes';

export function RuleTransferPanel({project,disabled,onChange}:{project:Project;disabled:boolean;onChange:(p:Project)=>void}){
 const [source,setSource]=useState(''),[target,setTarget]=useState(''),[error,setError]=useState('');
 const destination=useRef<HTMLSelectElement>(null);
 const rules=project.logic?.rules??[],active=project.sceneId??MAIN_SCENE;
 const levels=orderedScenes(project).filter(level=>level.id!==active);
 const rule=rules.find(r=>r.id===source),level=levels.find(l=>l.id===target);
 const canCopy=!!rule&&rule.sourceId===undefined&&!!level&&(level.logic?.rules.length??0)<128;
 if(!rules.length||!levels.length)return null;
 return <fieldset disabled={disabled}><legend>Copy gameplay rule to another level</legend>
  <p className="hint">Append a copy to another level. It uses the destination’s counters and audio cues. Rules tied to an object cannot be copied.</p>
  <label>Rule to copy<select value={rule?.id??''} onChange={e=>{setSource(e.target.value);setError('');}}>
   <option value="">Choose a rule</option>{rules.map((r,index)=><option key={r.id} value={r.id} disabled={r.sourceId!==undefined}>Rule {index+1} · {r.event} → {r.action.kind}{r.sourceId!==undefined?' (object-scoped)':''}</option>)}
  </select></label>
  <label>Destination level<select ref={destination} value={level?.id??''} onChange={e=>{setTarget(e.target.value);setError('');}}>
   <option value="">Choose a level</option>{levels.map((l,index)=><option key={l.id} value={l.id} disabled={(l.logic?.rules.length??0)>=128}>{l.name} · other level {index+1} ({l.logic?.rules.length??0}/128 rules)</option>)}
  </select></label>
  <button type="button" disabled={!canCopy} onClick={()=>{
   if(!canCopy)return;
   try{const next=copyRuleToLevel(project,source,target);destination.current?.focus({preventScroll:true});onChange(next);setTarget('');setError('');}
   catch(err){setError(err instanceof Error?err.message:String(err));}
  }}>Copy gameplay rule</button>
  {error&&<p role="alert">{error}</p>}
 </fieldset>;
}
