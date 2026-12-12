import {useMemo,useState} from 'react';
import {IKPanel} from './IKPanel';
import {AnimationBlendPanel} from './AnimationBlendPanel';
import {defaultRig,joints,neutralPose,mirrorJointPose,mirrorJointClip,reverseJointClip,captureJointPose,rigDuration,type JointClip,type CharacterRig} from '../core/characterRig';
export function CharacterRigPanel({value,onChange,decorative,preview,onPreview,sources=[]}:{sources?:{id:string;name:string;clip:JointClip}[];value?:CharacterRig;onChange:(r:CharacterRig)=>void;decorative:boolean;preview:number|null;onPreview:(time:number|null)=>void}){
 const rig=value??defaultRig, mirrored=mirrorJointPose(rig.pose);const [time,setTime]=useState(1);const clip=rig.clip,duration=rigDuration(rig);const colors=['skin','hair','clothing','shoes'] as const;
 const [reverseError,setReverseError]=useState('');
 const mirroredClip=useMemo(()=>clip?mirrorJointClip(clip):undefined,[clip]);
 return <fieldset><legend>Character Studio · Appearance and joints</legend><p className="hint">Edit an articulated low-poly character. Joint angles are in degrees. Automatic locomotion is applied to player characters in play mode.</p>
 {colors.map(k=><label key={k}>{k}<input type="color" value={rig[k]} onChange={e=>onChange({...rig,[k]:e.target.value})}/></label>)}
 <label>Limb skinning<select value={rig.skinMode??'rigid'} onChange={e=>onChange({...rig,skinMode:e.target.value as 'rigid'|'weighted'})}><option value="rigid">Articulated blocks</option><option value="weighted">Smooth weighted limbs</option></select></label>
 <label>Hair style<select value={rig.hairStyle} onChange={e=>onChange({...rig,hairStyle:e.target.value as CharacterRig['hairStyle']})}>{['none','short','cap'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label><input type="checkbox" checked={rig.motion} onChange={e=>onChange({...rig,motion:e.target.checked})}/> Automatic walk and jump poses</label>
 {joints.map(j=><label key={j}>{j} · {rig.pose[j]}°<input type="range" min="-120" max="120" step="1" value={rig.pose[j]} onChange={e=>onChange({...rig,pose:{...rig.pose,[j]:e.target.valueAsNumber}})}/></label>)}
 <button onClick={()=>onChange({...rig,pose:{...neutralPose}})}>Reset joint pose</button><button type="button" disabled={mirrored===rig.pose} onClick={()=>{onPreview(null);onChange({...rig,pose:mirrored});}}>Mirror current pose</button><p className="hint">Swap left and right limb poses. Head pitch and saved animation keys stay unchanged.</p><IKPanel pose={rig.pose} onChange={pose=>{onPreview(null);onChange({...rig,pose});}}/>
 <fieldset disabled={!decorative}><legend>Joint animation timeline</legend><p className="hint">Decorative characters only. Edit the joint sliders and capture poses at different times. The preview scrubs both joint and transform timelines.</p>
 {!clip?<button onClick={()=>{onPreview(null);onChange({...rig,clip:captureJointPose(rig,0)});}}>Create joint animation</button>:<>
 <label><input type="checkbox" checked={clip.loop} onChange={e=>onChange({...rig,clip:{...clip,loop:e.target.checked}})}/> Loop joint animation</label>
 <label>Joint key time (seconds)<input type="number" min="0" max="60" step=".1" value={time} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=60)setTime(n);}}/></label>
 <button disabled={clip.keys.length>=128&&!clip.keys.some(k=>k.time===time)} onClick={()=>{onPreview(null);onChange({...rig,clip:captureJointPose(rig,time)});}}>Capture joint pose</button>
 <div className="keyframe-list">{clip.keys.map(k=><div key={k.time}><span>{k.time.toFixed(2)}s</span><button onClick={()=>{onPreview(null);onChange({...rig,pose:{...k.pose}});}}>Load joints</button><button disabled={k.time===0} onClick={()=>onChange({...rig,clip:{...clip,keys:clip.keys.filter(x=>x.time!==k.time)}})}>Delete joint key</button></div>)}</div>
 <button type="button" aria-disabled={mirroredClip===clip} onClick={()=>{
  if(mirroredClip===clip)return;
  onPreview(null);onChange({...rig,clip:mirroredClip});
 }}>Mirror joint animation</button>
 <p className="hint">Swap the left and right limb angles in every saved key. Timing, base pose, and any secondary blend stay unchanged.</p>
 <button type="button" disabled={clip.keys.length<2} onClick={()=>{
  try{
   const reversed=reverseJointClip(clip);
   if(reversed===clip)return;
   setReverseError('');onPreview(null);onChange({...rig,clip:reversed});
  }catch{setReverseError('These key times are too close to reverse without losing a pose.');}
 }}>Reverse joint animation</button>
 <p className="hint">Play the primary joint poses in reverse order. Duration, loop, base pose and the secondary blend stay unchanged.</p>
 {reverseError&&<p role="alert">{reverseError}</p>}
 <label>Joint preview<input type="range" min="0" max={Math.max(.01,duration)} step=".01" value={Math.min(preview??0,duration)} onChange={e=>onPreview(e.target.valueAsNumber)}/></label>
 <button onClick={()=>onPreview(preview===null?0:null)}>{preview===null?'Preview joints':'Stop joint preview'}</button>
 <button onClick={()=>{setReverseError('');onPreview(null);onChange({...rig,clip:undefined});}}>Remove joint animation</button></>}<AnimationBlendPanel rig={rig} sources={sources} onChange={r=>{onPreview(null);onChange(r);}}/>{!clip&&rig.blend&&<><label>Blended preview<input type="range" min="0" max={Math.max(.01,duration)} step=".01" value={Math.min(preview??0,duration)} onChange={e=>onPreview(e.target.valueAsNumber)}/></label><button onClick={()=>onPreview(preview===null?0:null)}>{preview===null?'Preview blend':'Stop blend preview'}</button></>}</fieldset></fieldset>;
}
