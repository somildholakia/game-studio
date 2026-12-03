import {useRef,useState,type FocusEvent,type KeyboardEvent} from 'react';

// These are view filters: All shows panels shared with the narrower filters.
export function StudioTabs<T extends string>({label,options,value,onChange,className='studio-tabs'}:{label:string;options:readonly T[];value:T;onChange:(v:T)=>void;className?:string}){
 const [focused,setFocused]=useState<T|null>(null);
 const buttons=useRef(new Map<T,HTMLButtonElement>());
 const tabStop=focused??(options.includes(value)?value:options[0]);

 function move(event:KeyboardEvent<HTMLButtonElement>,index:number){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  let next:number;
  switch(event.key){
   case 'Home':next=0;break;
   case 'End':next=options.length-1;break;
   case 'ArrowLeft':case 'ArrowRight':{
    const rtl=getComputedStyle(event.currentTarget).direction==='rtl';
    const forward=(event.key==='ArrowRight')!==rtl;
    next=(index+(forward?1:-1)+options.length)%options.length;break;
   }
   default:return;
  }
  event.preventDefault();buttons.current.get(options[next])?.focus();
 }
 function leave(event:FocusEvent<HTMLDivElement>){
  if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setFocused(null);
 }

 return <div className={className} role="toolbar" aria-label={label} onBlur={leave}>
  {options.map((option,index)=><button type="button" key={option} aria-pressed={value===option} tabIndex={option===tabStop?0:-1}
   ref={node=>{if(node)buttons.current.set(option,node);else buttons.current.delete(option);}}
   onFocus={()=>setFocused(option)} onKeyDown={event=>move(event,index)} onClick={()=>onChange(option)}>{option}</button>)}
 </div>;
}
