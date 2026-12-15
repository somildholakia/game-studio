import {memo,useId,useLayoutEffect,useMemo,useRef,useState,type FocusEvent,type KeyboardEvent} from 'react';
import {roles,type Entity,type Role} from '../core/project';

const rowsPerPage=128;
type RoleFilter='all'|Role;
type PageChoice={page:number;query:string;role:RoleFilter;selected:string};
const pageOf=(index:number)=>Math.floor(index/rowsPerPage);
const modifiers=(event:KeyboardEvent)=>event.altKey||event.ctrlKey||event.metaKey||event.shiftKey;

export const SceneObjectBrowser=memo(function SceneObjectBrowser({entities,selected,disabled,onSelect}:{entities:readonly Entity[];selected:string;disabled:boolean;onSelect:(id:string)=>void}){
 const [search,setSearch]=useState(''),[role,setRole]=useState<RoleFilter>('all'),[focused,setFocused]=useState<string|null>(null),[choice,setChoice]=useState<PageChoice|null>(null);
 const input=useRef<HTMLInputElement>(null),pager=useRef<HTMLDivElement>(null),buttons=useRef(new Map<string,HTMLButtonElement>()),pendingFocus=useRef<string|null>(null),instructions=useId();
 const query=search.toLowerCase().trim();
 const {results,indices}=useMemo(()=>{
  const results=query||role!=='all'?entities.filter(object=>(role==='all'||(object.role??'decoration')===role)&&(!query||(object.name+' '+object.kind+' '+(object.role??'')).toLowerCase().includes(query))):entities;
  return {results,indices:new Map(results.map((object,i)=>[object.id,i]))};
 },[entities,query,role]);
 const focusedIndex=focused===null?-1:indices.get(focused)??-1;
 const selectedIndex=indices.get(selected)??-1;
 const lastPage=pageOf(Math.max(0,results.length-1));
 const explicit=choice?.query===query&&choice.role===role&&choice.selected===selected?choice.page:pageOf(Math.max(0,selectedIndex));
 const page=focusedIndex>=0?pageOf(focusedIndex):Math.min(lastPage,explicit);
 const start=page*rowsPerPage,rows=results.slice(start,start+rowsPerPage);
 const tabIndex=focusedIndex>=0?focusedIndex:selectedIndex>=start&&selectedIndex<start+rows.length?selectedIndex:start;
 // Moving to another page first mounts its rows, then focuses the requested
 // object before paint. A user-selected page itself never changes selection.
 useLayoutEffect(()=>{
  const id=pendingFocus.current;if(id===null)return;
  pendingFocus.current=null;
  if(!disabled)buttons.current.get(id)?.focus();
 },[page,focused,disabled]);
 function focusObject(index:number){
  const id=results[index]?.id;if(!id||disabled)return;
  const button=buttons.current.get(id);
  if(button)button.focus();
  else{pendingFocus.current=id;setFocused(id);}
 }
 function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number){
  if(modifiers(event))return;
  const n=results.length;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();input.current?.focus();return;}
  const next=event.key==='ArrowDown'?(index+1)%n:event.key==='ArrowUp'?(index+n-1)%n:event.key==='Home'?0:event.key==='End'?n-1
   :lastPage>0&&event.key==='PageDown'?Math.min(n-1,index+rowsPerPage):lastPage>0&&event.key==='PageUp'?Math.max(0,index-rowsPerPage):null;
  if(next===null||!n)return;
  event.preventDefault();event.stopPropagation();
  focusObject(next);
 }
 function choosePage(next:number){
  if(disabled||next<0||next>lastPage)return;
  pendingFocus.current=null;setFocused(null);setChoice({query,role,selected,page:next});
 }
 function clearFilters(){
  pendingFocus.current=null;setFocused(null);setChoice(null);setSearch('');setRole('all');input.current?.focus();
 }
 function leave(event:FocusEvent<HTMLDivElement>){
  const next=event.relatedTarget;
  if(pendingFocus.current!==null||(next instanceof Node&&event.currentTarget.contains(next)))return;
  // Moving into the paging controls keeps them relative to the page just left.
  if(next instanceof Node&&pager.current?.contains(next))setChoice({query,role,selected,page});
  setFocused(null);
 }
 return <>
  <label>Filter scene objects by role<select disabled={disabled} value={role} onChange={e=>{
   const next=e.target.value as RoleFilter;
   if(next!=='all'&&!roles.includes(next))return;
   pendingFocus.current=null;setFocused(null);setChoice(null);setRole(next);
  }}><option value="all">All roles</option>{roles.map(item=><option key={item} value={item}>{item[0].toUpperCase()+item.slice(1)}</option>)}</select></label>
  <label>Find scene objects<input ref={input} type="search" value={search} placeholder="Search by name or role"
   onChange={e=>{pendingFocus.current=null;setFocused(null);setChoice(null);setSearch(e.target.value);}}
   onKeyDown={e=>{if(e.key==='ArrowDown'&&!modifiers(e)&&results.length&&!disabled){e.preventDefault();focusObject(tabIndex);}}}/></label>
  <p id={instructions} className="hint">Use ↑ or ↓ to move, Home or End to jump, and Enter or Space to select. Escape returns to search.{lastPage>0?' Page Up and Page Down move through large results. From search, ↓ jumps into the list.':''}</p>
  <p className="hint" aria-live="polite" aria-atomic="true">{results.length?(results.length+' '+(results.length===1?'object':'objects')+(lastPage>0?' · Showing '+(start+1)+'–'+(start+rows.length):'')):(query||role!=='all'?'No matching objects.':'No scene objects yet.')}</p>
  {!results.length&&(query||role!=='all')&&<button type="button" disabled={disabled} onClick={clearFilters}>Clear scene search and role filter</button>}
  {lastPage>0&&<div ref={pager} className="scene-object-pages" role="group" aria-label="Scene object pages">
   <button disabled={disabled} aria-disabled={page===0||disabled} onClick={()=>choosePage(page-1)}>Previous object page</button>
   <button disabled={disabled} aria-disabled={page===lastPage||disabled} onClick={()=>choosePage(page+1)}>Next object page</button>
   <button disabled={disabled} aria-disabled={disabled||selectedIndex<0} onClick={()=>focusObject(selectedIndex)}>Reveal selected object</button>
  </div>}
  {rows.length>0&&<div className="scene-object-toolbar" role="toolbar" aria-orientation="vertical" aria-label="Scene objects" aria-describedby={instructions} onBlur={leave}>
   {rows.map((object,index)=><button ref={node=>{if(node)buttons.current.set(object.id,node);else buttons.current.delete(object.id);}}
    disabled={disabled} tabIndex={!disabled&&tabIndex===start+index?0:-1} className={'entity '+(selected===object.id?'selected':'')} aria-pressed={selected===object.id}
    key={object.id} onFocus={()=>setFocused(object.id)} onKeyDown={event=>navigate(event,start+index)} onClick={()=>onSelect(object.id)}>
     {object.name} <small>{object.role!=='decoration'?object.role:''}</small>
   </button>)}
  </div>}
 </>;
});

