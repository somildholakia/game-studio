import {defaultPatrol,MAX_PATROL_OFFSET,MAX_PATROL_START_DELAY,type Patrol} from '../runtime/patrol';
import {useState} from 'react';
import type {Entity,Vec3} from '../core/project';
export function PatrolPanel({value,position,sources,onChange,onSwap}:{value?:Patrol;position:Vec3;sources:Entity[];onChange:(p:Patrol|undefined)=>void;onSwap:(position:Vec3,patrol:Patrol)=>void}){
 const [sourceId,setSourceId]=useState(''),[destinationId,setDestinationId]=useState(''),[markerPickerOpen,setMarkerPickerOpen]=useState(false);
 const donors=sources.filter(entity=>entity.patrol&&(entity.role==='platform'||entity.role==='hazard'||entity.role==='collectible'));
 const named=new Map<string,number>();for(const donor of donors)named.set(donor.name,(named.get(donor.name)??0)+1);
 const source=donors.find(entity=>entity.id===sourceId)?.patrol;
 const unchanged=source&&value&&source.period===value.period&&source.easing===value.easing&&(source.startDelay??0)===(value.startDelay??0)&&(source.mode??'round-trip')===(value.mode??'round-trip')&&source.offset.every((n,i)=>n===value.offset[i]);
 const destination=value?position.map((coordinate,axis)=>coordinate+value.offset[axis]) as Vec3:undefined;
 const reachable=destination?.every(coordinate=>Number.isFinite(coordinate)&&Math.abs(coordinate)<=100000);
 const marker=sources.find(entity=>entity.id===destinationId);
 const markerNames=new Map<string,number>();if(markerPickerOpen)for(const entity of sources)markerNames.set(entity.name,(markerNames.get(entity.name)??0)+1);
 const markerOffset=marker?.position.map((coordinate,axis)=>coordinate-position[axis]) as Vec3|undefined;
 const markerInRange=!!markerOffset?.every(n=>Number.isFinite(n)&&Math.abs(n)<=MAX_PATROL_OFFSET);
 const markerUnchanged=!!value&&!!markerOffset?.every((n,axis)=>n===value.offset[axis]);
 function setDestination(){
  if(!value||!markerOffset||!markerInRange||markerUnchanged)return;
  onChange({...value,offset:markerOffset});
 }
 const canSwap=!!reachable&&!!value?.offset.some(n=>n!==0);
 function swap(){
  if(!canSwap||!destination||!value)return;
  onSwap(destination,{...value,offset:value.offset.map(n=>n===0?0:-n) as Vec3});
 }
 function mirror(axis:0|2){
  if(!value?.offset[axis])return;
  const offset=[...value.offset] as Vec3;
  offset[axis]=-offset[axis];
  onChange({...value,offset});
 }
 return <fieldset><legend>Moving gameplay object</legend><label><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?structuredClone(defaultPatrol):undefined)}/> Enable patrol</label>
 {donors.length>0&&<><label>Copy patrol from<select value={source?sourceId:''} onChange={e=>setSourceId(e.target.value)}><option value="">Choose another moving object</option>{donors.map((entity,i)=><option key={entity.id} value={entity.id}>{(named.get(entity.name)??0)>1?entity.name+' (object '+(i+1)+')':entity.name}</option>)}</select></label>
 <button type="button" aria-disabled={!source||!!unchanged} onClick={()=>{if(source&&!unchanged)onChange(structuredClone(source));}}>Apply copied patrol</button><p className="hint">Copy movement settings only. The destination object keeps its own start position and gameplay role.</p></>}
 {value&&<><p className="hint">Move from the authored position to a destination during play. Collision triggers and one-way platform supports move with the object.</p><label>Movement pattern<select value={value.mode??'round-trip'} onChange={e=>{
  const {mode:_,...path}=value;
  onChange(e.target.value==='once'?{...path,mode:'once'}:path);
 }}><option value="round-trip">Repeat round trip</option><option value="once">One way, then hold</option></select></label><label>{value.mode==='once'?'Travel time (seconds)':'Round trip (seconds)'}<input type="number" min=".5" max="120" step=".5" value={value.period} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=.5&&n<=120)onChange({...value,period:n});}}/></label>
 <label>Motion easing<select value={value.easing??'linear'} onChange={e=>{
  const {easing:_,...path}=value;
  onChange(e.target.value==='smooth'?{...path,easing:'smooth'}:path);
 }}><option value="linear">Constant speed</option><option value="smooth">Ease in and out</option></select></label>
 <label>Start delay (seconds)<input type="number" min="0" max={MAX_PATROL_START_DELAY} step=".1" value={value.startDelay??0} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=MAX_PATROL_START_DELAY){const {startDelay:_,...path}=value;onChange(n?{...path,startDelay:n}:path);}}}/></label>
 <p className="hint">Wait at the authored position once at level start, then begin movement. A one-way object stays at its destination until the level restarts.</p>
 <fieldset><legend>Destination offset</legend>{value.offset.map((n,i)=><label key={i}>{['X','Y','Z'][i]}<input type="number" min={-MAX_PATROL_OFFSET} max={MAX_PATROL_OFFSET} step=".1" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&Math.abs(v)<=MAX_PATROL_OFFSET){const offset=[...value.offset] as Vec3;offset[i]=v;onChange({...value,offset});}}}/></label>)}
 {sources.length>0&&<details onToggle={event=>setMarkerPickerOpen(event.currentTarget.open)}><summary>Set destination from another object</summary>{markerPickerOpen&&<>
 <label>Destination marker<select value={marker?.id??''} onChange={e=>setDestinationId(e.target.value)}>
  <option value="">Choose an object in this level</option>{sources.map((entity,index)=><option key={entity.id} value={entity.id}>{(markerNames.get(entity.name)??0)>1?entity.name+' (object '+(index+1)+')':entity.name}</option>)}
 </select></label>
 <button type="button" aria-disabled={!markerInRange||markerUnchanged} onClick={setDestination}>Use marker position</button>
 <p className="hint" aria-live="polite" aria-atomic="true">{marker&&!markerInRange?`This marker is more than ${MAX_PATROL_OFFSET} scene units away on at least one axis.`:markerUnchanged?'The patrol already ends at this position.':'Copy the marker’s current position. Moving the marker later will not move the patrol’s destination.'}</p>
 </>}</details>}
 <button type="button" aria-disabled={!canSwap} onClick={swap}>Swap patrol start and destination</button>
 <p className="hint">{!reachable?"The destination is outside the editable scene bounds.":"Swap the same two endpoints in one edit. The start delay will happen at the new start."}</p>
 <button type="button" aria-disabled={!value.offset[0]} onClick={()=>mirror(0)}>Mirror patrol on X</button>
 <button type="button" aria-disabled={!value.offset[2]} onClick={()=>mirror(2)}>Mirror patrol on Z</button>
 <p className="hint">Flip one horizontal destination offset around this object's start position. Timing and the other offsets do not change.</p>
 </fieldset></>}
 </fieldset>;
}
