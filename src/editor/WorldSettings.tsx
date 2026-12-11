import {useId,useState} from 'react';
import type {SceneData} from '../core/scenes';
import {ImageTexturePanel} from './ImageTexturePanel';
import {TexturePanel} from './TexturePanel';
import {defaults,MAX_FALL_SPEED,MIN_ENABLED_FALL_SPEED,readPhysics,validFallSpeed,type PhysicsSettings} from '../runtime/physicsSettings';
import type {Entity,MaterialStyle} from '../core/project';
const fields:[keyof PhysicsSettings,string,number,number][]=[['gravity','Gravity',1,100],['moveSpeed','Movement speed',.1,30],['jumpSpeed','Jump speed',0,30],['fallLimit','Respawn height',-10000,-1],['coyoteTime','Ledge jump grace (seconds)',0,.3],['jumpBuffer','Jump buffer (seconds)',0,.3]];
type PhysicsCopyScope='all'|'movement'|'descent';
function copyPhysicsScope(current:PhysicsSettings,source:PhysicsSettings,scope:PhysicsCopyScope):PhysicsSettings{
 if(scope==='all')return source;
 const {moveSpeed,jumpSpeed,coyoteTime,jumpBuffer}=source;
 if(scope==='movement'){
  const {coyoteTime:previousGrace,jumpBuffer:previousBuffer,...base}=current;
  return {...base,moveSpeed,jumpSpeed,...(coyoteTime!==undefined?{coyoteTime}:{}),...(jumpBuffer!==undefined?{jumpBuffer}:{})};
 }
 const {maxFallSpeed:previousCap,...base}=current;
 return {...base,gravity:source.gravity,fallLimit:source.fallLimit,...(source.maxFallSpeed!==undefined?{maxFallSpeed:source.maxFallSpeed}:{})};
}
export function WorldSettings({value,onChange,disabled,otherLevels}:{value?:PhysicsSettings;onChange:(p:PhysicsSettings)=>void;disabled:boolean;otherLevels:SceneData[]}){
 const physics=value??defaults;
 const [sourceId,setSourceId]=useState(''),[scope,setScope]=useState<PhysicsCopyScope>('all');
 const sourceLabelId=useId();
 const source=otherLevels.find(level=>level.id===sourceId);
 const copied=source?copyPhysicsScope(physics,readPhysics(source.physics),scope):null;
 const unchanged=copied!==null&&[...fields.map(([key])=>key),'maxFallSpeed' as const].every(key=>(copied[key]??0)===(physics[key]??0));
 return <fieldset disabled={disabled}><legend>World physics</legend>
 {otherLevels.length>0&&<details><summary>Copy physics from another level</summary>
  <label><span id={sourceLabelId}>Source level physics</span><select aria-labelledby={sourceLabelId} value={source?.id??''} onChange={e=>setSourceId(e.target.value)}>
   <option value="">Choose a level</option>{otherLevels.map((level,index)=><option key={level.id} value={level.id}>{level.name} · source {index+1}{level.physics?'':' (default)'}</option>)}
  </select></label>
  <label>Physics copy scope<select value={scope} onChange={e=>{const next=e.target.value;if(next==='all'||next==='movement'||next==='descent')setScope(next);}}>
   <option value="all">Everything</option><option value="movement">Movement and jumps only</option><option value="descent">Gravity and fall settings only</option>
  </select></label>
  <button type="button" aria-disabled={!copied||unchanged} onClick={()=>{if(!disabled&&copied&&!unchanged)onChange(copied);}}>Copy physics into this level</button>
  <p className="hint" aria-live="polite" aria-atomic="true">{unchanged?'This level already has those physics settings.':scope==='movement'?'Replaces movement and jumps. Gravity and fall settings stay unchanged.':scope==='descent'?'Replaces gravity and fall settings. Movement and jumps stay unchanged.':'Replaces this level’s physics settings. Body properties, event rules and other levels stay unchanged.'}</p>
 </details>}
 {fields.map(([key,label,min,max])=><label key={key}>{label}<input type="number" step={key==='coyoteTime'||key==='jumpBuffer'?.01:.1} min={min} max={max} value={physics[key]??0} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=min&&n<=max)onChange({...physics,[key]:n});}}/></label>)}<label>Maximum player fall speed<input type="number" min="0" max={MAX_FALL_SPEED} step={MIN_ENABLED_FALL_SPEED} value={physics.maxFallSpeed??0} onChange={e=>{
 const n=e.target.valueAsNumber;if(!validFallSpeed(n))return;
 const {maxFallSpeed:_,...base}=physics;onChange(n?{...base,maxFallSpeed:n}:base);
 }}/></label><p className="hint">Limits downward player speed only. Use zero for no cap, or 0.5–100 scene units per second.</p><p className="hint">Set Jump speed to zero for walking-only gameplay. Ledge grace allows a brief jump after leaving a platform. Jump buffer remembers an early press until landing. Zero disables either aid.</p><button onClick={()=>onChange({...defaults})}>Reset physics</button></fieldset>;
}
export function MaterialSettings({entity,sources,onChange,onError}:{entity:Entity;sources:readonly Entity[];onChange:(m:MaterialStyle)=>void;onError:(message:string)=>void}){
 const material=entity.material??{metallic:0,roughness:.65,emissive:'#000000'};
 const [showFinish,setShowFinish]=useState(false),[finishId,setFinishId]=useState('');
 const donors=showFinish?sources.filter(source=>source.id!==entity.id&&source.kind!=='model'&&source.material):[];
 const labels=new Map<string,number>();for(const source of donors)labels.set(source.name,(labels.get(source.name)??0)+1);
 const finish=donors.find(source=>source.id===finishId)?.material;
 const finishMatches=!!finish&&finish.metallic===material.metallic&&finish.roughness===material.roughness&&finish.emissive.toLowerCase()===material.emissive.toLowerCase();
 return <fieldset disabled={entity.kind==='model'}><legend>Material Studio</legend><button type="button" aria-expanded={showFinish} onClick={()=>setShowFinish(value=>!value)}>Reuse material finish</button>
 {showFinish&&<div role="group" aria-label="Reuse material finish">
 <label>Finish source<select value={finish?finishId:''} onChange={e=>setFinishId(e.target.value)}>
 <option value="">Choose another object</option>{donors.map((source,index)=><option key={source.id} value={source.id}>{(labels.get(source.name)??0)>1?source.name+' (object '+(index+1)+')':source.name}</option>)}</select></label>
 <button type="button" aria-disabled={!finish||finishMatches||entity.kind==='model'} onClick={()=>{
  if(finish&&!finishMatches&&entity.kind!=='model')onChange({...material,metallic:finish.metallic,roughness:finish.roughness,emissive:finish.emissive});
 }}>Apply material finish</button>
 <p className="hint" aria-live="polite">{finishMatches?'This object already has that finish.':donors.length?'Copy metallic, roughness and emission only. Object color, texture and shader stay unchanged.':'No other objects in this level have an authored material finish.'}</p>
 </div>}{(['metallic','roughness'] as const).map(key=><label key={key}>{key} · {material[key].toFixed(2)}<input type="range" min="0" max="1" step=".01" value={material[key]} onChange={e=>onChange({...material,[key]:e.target.valueAsNumber})}/></label>)}<label>Emission<input type="color" value={material.emissive} onChange={e=>onChange({...material,emissive:e.target.value})}/></label><TexturePanel value={material.texture} onChange={texture=>onChange({...material,texture,imageTexture:texture?undefined:material.imageTexture})}/><ImageTexturePanel key={entity.id} value={material.imageTexture} pattern={material.texture} onChange={imageTexture=>onChange({...material,imageTexture,texture:imageTexture?undefined:material.texture})} onError={onError}/><button onClick={()=>onChange({metallic:0,roughness:.65,emissive:'#000000'})}>Reset material</button></fieldset>;
}
