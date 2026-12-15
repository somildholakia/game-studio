import {EventFlow} from './EventFlow';
import {useLayoutEffect,useRef,useState} from 'react';
import {events,defaultLogic,eventSourceRole,type Logic,type Rule,type Action,type EventKind,type CounterCondition} from '../runtime/rules';
import {cues,type Cue} from '../runtime/audio';
import type {Entity} from '../core/project';
export function RulePanel({selected,value,onChange,onCreateObjective,onRenameCounter,disabled,entities}:{selected?:string;value?:Logic;onChange:(logic:Logic)=>void;onCreateObjective?:(logic:Logic)=>void;onRenameCounter:(source:string,target:string)=>void;disabled:boolean;entities:Entity[]}){
 const logic=value??defaultLogic;const edit=(id:string,patch:Partial<Rule>)=>onChange({...logic,rules:logic.rules.map(r=>r.id===id?{...r,...patch}:r)});
 const [selectedRule,setSelectedRule]=useState(''),[newPosition,setNewPosition]=useState('');
 const positionInput=useRef<HTMLSelectElement>(null);
 const ruleRows=useRef(new Map<string,HTMLFieldSetElement>());
 const createdFocus=useRef<{id:string;button:HTMLButtonElement}|null>(null);
 useLayoutEffect(()=>{
  const pending=createdFocus.current;createdFocus.current=null;
  if(!pending)return;
  const doc=pending.button.ownerDocument;
  if(doc.activeElement===pending.button||(doc.activeElement===doc.body&&pending.button.matches(':disabled')))ruleRows.current.get(pending.id)?.focus();
 },[logic.rules]);
 function insertRule(index:number,rule:Rule,button:HTMLButtonElement){
  if(logic.rules.length>=128)return;
  if(button.ownerDocument.activeElement===button)createdFocus.current={id:rule.id,button};
  const rules=[...logic.rules];rules.splice(index,0,rule);onChange({...logic,rules});
 }
 const adjacentFocus=useRef<{row:HTMLFieldSetElement;button:HTMLButtonElement}|null>(null);
 useLayoutEffect(()=>{
  const pending=adjacentFocus.current;adjacentFocus.current=null;
  if(!pending?.row.isConnected)return;
  const active=pending.row.ownerDocument.activeElement;
  if(active!==pending.button&&active!==pending.row.ownerDocument.body)return;
  (pending.button.matches(':disabled')?pending.row:pending.button).focus();
 },[logic.rules]);
 function moveAdjacent(index:number,direction:-1|1,button:HTMLButtonElement){
  const next=index+direction;if(next<0||next>=logic.rules.length)return;
  const row=button.closest('fieldset');
  if(row&&row.ownerDocument.activeElement===button)adjacentFocus.current={row,button};
  const rules=[...logic.rules];[rules[index],rules[next]]=[rules[next],rules[index]];
  onChange({...logic,rules});
 }
 const addRuleButton=useRef<HTMLButtonElement>(null);
 function deleteRule(id:string,button:HTMLButtonElement){
  const row=button.closest('fieldset');
  if(row&&row.ownerDocument.activeElement===button){
   const next=row.nextElementSibling,previous=row.previousElementSibling;
   const destination=next instanceof HTMLFieldSetElement?next:previous instanceof HTMLFieldSetElement?previous:addRuleButton.current;
   destination?.focus();
  }
  onChange({...logic,rules:logic.rules.filter(rule=>rule.id!==id)});
 }
 const sourceIndex=logic.rules.findIndex(rule=>rule.id===selectedRule);
 const targetIndex=Number(newPosition)-1;
 const canMove=sourceIndex>=0&&Number.isInteger(targetIndex)&&targetIndex>=0&&targetIndex<logic.rules.length&&sourceIndex!==targetIndex;
 function moveRule(){
  if(!canMove)return;
  const rules=[...logic.rules];
  const [rule]=rules.splice(sourceIndex,1);rules.splice(targetIndex,0,rule);
  positionInput.current?.focus({preventScroll:true});
  onChange({...logic,rules});setNewPosition('');
 }
 const counters=[...new Set(logic.rules.flatMap(rule=>rule.action.kind==='counter'?[rule.action.key]:[]))].sort();
 const [counterSource,setCounterSource]=useState(''),[counterName,setCounterName]=useState(''),[counterError,setCounterError]=useState('');
 const counterInput=useRef<HTMLInputElement>(null);
 const validSource=counters.includes(counterSource)?counterSource:'';
 const nextName=counterName.trim();
 function renameCounter(){
  if(disabled||!validSource||!nextName||nextName===validSource)return;
  try{onRenameCounter(validSource,nextName);setCounterSource(nextName);setCounterName('');setCounterError('');counterInput.current?.focus({preventScroll:true});}
  catch(error){setCounterError(error instanceof Error?error.message:String(error));}
 }
 const action=(kind:Action['kind']):Action=>kind==='score'?{kind,amount:10}:kind==='message'?{kind,text:'Nice work!'}:kind==='counter'?{kind,key:'keys',mode:'add',amount:1}:kind==='sound'?{kind,cue:'checkpoint'}:kind==='lose'?{kind:'lose'}:{kind:'win'};
 return <fieldset disabled={disabled}><legend>Gameplay Studio · Events</legend><label><input type="checkbox" checked={logic.autoWin} onChange={e=>onChange({...logic,autoWin:e.target.checked})}/> Win at goal after collecting everything</label>
 <label><input type="checkbox" checked={logic.maxLives!==undefined} onChange={e=>onChange({...logic,maxLives:e.target.checked?3:undefined})}/> Limit player lives</label>{logic.maxLives!==undefined&&<label>Starting lives<input type="number" min="1" max="99" step="1" value={logic.maxLives} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=99)onChange({...logic,maxLives:n});}}/></label>}
 <label><input type="checkbox" checked={!!logic.preserveCheckpointProgress} onChange={e=>onChange({...logic,preserveCheckpointProgress:e.target.checked?true:undefined})}/> Keep progress at checkpoints</label>
 {logic.preserveCheckpointProgress&&<p className="hint">Respawning restores the score, pickups and counters saved when the current checkpoint became active. Lives and the level clock are not restored.</p>}
 <p className="hint">Rules run top to bottom when an event occurs. Jump fires on a grounded jump; second fires once per simulated second; optional timing sets the first second and repeat interval. Counters start at zero, can gate later rules, and normally reset on respawn. No code required.</p>
 <EventFlow logic={logic} entities={entities} selected={selected} onChange={onChange} onCreateObjective={onCreateObjective}
  onEdit={id=>ruleRows.current.get(id)?.focus()}/>
 {counters.length>0&&<details><summary>Rename a counter in this level</summary>
  <label>Counter to rename<select value={validSource} onChange={e=>{setCounterSource(e.target.value);setCounterError('');}}>
   <option value="">Choose a counter</option>{counters.map(key=><option key={key}>{key}</option>)}
  </select></label>
  <label>New counter name<input ref={counterInput} maxLength={32} value={counterName} onChange={e=>{setCounterName(e.target.value);setCounterError('');}}/></label>
  <button type="button" disabled={!validSource||!nextName||nextName===validSource} onClick={renameCounter}>Rename counter</button>
  <p className="hint">Updates matching actions, conditions and gates here in one Undo step. Other levels stay unchanged.</p>
  {counterError&&<p role="alert">{counterError}</p>}
 </details>}
 {logic.rules.length>1&&<details><summary>Move a rule to a position</summary>
  <label>Rule to move<select value={sourceIndex>=0?selectedRule:''} onChange={e=>{setSelectedRule(e.target.value);setNewPosition('');}}>
   <option value="">Choose a rule</option>{logic.rules.map((rule,index)=><option key={rule.id} value={rule.id}>Rule {index+1} · {rule.event} → {rule.action.kind}</option>)}
  </select></label>
  <label>New rule position<select ref={positionInput} value={targetIndex<logic.rules.length?newPosition:''} onChange={e=>setNewPosition(e.target.value)}>
   <option value="">Choose a position</option>{logic.rules.map((rule,index)=><option key={rule.id} value={index+1}>{index+1}</option>)}
  </select></label>
  <button type="button" disabled={!canMove} onClick={moveRule}>Move rule</button>
  <p className="hint">Other rules keep their relative order. Moving a rule uses one Undo step.</p>
 </details>}
 {logic.rules.map((r,i)=><fieldset key={r.id} ref={row=>{if(row)ruleRows.current.set(r.id,row);else ruleRows.current.delete(r.id);}} tabIndex={-1}><legend>Rule {i+1}</legend><label>When<select value={r.event} onChange={e=>edit(r.id,{event:e.target.value as EventKind,sourceId:undefined,timing:undefined})}>{events.map(e=><option key={e}>{e}</option>)}</select></label>
 {eventSourceRole(r.event)&&<label>Event object<select aria-label="Event object" value={r.sourceId??''} onChange={e=>edit(r.id,{sourceId:e.target.value||undefined})}><option value="">Any matching object</option>{r.sourceId&&!entities.some(e=>e.id===r.sourceId&&e.role===eventSourceRole(r.event))&&<option value={r.sourceId}>Missing or incompatible object</option>}{entities.filter(e=>e.role===eventSourceRole(r.event)).map(e=><option key={e.id} value={e.id}>{e.name} ({e.id.slice(0,8)})</option>)}</select></label>}
 {r.event==='second'&&<><label><input type="checkbox" checked={!!r.timing} onChange={e=>edit(r.id,{timing:e.target.checked?{start:5,repeat:0}:undefined})}/> Custom event timing</label>{r.timing&&<><label>First second<input type="number" min="1" max="3600" step="1" value={r.timing.start} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=3600)edit(r.id,{timing:{...r.timing!,start:n}});}}/></label><label>Repeat interval (0 = once)<input type="number" min="0" max="3600" step="1" value={r.timing.repeat} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=0&&n<=3600)edit(r.id,{timing:{...r.timing!,repeat:n}});}}/></label></>}</>}
 <label><input type="checkbox" checked={!!r.once} onChange={e=>edit(r.id,{once:e.target.checked?true:undefined})}/> Run once per life</label>
 <label>If score is at least<input type="number" value={r.minScore} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&Math.abs(n)<=1e6)edit(r.id,{minScore:n});}}/></label>
 <label><input type="checkbox" checked={!!r.condition} onChange={e=>edit(r.id,{condition:e.target.checked?{key:'keys',comparison:'gte',value:1}:undefined})}/> Require counter condition</label>{r.condition&&<><label>Condition counter<select value={r.condition.key} onChange={e=>edit(r.id,{condition:{...r.condition!,key:e.target.value}})}>{Array.from(new Set([r.condition.key,'keys','coins','lives','quests',...logic.rules.flatMap(rule=>rule.action.kind==='counter'?[rule.action.key]:[])])).map(key=><option key={key}>{key}</option>)}</select></label><label>Comparison<select value={r.condition.comparison} onChange={e=>edit(r.id,{condition:{...r.condition!,comparison:e.target.value as CounterCondition['comparison']}})}><option value="gte">At least</option><option value="lte">At most</option><option value="eq">Equals</option></select></label><label>Counter threshold<input type="number" value={r.condition.value} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&Math.abs(n)<=1e6)edit(r.id,{condition:{...r.condition!,value:n}});}}/></label></>}<label>Do<select value={r.action.kind} onChange={e=>edit(r.id,{action:action(e.target.value as Action['kind'])})}><option value="score">Change score</option><option value="message">Show message</option><option value="win">Win game</option><option value="lose">Lose game</option><option value="counter">Change named counter</option><option value="sound">Play sound</option></select></label>
 {r.action.kind==='sound'&&<><label>Sound cue<select value={r.action.cue} onChange={e=>edit(r.id,{action:{kind:'sound',cue:e.target.value as Cue}})}>{cues.map(cue=><option key={cue}>{cue}</option>)}</select></label><p className="hint">Uses the current level’s tone or WAV for this cue in Audio Studio. Game sounds must be enabled.</p></>}
 {r.action.kind==='score'&&<label>Amount<input type="number" value={r.action.amount} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&Math.abs(n)<=10000)edit(r.id,{action:{kind:'score',amount:n}});}}/></label>}
 {r.action.kind==='counter'&&<><label>Counter name<input maxLength={32} value={r.action.key} onChange={e=>{const key=e.target.value;if(/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(key)&&!['constructor','prototype','__proto__'].includes(key))edit(r.id,{action:{...r.action as Extract<Action,{kind:'counter'}>,key}});}}/></label><label>Counter operation<select value={r.action.mode} onChange={e=>{
   const mode=e.target.value as Extract<Action,{kind:'counter'}>['mode'];
   const previous=r.action as Extract<Action,{kind:'counter'}>;
   edit(r.id,{action:{...previous,mode,amount:mode==='toggle'&&previous.amount===0?1:previous.amount}});
  }}><option value="add">Add</option><option value="set">Set</option><option value="toggle">Toggle</option></select></label>
  <label>{r.action.mode==='toggle'?'Counter on value':'Counter amount'}<input type="number" value={r.action.amount} onChange={e=>{
   const n=e.target.valueAsNumber,previous=r.action as Extract<Action,{kind:'counter'}>;
   if(Number.isInteger(n)&&Math.abs(n)<=10000&&(previous.mode!=='toggle'||n!==0))edit(r.id,{action:{...previous,amount:n}});
  }}/></label>{r.action.mode==='toggle'&&<p className="hint">Set a zero counter to the on value (nonzero). Any nonzero value switches back to zero.</p>}</>}{r.action.kind==='message'&&<label>Message<input maxLength={200} value={r.action.text} onChange={e=>edit(r.id,{action:{kind:'message',text:e.target.value}})}/></label>}
 <button disabled={i===0} onClick={e=>moveAdjacent(i,-1,e.currentTarget)}>Move up</button><button disabled={i===logic.rules.length-1} onClick={e=>moveAdjacent(i,1,e.currentTarget)}>Move down</button><button disabled={logic.rules.length>=128} onClick={e=>insertRule(i+1,{...structuredClone(r),id:crypto.randomUUID()},e.currentTarget)}>Duplicate rule</button><button onClick={e=>deleteRule(r.id,e.currentTarget)}>Delete rule</button></fieldset>)}
 <button ref={addRuleButton} disabled={logic.rules.length>=128} onClick={e=>insertRule(logic.rules.length,{id:crypto.randomUUID(),event:'collect',minScore:0,action:{kind:'score',amount:10}},e.currentTarget)}>+ Add event rule</button></fieldset>;
}
