import {defaultPatrol,MAX_PATROL_START_DELAY,type Patrol} from '../runtime/patrol';
import type {Vec3} from '../core/project';
export function PatrolPanel({value,onChange}:{value?:Patrol;onChange:(p:Patrol|undefined)=>void}){
 return <fieldset><legend>Moving gameplay object</legend><label><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?structuredClone(defaultPatrol):undefined)}/> Enable patrol</label>
 {value&&<><p className="hint">Move from the authored position to a destination during play. Collision triggers and one-way platform supports move with the object.</p><label>Movement pattern<select value={value.mode??'round-trip'} onChange={e=>{
  const {mode:_,...path}=value;
  onChange(e.target.value==='once'?{...path,mode:'once'}:path);
 }}><option value="round-trip">Repeat round trip</option><option value="once">One way, then hold</option></select></label><label>{value.mode==='once'?'Travel time (seconds)':'Round trip (seconds)'}<input type="number" min=".5" max="120" step=".5" value={value.period} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=.5&&n<=120)onChange({...value,period:n});}}/></label>
 <label>Start delay (seconds)<input type="number" min="0" max={MAX_PATROL_START_DELAY} step=".1" value={value.startDelay??0} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=MAX_PATROL_START_DELAY){const {startDelay:_,...path}=value;onChange(n?{...path,startDelay:n}:path);}}}/></label>
 <p className="hint">Wait at the authored position once at level start, then begin movement. A one-way object stays at its destination until the level restarts.</p>
 <fieldset><legend>Destination offset</legend>{value.offset.map((n,i)=><label key={i}>{['X','Y','Z'][i]}<input type="number" min="-100" max="100" step=".1" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&Math.abs(v)<=100){const offset=[...value.offset] as Vec3;offset[i]=v;onChange({...value,offset});}}}/></label>)}</fieldset></>}
 </fieldset>;
}
