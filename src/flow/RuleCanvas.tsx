import {useState,type HTMLAttributes} from 'react'
import {activities,block,effects,events,testAction,type Block,type Kind,type Outcome} from './model'
import {Icon} from './Icon'

type Props={
 item:Block;number:number;selected:boolean
 drag:HTMLAttributes<HTMLButtonElement>;pick:()=>void;update:(change:Partial<Block>)=>void
}
const options=effects.map(k=><option value={k} key={k}>{activities[k][0]}</option>)
export function RuleCanvas({item:b,number,selected,drag,pick,update}:Props){
 const [gems,count]=useState(0),[score,points]=useState(0)
 function result(a:Outcome,no=false){
  function patch(change:Partial<Outcome>){
   if(no&&b.choice)update({choice:{...b.choice,otherwise:{...a,...change}}})
   else update(change)
  }
  return <div className="outcome" data-side={no?'no':'yes'}>
   <b>{no?'Otherwise':b.choice?'Yes':'Then'}</b>
   <select aria-label={no?'Otherwise action':'Then action'} value={a.kind} onChange={e=>patch(outcome(e.target.value as Kind))}>{options}</select>
   {a.kind==='say'&&<input aria-label={no?'Otherwise message':'Then message'} maxLength={100} placeholder="Your message" value={a.text} onChange={e=>patch({text:e.target.value})}/>}
   {a.kind==='points'&&<label>Points <input type="number" min="1" max="100" value={a.n} onChange={e=>patch({n:bounded(e.target.value,1,100)})}/></label>}
  </div>
 }
 return <div data-row data-rule={b.id} id={'step-'+b.id} className={'decision '+(selected?'chosen':'')}>
  <button className="ruleHead" {...drag} onClick={pick} aria-label={'Rule '+number+' settings'}>
   <span className="grip" aria-hidden="true">⠿</span>Rule {number}<span className="spacer"/><Icon name="edit" size={16}/>
  </button>
  <div className="eventLine"><Icon name="rules"/><b>When</b><select aria-label="Trigger" value={b.event} onChange={e=>update({event:e.target.value as Block['event']})}>
   {Object.entries(events).map(([key,value])=><option key={key} value={key}>{value}</option>)}
  </select></div>
  {b.event==='second'&&<label>After seconds <input type="number" min={1} max={300} value={b.after} onChange={e=>update({after:bounded(e.target.value,1,300)})}/></label>}
  {b.minimum>0&&<small>Only run with at least {b.minimum} points</small>}
  {b.choice?<div className="condition"><label>If gems ≥ <input type="number" min={1} max={144} value={b.choice.gems} onChange={e=>update({choice:{...b.choice!,gems:bounded(e.target.value,1,144)}})}/></label>
   <button aria-label="Remove condition" onClick={()=>update({choice:undefined})}><Icon name="close" size={15}/></button></div>:
   <button className="branchBtn" onClick={()=>update({choice:{gems:3,otherwise:outcome('say')}})}>＋ Add if / otherwise</button>}
  <div className="fork">{result(b)}{b.choice&&result(b.choice.otherwise,true)}</div>
  <details><summary>Test this rule</summary>
   <div className="tryRule"><label>Gems <input type="number" value={gems} min={0} max={144} onChange={e=>count(bounded(e.target.value,0,144))}/></label>
   <label>Score <input type="number" value={score} min={0} max={10000} onChange={e=>points(bounded(e.target.value,0,10000))}/></label></div>
   <output>{testAction(b,gems,score)}</output>
  </details>
 </div>
}
function bounded(value:string,min:number,max:number){
 const n=Math.round(Number(value))
 return Number.isFinite(n)?Math.min(max,Math.max(min,n)):min
}
export function outcome(kind:Kind){
 const {n,text}=block(kind)
 return {kind,n,text}
}
