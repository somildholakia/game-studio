import {useState} from 'react';
import {defaultUvTransform,projections,readUvTransform,uvTransformBounds,uvTurns,type Projection,type UvTransform} from '../core/uv';

const fields=[
 {key:'scaleU',label:'U scale',bounds:uvTransformBounds.scale},
 {key:'scaleV',label:'V scale',bounds:uvTransformBounds.scale},
 {key:'offsetU',label:'U offset',bounds:uvTransformBounds.offset},
 {key:'offsetV',label:'V offset',bounds:uvTransformBounds.offset},
] as const;
const toDraft=(value:Readonly<UvTransform>)=>({scaleU:String(value.scaleU),scaleV:String(value.scaleV),offsetU:String(value.offsetU),offsetV:String(value.offsetV),rotation:String(value.rotation),flipU:!!value.flipU,flipV:!!value.flipV});
const equal=(a:Readonly<UvTransform>,b:Readonly<UvTransform>)=>fields.every(({key})=>a[key]===b[key])&&a.rotation===b.rotation&&!!a.flipU===!!b.flipU&&!!a.flipV===!!b.flipV;

export function MeshUvPanel({projection,value,onProjection,onChange}:{projection?:Projection;value?:UvTransform;onProjection:(p:Projection)=>void;onChange:(v:UvTransform|undefined)=>void}){
 const [source,setSource]=useState(value),[draft,setDraft]=useState(()=>toDraft(value??defaultUvTransform));
 if(value!==source){setSource(value);setDraft(toDraft(value??defaultUvTransform));}
 return <fieldset>
  <legend>Mesh texture placement</legend>
  <label>UV projection<select value={projection??'auto'} onChange={e=>onProjection(e.target.value as Projection)}>{projections.map(p=><option key={p}>{p}</option>)}</select></label>
  <p className="hint">Scale, rotate and mirror around the center of the projection, then shift it. One offset unit equals a full texture tile before material repeats.</p>
  <form onSubmit={e=>{
   e.preventDefault();
   const next=readUvTransform({scaleU:Number(draft.scaleU),scaleV:Number(draft.scaleV),offsetU:Number(draft.offsetU),offsetV:Number(draft.offsetV),rotation:Number(draft.rotation),flipU:draft.flipU,flipV:draft.flipV});
   if(!equal(next,value??defaultUvTransform))onChange(equal(next,defaultUvTransform)?undefined:next);
  }}>
   {fields.map(({key,label,bounds:[min,max]})=><label key={key}>{label}<input type="number" required min={min} max={max} step="any" value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}
   <label>UV rotation<select value={draft.rotation} onChange={e=>setDraft({...draft,rotation:e.target.value})}>{uvTurns.map(angle=><option value={angle} key={angle}>{angle}°</option>)}</select></label>
   <label><input type="checkbox" checked={draft.flipU} onChange={e=>setDraft({...draft,flipU:e.target.checked})}/> Mirror texture horizontally</label>
   <label><input type="checkbox" checked={draft.flipV} onChange={e=>setDraft({...draft,flipV:e.target.checked})}/> Mirror texture vertically</label>
   <button type="submit">Apply UV placement</button>
   <button type="button" onClick={()=>{setDraft(toDraft(defaultUvTransform));if(value)onChange(undefined);}}>Reset UV placement</button>
  </form>
 </fieldset>;
}
