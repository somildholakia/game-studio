import {useState} from 'react';
import type {SceneData} from '../core/scenes';
import {readEnvironment,defaultEnvironment,defaultFogRange,MAX_FOG_DISTANCE,validFogRange,environmentPresets,type Environment} from '../core/environment';
export function EnvironmentPanel({value,onChange,disabled,otherLevels}:{value?:Environment;otherLevels:SceneData[];onChange:(e:Environment)=>void;disabled:boolean}){
 const env=value??defaultEnvironment;
 const [sourceId,setSourceId]=useState('');
 const source=otherLevels.find(level=>level.id===sourceId);
 const copied=source?readEnvironment(source.environment):null;
 const unchanged=copied!==null&&JSON.stringify(copied)===JSON.stringify(readEnvironment(env));
 const colors:[keyof Pick<Environment,'sky'|'ambient'|'sunColor'|'fogColor'>,string][]=[['sky','Sky color'],['ambient','Ambient color'],['sunColor','Sun color'],['fogColor','Fog color']];
 const values:[keyof Pick<Environment,'ambientIntensity'|'sunIntensity'|'sunAzimuth'|'sunElevation'|'fogDensity'>,string,number,number,number][]=[['ambientIntensity','Ambient intensity',0,3,.05],['sunIntensity','Sun intensity',0,8,.05],['sunAzimuth','Sun direction',-360,360,1],['sunElevation','Sun elevation',-90,90,1],['fogDensity','Fog density',0,.5,.005]];
 return <fieldset disabled={disabled}><legend>Environment Studio</legend><p className="hint">Set lighting and atmospheric colors for the scene and exported game.</p><div className="tools">{Object.entries(environmentPresets).map(([name,preset])=><button key={name} onClick={()=>onChange({...preset})}>{name}</button>)}</div>
 {otherLevels.length>0&&<details><summary>Copy environment from another level</summary>
  <label>Source level environment<select value={source?.id??''} onChange={e=>setSourceId(e.target.value)}>
   <option value="">Choose a level</option>{otherLevels.map((level,index)=><option key={level.id} value={level.id}>{level.name} · source {index+1}{level.environment?'':' (default)'}</option>)}
  </select></label>
  <button type="button" disabled={!copied||unchanged} onClick={()=>{if(copied&&!unchanged)onChange(copied);}}>Copy environment into this level</button>
  <p className="hint">{unchanged?'This level already has those environment settings.':'Replaces this level’s lighting, sky and fog. Other levels and objects stay unchanged.'}</p>
 </details>}
 {colors.map(([key,label])=><label key={key}>{label}<input type="color" value={env[key]} onChange={e=>onChange({...env,[key]:e.target.value})}/></label>)}
 <label><input type="checkbox" checked={env.fogEnabled} onChange={e=>onChange({...env,fogEnabled:e.target.checked})}/> Enable fog</label>
 <label>Fog mode<select value={env.fogRange?'linear':'exponential'} onChange={e=>{
  const {fogRange:_,...base}=env;
  onChange(e.target.value==='linear'?{...base,fogRange:{...defaultFogRange}}:base);
 }}><option value="exponential">Exponential density</option><option value="linear">Linear distance</option></select></label>
 {env.fogRange&&<>
  {(['start','end'] as const).map(key=><label key={key}>{key==='start'?'Fog starts at':'Fog fully covers at'}<input type="number" min="0" max={MAX_FOG_DISTANCE} step="any" value={env.fogRange![key]} onChange={e=>{
   const fogRange={...env.fogRange!,[key]:e.target.valueAsNumber};
   if(validFogRange(fogRange))onChange({...env,fogRange});
  }}/></label>)}
  <p className="hint">Distances use scene units from the camera. The start must be closer than the end.</p>
 </>}
 {values.filter(([key])=>key!=='fogDensity'||!env.fogRange).map(([key,label,min,max,step])=><label key={key}>{label} · {env[key].toFixed(step<.01?3:step<1?2:0)}<input type="range" min={min} max={max} step={step} value={env[key]} onChange={e=>onChange({...env,[key]:e.target.valueAsNumber})}/></label>)}
 <button onClick={()=>onChange({...defaultEnvironment})}>Reset environment</button></fieldset>;
}
