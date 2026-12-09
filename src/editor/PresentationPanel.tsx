import {defaultPresentation,type Presentation} from '../core/presentation';
export function PresentationPanel({value,onChange,disabled}:{value?:Presentation;onChange:(p:Presentation)=>void;disabled:boolean}){
 const p=value??defaultPresentation;
 return <fieldset disabled={disabled}><legend>Game UI and camera</legend><p className="hint">Shared across all levels. Movement always uses world axes. Side view looks along Z, keeping X and height visible.</p>
 <label>Camera mode<select value={p.camera} onChange={e=>onChange({...p,camera:e.target.value as Presentation['camera']})}><option value="follow">Follow</option><option value="overhead">Overhead</option><option value="side">Side-on</option></select></label>
 <label>Camera distance<input type="range" min="4" max="40" step=".5" value={p.distance} onChange={e=>onChange({...p,distance:e.target.valueAsNumber})}/>{p.distance}</label>
 <label>HUD title<input maxLength={100} value={p.hudTitle} onChange={e=>onChange({...p,hudTitle:e.target.value})}/></label>
 <label>HUD text size<select value={p.hudSize??'standard'} onChange={e=>{
  const {hudSize:_,...base}=p;const size=e.target.value;
  onChange(size==='large'||size==='extra-large'?{...base,hudSize:size}:base);
 }}><option value="standard">Standard</option><option value="large">Large</option><option value="extra-large">Extra large</option></select></label>
 <label>HUD text color<input type="color" value={p.hudColor} onChange={e=>onChange({...p,hudColor:e.target.value})}/></label>
 <label><input type="checkbox" checked={!!p.contrastBackdrop} onChange={e=>{
  const {contrastBackdrop:_,...base}=p;
  onChange(e.target.checked?{...base,contrastBackdrop:true}:base);
 }}/> Use solid contrast backdrop</label>
 <p className="hint">Automatic black or white behind HUD text and the timer, whichever gives better contrast.</p>
 {(['showScore','showCollectibles','showMessages','showCounters','showTimer'] as const).map(k=><label key={k}><input type="checkbox" checked={p[k]??false} onChange={e=>onChange({...p,[k]:e.target.checked})}/>{({showScore:'Show score',showCollectibles:'Show collectibles',showMessages:'Show messages',showCounters:'Show named counters',showTimer:'Show level timer'})[k]}</label>)}
 <button onClick={()=>onChange({...defaultPresentation})}>Reset game UI</button></fieldset>;
}
