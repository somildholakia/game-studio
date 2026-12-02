import {useId,useRef,useState,type FocusEvent,type KeyboardEvent} from 'react';
import type {Entity} from '../core/project';

export function SceneObjectBrowser({entities,selected,disabled,onSelect}:{entities:readonly Entity[];selected:string;disabled:boolean;onSelect:(id:string)=>void}){
 const [search,setSearch]=useState(''),[focused,setFocused]=useState<string|null>(null);
 const input=useRef<HTMLInputElement>(null),buttons=useRef(new Map<string,HTMLButtonElement>()),instructions=useId();
 const query=search.toLowerCase().trim();
 const visible=entities.filter(object=>(object.name+' '+object.kind+' '+(object.role??'')).toLowerCase().includes(query));
 const tabID=visible.find(object=>object.id===focused)?.id??visible.find(object=>object.id===selected)?.id??visible[0]?.id;
 function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const n=visible.length;
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();input.current?.focus();return;
  }
  const next=event.key==='ArrowDown'?(index+1)%n:event.key==='ArrowUp'?(index+n-1)%n:event.key==='Home'?0:event.key==='End'?n-1:null;
  if(next===null||!n)return;
  event.preventDefault();event.stopPropagation();
  buttons.current.get(visible[next].id)?.focus();
 }
 function leave(event:FocusEvent<HTMLDivElement>){
  const next=event.relatedTarget;
  if(!(next instanceof Node)||!event.currentTarget.contains(next))setFocused(null);
 }
 return <>
  <label>Find scene objects<input ref={input} type="search" value={search} placeholder="Search by name or role" onChange={e=>setSearch(e.target.value)}/></label>
  <p id={instructions} className="hint">Use ↑ or ↓ to move, Home or End to jump, and Enter or Space to select. Escape returns to search.</p>
  <p className="hint" aria-live="polite" aria-atomic="true">{visible.length?(visible.length+' '+(visible.length===1?'object':'objects')):(query?'No matching objects.':'No scene objects yet.')}</p>
  {visible.length>0&&<div className="scene-object-toolbar" role="toolbar" aria-orientation="vertical" aria-label="Scene objects" aria-describedby={instructions} onBlur={leave}>
   {visible.map((object,index)=><button ref={node=>{if(node)buttons.current.set(object.id,node);else buttons.current.delete(object.id);}}
    disabled={disabled} tabIndex={!disabled&&tabID===object.id?0:-1} className={'entity '+(selected===object.id?'selected':'')} aria-pressed={selected===object.id}
    key={object.id} onFocus={()=>setFocused(object.id)} onKeyDown={event=>navigate(event,index)} onClick={()=>onSelect(object.id)}>
     {object.name} <small>{object.role!=='decoration'?object.role:''}</small>
   </button>)}
  </div>}
 </>;
}
