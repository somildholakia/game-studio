import {useRef,useState} from 'react';
import {canAnimateTransform,capture,copyTranslationPath,mirrorTranslationPath,copyKeyframe,retimeKeyframe,scaleClipDuration,reverseClip,type Clip,type Pose,type Interpolation} from '../core/animation';
import type {Entity} from '../core/project';
const timeLabel=(time:number)=>Number(time.toFixed(2))===time?time.toFixed(2):String(time);
export function AnimationPanel({entity,sources,onChange,onPose,preview,onPreview}:{entity:Entity;sources:Entity[];onChange:(clip:Clip|undefined)=>void;onPose:(pose:Pose)=>void;preview:number|null;onPreview:(time:number|null)=>void}){
 const [time,setTime]=useState(1);const clip=entity.animation;
 const duration=clip?.keys.at(-1)?.time??0;
 const [chosen,setChosen]=useState<number|null>(null),[destination,setDestination]=useState(''),[retimeError,setRetimeError]=useState('');
 const timeInput=useRef<HTMLInputElement>(null),durationInput=useRef<HTMLInputElement>(null);
 const captureTimeInput=useRef<HTMLInputElement>(null);
 const [durationDraft,setDurationDraft]=useState(''),[durationError,setDurationError]=useState('');
 const [chosenCopy,setChosenCopy]=useState<number|null>(null),[copyDestination,setCopyDestination]=useState(''),[copyError,setCopyError]=useState('');
 const copyInput=useRef<HTMLInputElement>(null);
 const [pathSource,setPathSource]=useState(''),[pathError,setPathError]=useState('');
 const [pathCopied,setPathCopied]=useState(false);
 const copiedStatus=useRef<HTMLParagraphElement>(null);
 const eligibleSources=clip||!canAnimateTransform(entity)?[]:sources.filter(source=>{
  const keys=source.animation?.keys;
  return source.id!==entity.id&&canAnimateTransform(source)&&keys?.some(key=>key.position.some((coordinate,axis)=>coordinate!==keys[0].position[axis]));
 });
 const nameCounts=new Map<string,number>();
 for(const source of eligibleSources)nameCounts.set(source.name,(nameCounts.get(source.name)??0)+1);
 const donor=eligibleSources.find(source=>source.id===pathSource);
 function applyTranslationPath(){
  if(clip||!donor?.animation)return;
  try{
   const next=copyTranslationPath(donor.animation,entity);
   setPathCopied(true);setPathError('');onPreview(null);onChange(next);
   requestAnimationFrame(()=>copiedStatus.current?.focus({preventScroll:true}));
  }catch(error){setPathError(error instanceof Error?error.message:String(error));}
 }
 const [reverseError,setReverseError]=useState(''),[mirrorError,setMirrorError]=useState('');
 const canMirror=(axis:0|1|2)=>!!clip?.keys.some(key=>key.position[axis]!==clip.keys[0].position[axis]);
 function mirror(axis:0|1|2){
  if(!clip||!canMirror(axis))return;
  try{const next=mirrorTranslationPath(clip,axis);setMirrorError('');onChange(next);}
  catch(error){setMirrorError(error instanceof Error?error.message:String(error));}
 }
 const copyFrom=clip?.keys.find(key=>key.time===chosenCopy)?.time??clip?.keys[0]?.time;
 function commitCopy(){
  if(!clip||copyFrom===undefined)return;
  try{
   const next=copyKeyframe(clip,copyFrom,Number(copyDestination));
   copyInput.current?.focus({preventScroll:true});
   onChange(next);setCopyDestination('');setCopyError('');
  }catch(error){setCopyError(error instanceof Error?error.message:String(error));}
 }
 const movable=clip?.keys.filter(key=>key.time>0)??[];
 const from=movable.find(key=>key.time===chosen)?.time??movable[0]?.time;
 function commitRetime(){
  if(!clip||from===undefined)return;
  const to=Number(destination);
  try{
   const next=retimeKeyframe(clip,from,to);
   if(next===clip)return;
   timeInput.current?.focus({preventScroll:true});
   if(preview===from)onPreview(to);
   else if(preview!==null&&preview>next.keys.at(-1)!.time)onPreview(next.keys.at(-1)!.time);
   onChange(next);setChosen(to);setDestination('');setRetimeError('');
  }catch(error){setRetimeError(error instanceof Error?error.message:String(error));}
 }
 function removeKey(at:number){
  if(!clip||at<=0)return;
  const keys=clip.keys.filter(key=>key.time!==at);
  const end=keys.at(-1)!.time;
  captureTimeInput.current?.focus({preventScroll:true});
  if(preview!==null&&preview>end)onPreview(end);
  onChange({...clip,keys});
 }
 function commitDuration(){
  if(!clip||duration<=0)return;
  const nextDuration=Number(durationDraft);
  try{
   const next=scaleClipDuration(clip,nextDuration);
   if(next===clip)return;
   durationInput.current?.focus({preventScroll:true});
   if(preview!==null)onPreview(Math.min(1,Math.max(0,preview/duration))*nextDuration);
   const index=clip.keys.findIndex(key=>key.time===from);
   setChosen(index<0?null:next.keys[index].time);
   setDestination('');setRetimeError('');
   onChange(next);setDurationDraft('');setDurationError('');
  }catch(error){setDurationError(error instanceof Error?error.message:String(error));}
 }
 return <fieldset disabled={!canAnimateTransform(entity)}><legend>Animation Studio · Transform timeline</legend><p className="hint">Animate decorative objects. Capture the current transform, then move or rotate the object and capture another pose.</p>
 {!clip?<><button onClick={()=>{setPathCopied(false);onChange(capture(entity,0));}}>Create animation at 0s</button>
 {eligibleSources.length>0&&<details><summary>Reuse a movement path</summary>
  <p className="hint">Copy another object's movement relative to this object's current position. Keep this object's rotation and scale, and inherit the source's timing and loop settings.</p>
  <label>Movement path source<select value={donor?.id??''} onChange={event=>{setPathSource(event.target.value);setPathError('');}}>
   <option value="">Select an object</option>
   {eligibleSources.map((source,index)=><option key={source.id} value={source.id}>{source.name}{(nameCounts.get(source.name)??0)>1?` (object ${index+1})`:''}</option>)}
  </select></label>
  <button type="button" disabled={!donor} onClick={applyTranslationPath}>Copy movement path</button>
  {pathError&&<p role="alert">{pathError}</p>}
 </details>}</>:<>
 {pathCopied&&<p role="status" ref={copiedStatus} tabIndex={-1}>Movement path copied. Preview it below.</p>}
 <label><input type="checkbox" checked={clip.loop} onChange={e=>onChange({...clip,loop:e.target.checked})}/> Loop during play</label>
 <label>Interpolation<select aria-label="Interpolation" value={clip.interpolation??'linear'} onChange={e=>onChange({...clip,interpolation:e.target.value as Interpolation})}><option value="linear">Linear</option><option value="smooth">Ease in and out</option><option value="step">Stepped</option></select></label>
 <label><input type="checkbox" checked={clip.pingPong??false} disabled={!clip.loop} onChange={e=>onChange({...clip,pingPong:e.target.checked})}/> Ping-pong loop</label>
 <label>Keyframe time (seconds)<input ref={captureTimeInput} type="number" min="0" max="60" step=".1" value={time} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=60)setTime(n);}}/></label>
 <button disabled={clip.keys.length>=128&&!clip.keys.some(k=>k.time===time)} onClick={()=>onChange(capture(entity,time))}>Capture pose</button>
 <div className="keyframe-list">{clip.keys.map(k=><div key={k.time}><span>{timeLabel(k.time)}s</span><button type="button" aria-label={'Preview keyframe at '+timeLabel(k.time)+'s'} aria-current={preview===k.time?'true':undefined} onClick={()=>onPreview(k.time)}>Preview</button><button onClick={()=>{onPreview(null);onPose({position:[...k.position],rotation:[...k.rotation],scale:[...k.scale]});}}>Load pose</button><button disabled={k.time===0} onClick={()=>removeKey(k.time)}>Delete</button></div>)}</div>
 {from!==undefined&&<fieldset><legend>Retime keyframe</legend>
  <label>Existing keyframe<select value={from} onChange={event=>{setChosen(Number(event.target.value));setDestination('');setRetimeError('');}}>
   {movable.map(key=><option key={key.time} value={key.time}>{key.time}s</option>)}
  </select></label>
  <label>New keyframe time (seconds)<input ref={timeInput} type="number" min="0" max="60" step="any" value={destination}
   onChange={event=>{setDestination(event.target.value);setRetimeError('');}}/></label>
  <button type="button" disabled={!destination||Number(destination)===from} onClick={commitRetime}>Move keyframe</button>
  <p className="hint">Move an existing pose without recapturing it. The starting pose stays at 0s.</p>
  {retimeError&&<p role="alert">{retimeError}</p>}
 </fieldset>}
 <details><summary>Copy keyframe to another time</summary>
  <p className="hint">Repeat a pose or hold it until a later time without editing the object. Copying never replaces another keyframe.</p>
  <label>Pose to copy<select value={copyFrom} onChange={event=>{setChosenCopy(Number(event.target.value));setCopyError('');}}>
   {clip.keys.map(key=><option key={key.time} value={key.time}>{key.time}s</option>)}
  </select></label>
  <label>Copy to time (seconds)<input ref={copyInput} type="number" min="0" max="60" step="any" value={copyDestination}
   onChange={event=>{setCopyDestination(event.target.value);setCopyError('');}}/></label>
  <button type="button" disabled={!copyDestination} onClick={commitCopy}>Copy keyframe</button>
  {copyError&&<p role="alert">{copyError}</p>}
 </details>
 {duration>0&&<details><summary>Scale clip duration</summary>
  <p className="hint">Current duration: {duration}s. Changing it keeps the spacing between poses proportional.</p>
  <label>New clip duration (seconds)<input ref={durationInput} type="number" min="0" max="60" step="any" value={durationDraft}
   onChange={event=>{setDurationDraft(event.target.value);setDurationError('');}}/></label>
  <button type="button" disabled={!durationDraft||Number(durationDraft)===duration} onClick={commitDuration}>Scale clip</button>
  {durationError&&<p role="alert">{durationError}</p>}
 </details>}
 {duration>0&&<details><summary>Reverse clip direction</summary>
  <p className="hint">Swap the start and end poses and reflect all keyframe times. Duration, interpolation, loop, and object placement stay the same.</p>
  <button type="button" onClick={()=>{
   try{
    const next=reverseClip(clip);
    onChange(next);setChosen(null);setChosenCopy(null);setDestination('');setCopyDestination('');setRetimeError('');setCopyError('');setReverseError('');
   }catch(error){setReverseError(error instanceof Error?error.message:String(error));}
  }}>Reverse keyframe order</button>
  {reverseError&&<p role="alert">{reverseError}</p>}
 </details>}
 {duration>0&&<details><summary>Mirror a movement path</summary>
  <p className="hint">Reflect positions around the first keyframe. Other axes, orientation, scale and timing stay unchanged.</p>
  <button type="button" aria-disabled={!canMirror(0)} onClick={()=>mirror(0)}>Mirror path on X</button>
  <button type="button" aria-disabled={!canMirror(1)} onClick={()=>mirror(1)}>Mirror path on Y</button>
  <button type="button" aria-disabled={!canMirror(2)} onClick={()=>mirror(2)}>Mirror path on Z</button>
  {mirrorError&&<p role="alert">{mirrorError}</p>}
 </details>}
 <label>Preview · {timeLabel(preview??0)}s<input type="range" aria-valuetext={timeLabel(preview??0)+' seconds'} min="0" max={Math.max(.01,duration)} step=".01" value={Math.min(preview??0,duration)} onChange={e=>onPreview(e.target.valueAsNumber)}/></label>
 <button onClick={()=>onPreview(preview===null?0:null)}>{preview===null?'Preview pose':'Stop preview'}</button>
 <button onClick={()=>{setPathCopied(false);onPreview(null);onChange(undefined);}}>Remove animation</button></>}</fieldset>;
}
