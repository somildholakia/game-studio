import {useState} from 'react';
import type {Entity} from '../core/project';
import {defaultTerrain,MAX_EDGE_BLEND,MAX_EDITABLE_TERRAIN_GRID,readTerrain,terrainMeshFits,type TerrainSettings} from '../core/terrain';
export function TerrainPanel({value,sources,onChange,onBake}:{value?:TerrainSettings;sources:readonly Entity[];onChange:(t:TerrainSettings)=>void;onBake:(sample?:boolean)=>void}){
 const [sourceId,setSourceId]=useState('');
 const source=sources.find(entity=>entity.id===sourceId);
 const copied=source?readTerrain(source.terrain):null;
 const unchanged=copied!==null&&JSON.stringify(copied)===JSON.stringify(readTerrain(value));
 const nameCounts=new Map<string,number>();
 for(const item of sources)nameCounts.set(item.name,(nameCounts.get(item.name)??0)+1);
 const t=value??defaultTerrain,exact=terrainMeshFits(t.resolution);const fields:[keyof Omit<TerrainSettings,'edgeBlend'>,string,number,number,number][]=[['resolution','Grid resolution',8,64,1],['seed','Seed',-1000000,1000000,1],['amplitude','Height amplitude',0,5,.05],['frequency','Hill frequency',.25,8,.25]];
 return <fieldset><legend>Terrain Studio · Procedural heightfield</legend><p className="hint">Generate deterministic hills. Player collision follows the triangle surface. Keep terrain axis-aligned and scale positive.</p>
 {sources.length>0&&<details><summary>Reuse a terrain profile</summary>
  <label>Terrain profile source<select value={source?.id??''} onChange={e=>setSourceId(e.target.value)}>
   <option value="">Choose another terrain</option>{sources.map((item,index)=><option key={item.id} value={item.id}>{(nameCounts.get(item.name)??0)>1?item.name+' · terrain '+(index+1):item.name}</option>)}
  </select></label>
  <button type="button" aria-disabled={!copied||unchanged} onClick={()=>{if(copied&&!unchanged)onChange(copied);}}>Copy terrain profile</button>
  <p className="hint" aria-live="polite">{unchanged?'This terrain already has those settings.':'Copies the heightfield settings only. Placement, scale and material stay unchanged.'}</p>
 </details>}
 {fields.map(([key,label,min,max,step])=><label key={key}>{label}<input type="number" min={min} max={max} step={step} value={t[key]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=min&&n<=max&&(!['seed','resolution'].includes(key)||Number.isInteger(n)))onChange({...t,[key]:n});}}/></label>)}
 <label>Edge blend<input type="range" min="0" max={MAX_EDGE_BLEND} step="1" value={t.edgeBlend??0} aria-valuetext={`${t.edgeBlend??0} percent`}
  onChange={e=>{const edgeBlend=e.target.valueAsNumber,{edgeBlend:_,...base}=t;onChange(edgeBlend?{...base,edgeBlend}:base);}}/></label>
 <p className="hint">Fade the perimeter to the terrain's base height. The percentage sets how far the blend reaches in from each edge; 0 preserves the original hills.</p>
 <button onClick={()=>onChange({...t,seed:Math.floor(Math.random()*1000000)})}>Randomize terrain</button><button onClick={()=>onChange({...defaultTerrain})}>Reset terrain</button><button type="button" disabled={!exact} onClick={()=>onBake()}>Create editable mesh copy</button>{!exact&&<button type="button" onClick={()=>onBake(true)}>Create sampled editable mesh copy</button>}
 <p className="hint">{exact?"Copies geometry and placement without changing terrain collision. Move the decorative copy aside before editing its surface.":'The full grid exceeds the editable mesh limit. A sampled '+MAX_EDITABLE_TERRAIN_GRID+' × '+MAX_EDITABLE_TERRAIN_GRID+' copy approximates the visible terrain. The original heightfield and collision stay unchanged.'}</p></fieldset>;
}
