import {useState} from 'react'
import {readFlow,splitLevels,type Flow} from './model'
import {Icon} from './Icon'

const slotKey=(slot:number)=>'studio:flow:slot:'+slot
function loadSlot(slot:number){
 try{
  const raw=localStorage.getItem(slotKey(slot))
  return raw?readFlow(raw):null
 }catch{return undefined}
}
export function Saves({flow,open,notify}:{flow:Flow;open:(flow:Flow)=>void;notify:(text:string)=>void}){
 const [slots,set]=useState(()=>[0,1,2,3,4].map(loadSlot))
 const [confirm,ask]=useState<number|null>(null)
 function store(slot:number){
  if(slots[slot]!==null&&confirm!==slot){ask(slot);return}
  try{
   localStorage.setItem(slotKey(slot),JSON.stringify(flow))
   set(slots.map((data,n)=>n===slot?flow:data))
   ask(null);notify('Saved a separate copy on this device.')
  }catch{notify('Storage unavailable. Use Save editable flow to keep a copy.')}
 }
 return <details className="saveSlots" onToggle={()=>ask(null)}>
  <summary>Saved games on this device</summary>
  <p>Save a copy before trying another game. Opening a copy keeps the original in its slot.</p>
  {slots.map((data,i)=><div className="saveSlot" key={i}>
   <span>{i+1}</span>
   <button disabled={!data} onClick={()=>data&&open(data)} aria-label={'Open saved game '+(i+1)}>
    <b>{data?data.name||'My game':data===null?'Empty':'Unavailable'}</b>
    {data&&<small>{splitLevels(data).length} levels</small>}
   </button>
   <button onClick={()=>store(i)} aria-label={(confirm===i?'Confirm replace ':data===null?'Save in ':'Replace ')+'slot '+(i+1)}>
    {confirm===i?'Confirm replace':data===null?'Save copy':'Replace'}
   </button>
   {confirm===i&&<button aria-label="Cancel replace" onClick={()=>ask(null)}><Icon name="close"/></button>}
  </div>)}
 </details>
}
