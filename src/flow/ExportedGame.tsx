import {useState} from 'react'
import type {Flow} from './model'
import {Run} from './Run'
import {progressKey,readProgress,total,type Result} from './progress'

// Only the downloaded game reads and writes progress. Editor tests stay isolated.
export function ExportedGame({flow}:{flow:Flow}){
 const count=1+flow.blocks.filter(b=>b.kind==='level').length
 const [key]=useState(()=>progressKey(flow))
 const [saved]=useState(()=>{
  try{return readProgress(localStorage.getItem(key),count)}
  catch{return []}
 })
 const [start,choose]=useState<Result[]|null>(saved.length?null:[])
 function save(results:Result[]){
  if(count===1)return
  try{
   if(!results.length||results.length===count)localStorage.removeItem(key)
   else localStorage.setItem(key,JSON.stringify(results))
  }catch{/* The file also works in browsers without persistent storage. */}
 }
 if(start===null)return <div className="courseRun resumeGame">
  <div className="runFinish">
   <strong>{flow.name}</strong>
   <small>{saved.length} of {count} complete · {total(saved).score} pts</small>
   <button onClick={()=>choose(saved)}>Continue at level {saved.length+1}</button>
   <button onClick={()=>{save([]);choose([])}}>Start over</button>
  </div>
 </div>
 return <Run flow={flow} initialLevel={start.length} previous={start} save={save}/>
}
