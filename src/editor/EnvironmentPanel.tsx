import {useId,useRef,useState} from 'react';
import type {SceneData} from '../core/scenes';
import {readEnvironment,defaultEnvironment,defaultFogRange,MAX_FOG_DISTANCE,validFogRange,environmentPresets,type Environment,type FogRange} from '../core/environment';
function FogDistanceEditor({range,onApply}:{range:FogRange;onApply:(range:FogRange)=>void}){
 const base=`${range.start}:${range.end}`;
 const [previousBase,setPreviousBase]=useState(base);
 const [draft,setDraft]=useState<{base:string;start:string;end:string}>();
 const [problem,setProblem]=useState<{base:string;message:string;field:'start'|'end'}>();
 const startField=useRef<HTMLInputElement>(null),endField=useRef<HTMLInputElement>(null);
 const help=useId(),feedback=useId();
 if(base!==previousBase){
  setPreviousBase(base);setDraft(undefined);setProblem(undefined);
 }
 const values=draft?.base===base?draft:{base,start:String(range.start),end:String(range.end)};
 const issue=problem?.base===base?problem:undefined;
 const changed=values.start!==String(range.start)||values.end!==String(range.end);
 function apply(){
  if(!changed)return;
  const start=values.start.trim()?Number(values.start):NaN;
  const end=values.end.trim()?Number(values.end):NaN;
  const next={start,end};
  if(!validFogRange(next)){
   const field=!Number.isFinite(start)||start<0||start>=MAX_FOG_DISTANCE?'start':'end';
   setProblem({base,message:`Enter two distances from 0 to ${MAX_FOG_DISTANCE}. The end must be greater than the start.`,field});
   (field==='start'?startField:endField).current?.focus();
   return;
  }
  startField.current?.focus({preventScroll:true});
  setDraft(undefined);setProblem(undefined);
  if(next.start!==range.start||next.end!==range.end)onApply(next);
 }
 return <>
  {(['start','end'] as const).map(key=><label key={key}>{key==='start'?'Fog starts at':'Fog fully covers at'}<input
   ref={key==='start'?startField:endField} type="number" min="0" max={MAX_FOG_DISTANCE} step="any"
   aria-describedby={issue?.field===key?`${help} ${feedback}`:help} aria-invalid={issue?.field===key||undefined} value={values[key]}
   onChange={e=>{setDraft({...values,[key]:e.target.value});setProblem(undefined);}}
   onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();apply();}}}/></label>)}
  <p className="hint" id={help}>Distances use scene units from the camera. Apply both together to update the scene.</p>
  <button type="button" disabled={!changed} onClick={apply}>Apply fog distances</button>
  {issue&&<p id={feedback} role="alert">{issue.message}</p>}
 </>;
}
function environmentWithScope(current:Environment,source:Environment,scope:'all'|'atmosphere'|'lighting'):Environment{
 if(scope==='all')return source;
 const {sky,fogEnabled,fogColor,fogDensity,fogRange,...lighting}=source;
 if(scope==='lighting')return {...current,...lighting};
 const {fogRange:previousRange,...base}=current;
 return {...base,sky,fogEnabled,fogColor,fogDensity,...(fogRange?{fogRange}:{})};
}
export function EnvironmentPanel({value,onChange,disabled,otherLevels}:{value?:Environment;otherLevels:SceneData[];onChange:(e:Environment)=>void;disabled:boolean}){
 const env=value??defaultEnvironment;
 const [sourceId,setSourceId]=useState(''),[scope,setScope]=useState<'all'|'atmosphere'|'lighting'>('all');
 const source=otherLevels.find(level=>level.id===sourceId);
 const donor=source?readEnvironment(source.environment):null;
 const copied=donor?environmentWithScope(env,donor,scope):null;
 const unchanged=copied!==null&&JSON.stringify(readEnvironment(copied))===JSON.stringify(readEnvironment(env));
 const colors:[keyof Pick<Environment,'sky'|'ambient'|'sunColor'|'fogColor'>,string][]=[['sky','Sky color'],['ambient','Ambient color'],['sunColor','Sun color'],['fogColor','Fog color']];
 const values:[keyof Pick<Environment,'ambientIntensity'|'sunIntensity'|'sunAzimuth'|'sunElevation'|'fogDensity'>,string,number,number,number][]=[['ambientIntensity','Ambient intensity',0,3,.05],['sunIntensity','Sun intensity',0,8,.05],['sunAzimuth','Sun direction',-360,360,1],['sunElevation','Sun elevation',-90,90,1],['fogDensity','Fog density',0,.5,.005]];
 return <fieldset disabled={disabled}><legend>Environment Studio</legend><p className="hint">Set lighting and atmospheric colors for the scene and exported game.</p><div className="tools">{Object.entries(environmentPresets).map(([name,preset])=><button key={name} onClick={()=>onChange({...preset})}>{name}</button>)}</div>
 {otherLevels.length>0&&<details><summary>Copy environment from another level</summary>
  <label>Source level environment<select value={source?.id??''} onChange={e=>setSourceId(e.target.value)}>
   <option value="">Choose a level</option>{otherLevels.map((level,index)=><option key={level.id} value={level.id}>{level.name} · source {index+1}{level.environment?'':' (default)'}</option>)}
  </select></label>
  <label>Environment copy scope<select value={scope} onChange={e=>{const next=e.target.value;if(next==='all'||next==='atmosphere'||next==='lighting')setScope(next);}}>
   <option value="all">Everything</option><option value="atmosphere">Sky and fog only</option><option value="lighting">Lighting only</option>
  </select></label>
  <button type="button" disabled={!copied||unchanged} onClick={()=>{if(copied&&!unchanged)onChange(copied);}}>Copy environment into this level</button>
  <p className="hint">{unchanged?'This level already has those environment settings.':scope==='atmosphere'?'Replaces sky and fog. Lighting stays unchanged.':scope==='lighting'?'Replaces lighting. Sky and fog stay unchanged.':'Replaces this level’s lighting, sky and fog. Other levels and objects stay unchanged.'}</p>
 </details>}
 {colors.map(([key,label])=><label key={key}>{label}<input type="color" value={env[key]} onChange={e=>onChange({...env,[key]:e.target.value})}/></label>)}
 <label><input type="checkbox" checked={env.fogEnabled} onChange={e=>onChange({...env,fogEnabled:e.target.checked})}/> Enable fog</label>
 <label>Fog mode<select value={env.fogRange?'linear':'exponential'} onChange={e=>{
  const {fogRange:_,...base}=env;
  onChange(e.target.value==='linear'?{...base,fogRange:{...defaultFogRange}}:base);
 }}><option value="exponential">Exponential density</option><option value="linear">Linear distance</option></select></label>
 {env.fogRange&&<FogDistanceEditor range={env.fogRange} onApply={fogRange=>onChange({...env,fogRange})}/>}
 {values.filter(([key])=>key!=='fogDensity'||!env.fogRange).map(([key,label,min,max,step])=><label key={key}>{label} · {env[key].toFixed(step<.01?3:step<1?2:0)}<input type="range" min={min} max={max} step={step} value={env[key]} onChange={e=>onChange({...env,[key]:e.target.valueAsNumber})}/></label>)}
 <button onClick={()=>onChange({...defaultEnvironment})}>Reset environment</button></fieldset>;
}
