import {importWav,exportNormalizedWav} from '../runtime/wav';
import {useEffect,useRef,useState} from 'react';
import {cues,defaultAudio,createAudio,type AudioSettings,type Cue,type Tone} from '../runtime/audio';
export function AudioPanel({value,onChange,disabled}:{value?:AudioSettings;onChange:(a:AudioSettings)=>void;disabled:boolean}){
 const audio=value??defaultAudio;const [cue,setCue]=useState<Cue>('collect'),[toneSource,setToneSource]=useState<Cue|''>(''),[wavSource,setWavSource]=useState<Cue|''>('');const [error,setError]=useState('');const preview=useRef<ReturnType<typeof createAudio>|null>(null);const latest=useRef(value),alive=useRef(true),blocked=useRef(disabled);latest.current=value;blocked.current=disabled;const [busy,setBusy]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;preview.current?.dispose();};},[]);
 const auditionId=useRef(0),wavInput=useRef<HTMLInputElement>(null),importButton=useRef<HTMLButtonElement>(null),importing=useRef(false),importId=useRef(0);
 const [importStatus,setImportStatus]=useState(''),[removedCue,setRemovedCue]=useState<Cue>();
 const [previewState,setPreviewState]=useState<'idle'|'starting'|'playing'>('idle');
 function cancelAudition(){auditionId.current++;preview.current?.stop();setPreviewState('idle');}
 useEffect(()=>{if(disabled)cancelAudition();},[disabled]);
 async function audition(fallback=false){
  cancelAudition();const id=auditionId.current;setPreviewState('starting');
  try{
   const player=preview.current??=createAudio();await player.unlock();
   if(!alive.current||blocked.current||id!==auditionId.current)return;
   const started=player.play({...audio,enabled:true,...(fallback?{samples:undefined}:{})},cue,()=>{
    if(alive.current&&id===auditionId.current)setPreviewState('idle');
   });
   setPreviewState(started?'playing':'idle');setError('');
  }catch{if(alive.current&&id===auditionId.current){setPreviewState('idle');setError('Audio is unavailable in this browser.');}}
 }
 const tone=audio.tones[cue]??defaultAudio.tones[cue];const sample=audio.samples?.[cue];function update(patch:Partial<Tone>){onChange({...audio,tones:{...audio.tones,[cue]:{...tone,...patch}}});}
 const sourceTone=toneSource&&toneSource!==cue?(audio.tones[toneSource]??defaultAudio.tones[toneSource]):null;
 const matchingTone=!!sourceTone&&sourceTone.frequency===tone.frequency&&sourceTone.duration===tone.duration&&sourceTone.wave===tone.wave;
 function copyTone(){
  if(blocked.current||importing.current||!sourceTone||matchingTone)return;
  cancelAudition();
  onChange({...audio,tones:{...audio.tones,[cue]:{...sourceTone}}});
 }
 const eligibleWavs=cues.filter(source=>source!==cue&&audio.samples?.[source]);
 const chosenWav=wavSource&&eligibleWavs.includes(wavSource)?audio.samples?.[wavSource]:undefined;
 function copyWav(){
  if(blocked.current||importing.current||sample||!chosenWav)return;
  cancelAudition();setError('');
  setRemovedCue(undefined);onChange({...audio,samples:{...audio.samples,[cue]:{...chosenWav}}});
 }
 function removeSample(button:HTMLButtonElement){
  if(blocked.current||importing.current||!sample)return;
  const {samples:prior,...base}=audio,samples={...prior};
  delete samples[cue];
  cancelAudition();setError('');
  if(button.ownerDocument.activeElement===button)importButton.current?.focus({preventScroll:true});
  onChange({...base,...(Object.keys(samples).length?{samples}:{})});
  setImportStatus('');setRemovedCue(cue);
 }
 function downloadSample(){
  if(!sample)return;
  try{
   const bytes=exportNormalizedWav(sample);
   const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
   try{const link=document.createElement('a');link.href=url;link.download=cue+'-normalized.wav';link.click();setError('');}
   finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch(err){setError(String(err));}
 }
 async function readEffect(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||importing.current||blocked.current)return;
  const id=++importId.current;importing.current=true;setBusy(true);setError('');setImportStatus('');setRemovedCue(undefined);
  try{
   if(file.size>512000)throw Error('WAV exceeds size limit');
   const bytes=await file.arrayBuffer();
   if(!alive.current||blocked.current||id!==importId.current)return;
   const next=importWav(file.name,new Uint8Array(bytes));
   if(latest.current!==value)throw Error('Audio settings changed during import. Try again.');
   onChange({...audio,samples:{...audio.samples,[cue]:next}});
   setError('');
  }catch(err){if(alive.current&&!blocked.current&&id===importId.current)setError(String(err));}
  finally{if(id===importId.current){importing.current=false;if(alive.current)setBusy(false);}}
 }
 const status=!sample&&removedCue===cue?`WAV removed from ${cue}. This event now uses its synthesized tone.`:importStatus;
 return <fieldset disabled={disabled}><legend>Audio Studio · Event sounds</legend><label><input type="checkbox" checked={audio.enabled} onChange={e=>onChange({...audio,enabled:e.target.checked})}/> Enable game sounds</label>
 <label>Master volume<input type="range" min="0" max="1" step=".01" value={audio.volume} onChange={e=>onChange({...audio,volume:e.target.valueAsNumber})}/></label>
 <label>Sound event<select value={cue} onChange={e=>{cancelAudition();setCue(e.target.value as Cue);setToneSource('');setWavSource('');setRemovedCue(undefined);
  if(importing.current){importId.current++;importing.current=false;setBusy(false);setImportStatus('WAV import canceled because the sound event changed.');}else setImportStatus('');
  setError('');}}>{cues.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Event sound volume<input type="range" min="0" max="1" step=".05" value={audio.cueVolumes?.[cue]??1}
  aria-valuetext={Math.round((audio.cueVolumes?.[cue]??1)*100)+' percent'}
  onChange={e=>{
   cancelAudition();
   const {cueVolumes:prior,...base}=audio,levels={...prior};
   const value=e.target.valueAsNumber;
   if(value===1)delete levels[cue];else levels[cue]=value;
   onChange({...base,...(Object.keys(levels).length?{cueVolumes:levels}:{})});
  }}/></label>
 <p className="hint">Balances this event's WAV or synthesized tone against master volume. Zero mutes only this event.</p>
 <button ref={importButton} type="button" aria-label="Import WAV effect" aria-busy={busy} aria-disabled={busy} onClick={()=>{if(!importing.current)wavInput.current?.click();}}>{busy?'Importing…':'Import WAV effect'}</button>
 <p className={status?'hint':undefined} style={!status?{margin:0}:undefined} aria-live="polite" aria-atomic="true">{status}</p>
 <input ref={wavInput} hidden type="file" accept=".wav,audio/wav" disabled={busy} onChange={e=>void readEffect(e.currentTarget)}/>{sample&&<><p>{sample.name}</p><button type="button" onClick={downloadSample}>Download normalized WAV</button><button type="button" aria-disabled={busy} onClick={event=>removeSample(event.currentTarget)}>Remove WAV effect</button></>}<p className="hint">PCM16 WAV effects up to 2 seconds, converted to 16 kHz mono. An imported effect overrides the synthesized tone for that event.</p>{eligibleWavs.length>0&&<details><summary>Reuse imported WAV</summary>
  <label>WAV source event<select value={chosenWav?wavSource:''} onChange={event=>setWavSource(event.target.value as Cue|'')}>
   <option value="">Choose another event</option>{eligibleWavs.map(source=><option key={source}>{source}</option>)}
  </select></label>
  <button type="button" aria-disabled={!!sample||!chosenWav||busy} onClick={copyWav}>Copy WAV into empty event</button>
  <p className="hint" aria-live="polite" aria-atomic="true">{sample?'This event already has a WAV. Remove it to reuse a different effect.':'Copies the selected event’s imported WAV into this slot. All tone and volume settings stay unchanged.'}</p>
 </details>}<fieldset><legend>{sample?'Synthesized fallback (WAV stays active)':'Synthesized tone'}</legend><label>Frequency (Hz)<input type="range" min="40" max="2000" step="1" value={tone.frequency} onChange={e=>update({frequency:e.target.valueAsNumber})}/>{tone.frequency}</label>
 <label>Duration (seconds)<input type="range" min=".03" max="1" step=".01" value={tone.duration} onChange={e=>update({duration:e.target.valueAsNumber})}/>{tone.duration}</label>
 <label>Waveform<select value={tone.wave} onChange={e=>update({wave:e.target.value as OscillatorType})}>{['sine','triangle','square','sawtooth'].map(w=><option key={w}>{w}</option>)}</select></label>
 <details><summary>Copy a synthesized tone</summary>
  <label>Tone source<select value={toneSource} onChange={event=>setToneSource(event.target.value as Cue|'')}>
   <option value="">Choose another event</option>{cues.filter(event=>event!==cue).map(event=><option key={event}>{event}</option>)}
  </select></label>
  <button type="button" aria-disabled={!sourceTone||matchingTone||busy} onClick={copyTone}>Copy tone into this event</button>
  <p className="hint" aria-live="polite" aria-atomic="true">{matchingTone?'This event already has the selected tone.':'Copies frequency, duration, and waveform only. Imported WAV effects stay assigned.'}</p>
 </details></fieldset>
 <button type="button" onClick={()=>void audition()}>Preview sound</button>
 <button type="button" aria-disabled={previewState==='idle'} onClick={()=>{if(previewState!=='idle')cancelAudition();}}>Stop sound preview</button>
 <p className="hint" aria-live="polite">{previewState==='starting'?'Starting sound preview…':previewState==='playing'?'Sound preview playing.':'No sound preview playing.'}</p>{sample&&<>
 <button type="button" onClick={()=>void audition(true)}>Preview synthesized fallback</button>
 <p className="hint">Edit and preview the fallback without removing the WAV. The game uses the WAV while it is assigned. Each preview stops the previous one.</p>
 </>}{error&&<p role="alert">{error}</p>}</fieldset>;
}
