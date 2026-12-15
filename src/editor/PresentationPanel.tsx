import {defaultPresentation,type Presentation} from '../core/presentation';
const {camera:defaultCamera,distance:defaultDistance,...defaultHud}=defaultPresentation;
const hudKeys=Object.keys(defaultHud) as (keyof typeof defaultHud)[];
export function PresentationPanel({value,onChange,disabled}:{value?:Presentation;onChange:(p:Presentation)=>void;disabled:boolean}){
 const p=value??defaultPresentation;
 const resetCamera=p.camera!==defaultCamera||p.distance!==defaultDistance;
 const resetHud=hudKeys.some(key=>(p[key]??false)!==defaultHud[key])||p.showLives===false||!!p.contrastBackdrop||p.hudSize!==undefined||p.hudPosition!==undefined;
 return <fieldset disabled={disabled}><legend>Game UI and camera</legend><p className="hint">Shared across all levels. Movement always uses world axes. Side-on along Z shows X and height; side-on along X shows Z and height.</p>
 <label>Camera mode<select value={p.camera} onChange={e=>onChange({...p,camera:e.target.value as Presentation['camera']})}><option value="follow">Follow</option><option value="overhead">Overhead</option><option value="side">Side-on along Z</option><option value="side-x">Side-on along X</option></select></label>
 <label>Camera distance<input type="range" min="4" max="40" step=".5" value={p.distance} onChange={e=>onChange({...p,distance:e.target.valueAsNumber})}/>{p.distance}</label>
 <label>HUD title<input maxLength={100} value={p.hudTitle} onChange={e=>onChange({...p,hudTitle:e.target.value})}/></label>
 <label>HUD text size<select value={p.hudSize??'standard'} onChange={e=>{
  const {hudSize:_,...base}=p;const size=e.target.value;
  onChange(size==='large'||size==='extra-large'?{...base,hudSize:size}:base);
 }}><option value="standard">Standard</option><option value="large">Large</option><option value="extra-large">Extra large</option></select></label>
 <label>HUD position<select value={p.hudPosition??'top-left'} onChange={e=>{
  const {hudPosition:_,...base}=p;
  onChange(e.target.value==='top-right'?{...base,hudPosition:'top-right'}:base);
 }}><option value="top-left">Top left</option><option value="top-right">Top right</option></select></label>
 <label>HUD text color<input type="color" value={p.hudColor} onChange={e=>onChange({...p,hudColor:e.target.value})}/></label>
 <label><input type="checkbox" checked={!!p.contrastBackdrop} onChange={e=>{
  const {contrastBackdrop:_,...base}=p;
  onChange(e.target.checked?{...base,contrastBackdrop:true}:base);
 }}/> Use solid contrast backdrop</label>
 <p className="hint">Automatic black or white behind HUD text and the timer, whichever gives better contrast.</p>
 {(['showScore','showCollectibles','showMessages','showCounters','showTimer'] as const).map(k=><label key={k}><input type="checkbox" checked={p[k]??false} onChange={e=>onChange({...p,[k]:e.target.checked})}/>{({showScore:'Show score',showCollectibles:'Show collectibles',showMessages:'Show messages',showCounters:'Show named counters',showTimer:'Show level timer'})[k]}</label>)}
 <label><input type="checkbox" checked={p.showLives!==false} onChange={e=>{
  const {showLives:_,...base}=p;
  onChange(e.target.checked?base:{...base,showLives:false});
 }}/> Show lives counter</label>
 <p className="hint">Only changes the HUD. Limited lives and game-over rules still apply.</p>
 <button type="button" aria-disabled={!resetHud} onClick={()=>{if(!disabled&&resetHud)onChange({...defaultHud,camera:p.camera,distance:p.distance});}}>Reset HUD only</button>
 <button type="button" aria-disabled={!resetCamera} onClick={()=>{if(!disabled&&resetCamera)onChange({...p,camera:defaultCamera,distance:defaultDistance});}}>Reset camera only</button></fieldset>;
}
