import {useState} from 'react';
import type {Entity} from '../core/project';
import {events,eventSourceRole,type Action,type EventKind,type Logic,type Rule} from '../runtime/rules';
import {previewEventSequence,type EventPreviewInput} from './eventPreview';
import './eventFlow.css';

const MAX_EVENT_TEST_STEPS=50;

const actions={
 'Award 10 points':[{kind:'score',amount:10}],
 'Give a key':[{kind:'counter',key:'keys',mode:'add',amount:1}],
 'Reward with sound':[{kind:'score',amount:10},{kind:'sound',cue:'collect'}],
 'Show a hint':[{kind:'message',text:'Find the exit!'}],
 'Win with a key':[{kind:'win'}],
} satisfies Record<string,Action[]>;
type Recipe=keyof typeof actions;

function describe(a:Action){
 switch(a.kind){
  case 'counter':return a.key+' · '+a.mode+' '+a.amount;
  case 'message':return '“'+a.text+'”';
  case 'score':return 'Score '+(a.amount>=0?'+':'')+a.amount;
  case 'sound':return 'Play '+a.cue;
  default:return a.kind;
 }
}
function guards(r:Rule){
 const c=r.condition,t=r.timing;
 return ['Score ≥ '+r.minScore,c&&c.key+' '+({gte:'≥',lte:'≤',eq:'='}[c.comparison])+' '+c.value,
  t&&('At '+t.start+'s'+(t.repeat?' then every '+t.repeat+'s':'')),r.once&&'Once'].filter(Boolean).join(' · ');
}

type Props={logic:Logic;entities:Entity[];selected?:string;onChange:(logic:Logic)=>void;onCreateObjective?:(logic:Logic)=>void;onEdit:(id:string)=>void};
export function EventFlow(props:Props){
 const [open,setOpen]=useState(false);
 return <details className="event-flow" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>Visual event flow</summary>
  {open&&<Board {...props}/>}
 </details>;
}
function Board({logic,entities,selected,onChange,onCreateObjective,onEdit}:Props){
 const [event,setEvent]=useState<EventKind>('collect');
 const [object,setObject]=useState('');
 const [second,setSecond]=useState('1');
 const [recipe,setRecipe]=useState<Recipe>('Award 10 points');
 const [objectiveMode,setObjectiveMode]=useState<'one'|'all'>('one');
 const [objectiveKey,setObjectiveKey]=useState('');
 const [objectiveExit,setObjectiveExit]=useState('');
 const [run,setRun]=useState<{logic:Logic;inputs:EventPreviewInput[]}>();
 const role=eventSourceRole(event);
 const sources=role?entities.filter(e=>e.role===role):[];
 const collectibles=entities.filter(e=>e.role==='collectible');
 const goals=entities.filter(e=>e.role==='goal');
 const chosenKey=collectibles.find(e=>e.id===objectiveKey);
 const objectiveSource=objectiveKey?chosenKey:collectibles.find(e=>e.id===selected);
 const staleObjectiveSource=Boolean(objectiveKey&&!chosenKey);
 const objectiveSources=objectiveMode==='all'?collectibles:objectiveSource?[objectiveSource]:[];
 const objectiveGoal=goals.find(e=>e.id===objectiveExit);
 const staleObjectiveExit=Boolean(objectiveExit&&!objectiveGoal);
 const objectiveSelectionInvalid=goals.length===0||(objectiveMode==='one'?staleObjectiveSource||!objectiveSource:collectibles.length===0);
 const source=sources.find(e=>e.id===object);
 const inputFor=(value:EventPreviewInput)=>JSON.stringify([value.event,value.sourceId,value.event==='second'?value.second:undefined]);
 const input=inputFor({event,...(source?{sourceId:source.id}:{}),...(event==='second'?{second:Number(second)}:{})});
 const steps=run?.logic===logic?previewEventSequence(logic,{score:0,message:'',won:false},run.inputs):[];
 const lastStep=steps.at(-1);
 const preview=lastStep?{state:lastStep.state,results:lastStep.results,sounds:new Set(lastStep.sounds)}:undefined;
 const showingLatest=Boolean(lastStep&&input===inputFor(lastStep.input));
 const stale=Boolean(object&&!source);
 const current=entities.find(e=>e.id===selected);
 const binding=current&&events.find(e=>eventSourceRole(e)===current.role);
 const rows=logic.rules.map((rule,index)=>({rule,index})).filter(({rule})=>rule.event===event);
 const [drag,setDrag]=useState('');
 const [target,setTarget]=useState('');
 const [announcement,announce]=useState('');
 function move(id:string,to:number){
  const from=rows.findIndex(row=>row.rule.id===id);
  if(from<0||!rows[to]||from===to)return;
  const ordered=rows.map(row=>row.rule);
  ordered.splice(to,0,...ordered.splice(from,1));
  const rules=logic.rules.slice();
  rows.forEach(({index},i)=>{rules[index]=ordered[i]});
  setRun(undefined);
  onChange({...logic,rules});
  announce('Moved '+event+' action to position '+(to+1)+' of '+rows.length);
 }
 const batch=actions[recipe];
 const full=logic.rules.length+batch.length>128;
 function attach(){
  if(full||stale)return;
  const rules=batch.map((action):Rule=>({
   id:crypto.randomUUID(),event,minScore:0,action:{...action},
   ...(source?{sourceId:source.id}:{}),
   ...(recipe==='Win with a key'?{condition:{key:'keys',comparison:'gte',value:1}}:{})
  }));
  onChange({...logic,rules:[...logic.rules,...rules]});
  setRun(undefined);
 }
 function buildObjective(){
  if(!objectiveSources.length||objectiveSelectionInvalid||staleObjectiveExit||logic.rules.length+objectiveSources.length+1>128)return;
  const used=new Set(logic.rules.flatMap(rule=>[
   ...(rule.action.kind==='counter'?[rule.action.key]:[]),
   ...(rule.condition?[rule.condition.key]:[])
  ]).concat(entities.flatMap(entity=>entity.gate?[entity.gate.key]:[])));
  let key='keys',suffix=2;
  while(used.has(key))key='keys'+suffix++;
  const rules:Rule[]=[...objectiveSources.map((source):Rule=>({id:crypto.randomUUID(),event:'collect',sourceId:source.id,minScore:0,
    action:{kind:'counter',key,mode:'add',amount:1}})),
   {id:crypto.randomUUID(),event:'goal',...(objectiveGoal?{sourceId:objectiveGoal.id}:{}),minScore:0,
    condition:{key,comparison:'gte',value:objectiveSources.length},action:{kind:'win'}}
  ];
  const nextLogic={...logic,autoWin:false,rules:[...logic.rules,...rules]};
  if(onCreateObjective)onCreateObjective(nextLogic);else onChange(nextLogic);
  setEvent('collect');setObject(objectiveSources[0].id);setRun(undefined);
  announce('Built a key-and-exit objective. Collect '+(objectiveMode==='all'?'all '+objectiveSources.length+' items':objectiveSources[0].name)+' before reaching the exit. Automatic goal wins are off and the named-counter HUD is on.');
 }
 function simulate(){
  const previous=run?.logic===logic?run.inputs:[];
  if(previous.length>=MAX_EVENT_TEST_STEPS)return;
  const next:EventPreviewInput={event,...(source?{sourceId:source.id}:{}),...(event==='second'?{second:Number(second)}:{})};
  setRun({logic,inputs:[...previous,next]});
 }
 const state=preview?.state;
 return <>
  <p className="hint">Connect a scene event to actions. Select a card to edit its conditions and values.</p>
  {current&&binding&&<button type="button" onClick={()=>{setEvent(binding);setObject(current.id)}}>Use selection · {current.name}</button>}
  <details className="guided-objective">
   <summary>Build a key-and-exit objective</summary>
   <p className="hint">Choose one item or require all collectibles before the exit wins.</p>
   {!goals.length&&<p className="hint">Add at least one goal object before building an exit objective.</p>}
   <label className="objective-choice"><input type="radio" name="objective-mode" checked={objectiveMode==='one'} onChange={()=>setObjectiveMode('one')}/> One collectible</label>
   {objectiveMode==='one'&&<label>Key collectible<select value={staleObjectiveSource?objectiveKey:objectiveKey||objectiveSource?.id||''} onChange={e=>setObjectiveKey(e.target.value)}>
    <option value="">Choose a collectible</option>{staleObjectiveSource&&<option value={objectiveKey}>Deleted collectible · choose again</option>}{collectibles.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
   </select></label>}
   <label className="objective-choice"><input type="radio" name="objective-mode" checked={objectiveMode==='all'} onChange={()=>setObjectiveMode('all')}/> Every collectible ({collectibles.length})</label>
   <label>Exit to unlock<select value={objectiveExit} onChange={e=>setObjectiveExit(e.target.value)}>
    <option value="">Any exit</option>{staleObjectiveExit&&<option value={objectiveExit}>Deleted exit · choose again</option>}{goals.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
   </select></label>
   <button type="button" disabled={!objectiveSources.length||objectiveSelectionInvalid||staleObjectiveExit||logic.rules.length+objectiveSources.length+1>128}
    onClick={buildObjective}>{logic.rules.length+objectiveSources.length+1>128?'Rule limit reached':'Create objective'}</button>
   <p className="hint">Creates {objectiveSources.length+1} editable event rules in one undo step. Automatic goal wins are switched off so the key requirement is enforced. The new counter uses an unused name and appears in the HUD.</p>
  </details>
  <label>Flow event<select value={event} onChange={e=>{setEvent(e.target.value as EventKind);setObject('')}}>
   {events.map(e=><option key={e}>{e}</option>)}
  </select></label>
  {role&&<label>Flow source<select value={object} onChange={e=>setObject(e.target.value)}>
   {stale&&<option value={object}>Choose a new source</option>}
   <option value="">Any {role}</option>
   {sources.map(e=><option value={e.id} key={e.id}>{e.name} ({e.id.slice(0,8)})</option>)}
  </select></label>}
  <label>Action preset<select value={recipe} onChange={e=>setRecipe(e.target.value as Recipe)}>
   {Object.keys(actions).map(name=><option key={name}>{name}</option>)}
  </select></label>
  {recipe==='Win with a key'&&<p className="hint">Requires keys ≥ 1. Disable automatic goal wins if this should be the only way to win.</p>}
  <button type="button" disabled={full||stale} onClick={attach}>{full?'Rule limit reached':'Attach actions'}</button>
  {rows.length>1&&<p className="hint">Drag a card onto another position or use Alt + ↑ / ↓. Other events keep their slots.</p>}
  <span aria-live="polite">{announcement}</span>
  <div className="flow-track">
   {rows.map(({rule:r,index},position)=>{
    const bound=r.sourceId?sources.find(e=>e.id===r.sourceId):undefined;
    const result=showingLatest?lastStep?.results.get(r.id):undefined;
    return <button type="button" key={r.id} draggable={rows.length>1}
     data-target={target===r.id&&drag!==r.id}
     onDragStart={e=>{setDrag(r.id);e.dataTransfer.setData('application/x-studio-rule',r.id);e.dataTransfer.effectAllowed='move'}}
     onDragOver={e=>{if(drag){e.preventDefault();setTarget(r.id)}}}
     onDragEnd={()=>{setDrag('');setTarget('')}}
     onDrop={e=>{if(drag){e.preventDefault();move(drag,position);setDrag('');setTarget('')}}}
     onKeyDown={e=>{
      if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){
       e.preventDefault();e.stopPropagation();
       move(r.id,position+(e.key==='ArrowUp'?-1:1));
      }
     }}
     onClick={()=>onEdit(r.id)} data-ran={result==='Ran'}>
     <strong>#{index+1} · {event} {r.sourceId?bound?.name??'⚠ Missing object':role?'· Any '+role:''}</strong>
     <span>{guards(r)}</span><b>↳ {describe(r.action)}</b>
     {result&&<small>{result}</small>}
    </button>;
   })}
  </div>
  {!rows.length&&<p className="hint">No actions for this event yet.</p>}
  <p className="hint">Each test runs the selected event using the previous test’s result, so you can check multi-step objectives. Reset test starts a fresh sequence. World physics, built-in rewards and automatic wins are excluded. Choose a source to test object-specific rules.</p>
  {event==='second'&&<label>Test second<input type="number" min="1" value={second} onChange={e=>setSecond(e.target.value)}/></label>}
  <button type="button" disabled={steps.length>=MAX_EVENT_TEST_STEPS||stale||event==='second'&&(!Number.isSafeInteger(+second)||+second<1)} onClick={simulate}>{steps.length>=MAX_EVENT_TEST_STEPS?'Test limit reached':'Test '+event}</button>
  {steps.length>=MAX_EVENT_TEST_STEPS&&<p role="status" className="hint">This test session has reached 50 steps. Reset it to test a new sequence.</p>}
  <button type="button" disabled={!steps.length} onClick={()=>setRun(undefined)}>Reset test</button>
  {steps.length>0&&<ol className="flow-test-history" aria-label="Event test history">{steps.map((step,index)=>{
   const sourceName=entities.find(entity=>entity.id===step.input.sourceId)?.name;
   const outcomes=[...new Set(step.results.values())];
   const detail=[sourceName,step.input.event==='second'?'At '+step.input.second+'s':undefined,
    outcomes.length?'Rules '+outcomes.join(', '):'No matching rules',
    'Score '+step.state.score,
    ...Object.entries(step.state.counters??{}).map(([key,value])=>key+' '+value),
    step.state.message,step.state.won?'Won':step.state.lost?'Lost':undefined,
    ...step.sounds.map(cue=>'Sound '+cue)].filter(Boolean).join(' · ');
   return <li key={index}><strong>Step {index+1} · {step.input.event}</strong><span>{detail}</span></li>;
  })}</ol>}
  {state&&<p aria-live="polite" className="flow-outcome">{[
   'Score '+state.score,...Object.entries(state.counters??{}).map(([k,v])=>k+' '+v),
   state.message,state.won?'Won':state.lost?'Lost':'',...[...preview.sounds].map(c=>'Sound '+c)
  ].filter(Boolean).join(' · ')}</p>}
 </>;
}
