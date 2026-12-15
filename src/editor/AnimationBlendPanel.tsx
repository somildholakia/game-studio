import {useState} from 'react';
import {joints,readJointClip,retargetJointClip,type CharacterRig,type JointClip} from '../core/characterRig';
export function AnimationBlendPanel({rig,sources,onChange}:{rig:CharacterRig;sources:{id:string;name:string;clip:JointClip}[];onChange:(r:CharacterRig)=>void}){
 const [source,setSource]=useState(''),[raw,setRaw]=useState(''),[mapping,setMapping]=useState(JSON.stringify(Object.fromEntries(joints.map(j=>[j,{source:j,sign:1,offset:0}])),null,2)),[error,setError]=useState('');
 const chosen=sources.find(item=>item.id===source);
 const sourceNameCounts=new Map<string,number>(),sourceNameOccurrences=new Map<string,number>();
 for(const item of sources)sourceNameCounts.set(item.name,(sourceNameCounts.get(item.name)??0)+1);
 const sourceLabels=sources.map(item=>{
  const ordinal=(sourceNameOccurrences.get(item.name)??0)+1;sourceNameOccurrences.set(item.name,ordinal);
  return {item,label:(sourceNameCounts.get(item.name)??0)>1?item.name+' (character '+ordinal+')':item.name};
 });
 const alreadyAttached=!!chosen&&!!rig.blend&&JSON.stringify(chosen.clip)===JSON.stringify(rig.blend.clip);
 const attach=(clip:JointClip)=>onChange({...rig,blend:{clip,weight:rig.blend?.weight??.5,speed:rig.blend?.speed??1}});
 const safe=(f:()=>void)=>{try{f();setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}};
 return <fieldset><legend>Animation blending and retargeting</legend><p className="hint">Blend a second joint clip into the primary timeline or rest pose. Copy a clip from another character; canonical joint angles adapt to the receiving character's proportions.</p>
 <label>Source character<select value={chosen?.id??''} onChange={e=>setSource(e.target.value)}><option value="">Choose a character clip</option>{sourceLabels.map(({item,label})=><option value={item.id} key={item.id}>{label}</option>)}</select></label>
 <button type="button" disabled={!chosen} aria-disabled={!chosen||alreadyAttached} onClick={()=>{if(chosen&&!alreadyAttached)safe(()=>attach(readJointClip(chosen.clip)));}}>Retarget character clip</button>
 {alreadyAttached&&<p className="hint">This clip is already attached. Blend weight and speed are unchanged.</p>}
 <details><summary>Import named joint channels</summary><p className="hint">Import scalar joint animation JSON with time, loop and named pose channels. Map each target joint to a source name, sign and offset in degrees.</p><label>Source clip JSON<textarea aria-label="Source clip JSON" rows={5} maxLength={100000} value={raw} onChange={e=>setRaw(e.target.value)}/></label><label>Joint mapping JSON<textarea aria-label="Joint mapping JSON" rows={8} maxLength={10000} value={mapping} onChange={e=>setMapping(e.target.value)}/></label><button disabled={!raw.trim()} onClick={()=>safe(()=>attach(retargetJointClip(JSON.parse(raw),JSON.parse(mapping))))}>Import retargeted clip</button></details>
 {rig.blend&&<><p>Secondary clip · {rig.blend.clip.keys.length} keys</p><label>Blend weight<input type="range" min="0" max="1" step=".05" value={rig.blend.weight} onChange={e=>onChange({...rig,blend:{...rig.blend!,weight:e.target.valueAsNumber}})}/></label><label>Secondary speed<input type="number" min=".25" max="4" step=".25" value={rig.blend.speed} onChange={e=>{const n=e.target.valueAsNumber;if(n>=.25&&n<=4)onChange({...rig,blend:{...rig.blend!,speed:n}});}}/></label><button onClick={()=>onChange({...rig,blend:undefined})}>Remove secondary clip</button></>}{error&&<p role="alert">{error}</p>}</fieldset>;
}

