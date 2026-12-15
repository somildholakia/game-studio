import {useId,useLayoutEffect,useMemo,useRef,useState,type MouseEvent} from 'react';
import {addScene,orderedScenes,switchScene,renameScene,moveScene,moveSceneTo,removeScene,duplicateScene,campaignReadiness,MAIN_SCENE,MAX_SCENES} from '../core/scenes';
import type {Project} from '../core/project';
export function ScenePanel({project,onChange,disabled}:{project:Project;onChange:(p:Project)=>void;disabled:boolean}){
 const [name,setName]=useState('');const [error,setError]=useState('');const scenes=orderedScenes(project);
 const active=project.sceneId??MAIN_SCENE,currentIndex=scenes.findIndex(s=>s.id===active);
 const [showReadiness,setShowReadiness]=useState(false),readinessId=useId();
 const currentLevelHeading=useRef<HTMLHeadingElement>(null);
 const focusDestination=useRef<string|null>(null);
 const reorderedLevel=useRef<string|null>(null);
 const rowHeadings=useRef(new Map<string,HTMLHeadingElement>());
 useLayoutEffect(()=>{
  const id=reorderedLevel.current;
  reorderedLevel.current=null;
  if(id!==null)rowHeadings.current.get(id)?.focus();
 },[project]);
 useLayoutEffect(()=>{
  const destination=focusDestination.current;
  focusDestination.current=null;
  if(destination===active)currentLevelHeading.current?.focus();
 },[active,name,scenes.length]);
 const problems=useMemo(()=>showReadiness?campaignReadiness(project):[],[showReadiness,project]);
 const [placement,setPlacement]=useState<{active:string;from:number;count:number;to:number}|null>(null);
 const positionInput=useRef<HTMLSelectElement>(null);
 const position=placement?.active===active&&placement.from===currentIndex&&placement.count===scenes.length?placement.to:currentIndex;
 function apply(fn:()=>Project){try{onChange(fn());setError('');}catch(e){setError(String(e));}}
 function focusLevelAfterEdit(event:MouseEvent<HTMLButtonElement>,next:Project){
  if(event.detail===0||document.activeElement===event.currentTarget)focusDestination.current=next.sceneId??MAIN_SCENE;
  return next;
 }
 function editLevel(event:MouseEvent<HTMLButtonElement>,id:string){
  if(disabled||id===active)return;
  apply(()=>focusLevelAfterEdit(event,switchScene(project,id)));
 }
 function moveLevel(event:MouseEvent<HTMLButtonElement>,id:string,direction:-1|1){
  if(disabled)return;
  apply(()=>{
   const next=moveScene(project,id,direction);
   if(next!==project&&(event.detail===0||document.activeElement===event.currentTarget))reorderedLevel.current=id;
   return next;
  });
 }
 function deleteLevel(event:MouseEvent<HTMLButtonElement>,id:string,label:string){
  if(disabled||scenes.length<=1)return;
  const preserveFocus=event.detail===0||document.activeElement===event.currentTarget;
  if(!confirm('Delete level '+label+'? Undo can restore it.'))return;
  apply(()=>{
   const next=removeScene(project,id);
   if(preserveFocus)focusDestination.current=next.sceneId??MAIN_SCENE;
   return next;
  });
 }
 function saveLevelName(event:MouseEvent<HTMLButtonElement>,create:boolean){
  if(disabled||!name.trim()||(create&&scenes.length>=MAX_SCENES))return;
  apply(()=>{
   const next=create?addScene(project,name):renameScene(project,name);
   setName('');
   return focusLevelAfterEdit(event,next);
  });
 }
 return <fieldset disabled={disabled}><legend>Level Manager</legend><p className="hint">Levels play in this order. Assets and prefabs are shared across the game.</p>
 {scenes.map((s,i)=><div className="asset-item" key={s.id}><h3 className="level-row-heading" ref={element=>{if(element)rowHeadings.current.set(s.id,element);else rowHeadings.current.delete(s.id);if(s.id===active)currentLevelHeading.current=element;}} tabIndex={-1}>{i+1}. {s.name}{s.id===active?' (editing)':''}</h3><button disabled={s.id===active} onClick={event=>editLevel(event,s.id)}>Edit level {i+1}</button><button aria-label={'Move level '+(i+1)+' up'} disabled={i===0} onClick={event=>moveLevel(event,s.id,-1)}>↑</button><button aria-label={'Move level '+(i+1)+' down'} disabled={i===scenes.length-1} onClick={event=>moveLevel(event,s.id,1)}>↓</button><button aria-label={'Duplicate level '+(i+1)} disabled={scenes.length>=MAX_SCENES} onClick={event=>apply(()=>focusLevelAfterEdit(event,duplicateScene(project,s.id)))}>Duplicate</button><button aria-label={'Delete level '+(i+1)} disabled={scenes.length===1} onClick={event=>deleteLevel(event,s.id,s.name)}>Delete</button></div>)}
 {scenes.length>1&&<div role="group" aria-label="Reorder current level">
  <label>Position in campaign<select ref={positionInput} value={position} onChange={event=>setPlacement({active,from:currentIndex,count:scenes.length,to:Number(event.target.value)})}>
   {scenes.map((s,index)=><option key={s.id} value={index}>{index+1}{index===currentIndex?' (current)':''}</option>)}
  </select></label>
  <button disabled={position===currentIndex} onClick={event=>{
   if(document.activeElement===event.currentTarget)positionInput.current?.focus({preventScroll:true});
   apply(()=>moveSceneTo(project,active,position));setPlacement(null);
  }}>Move current level</button>
 </div>}
  <button type="button" aria-expanded={showReadiness} aria-controls={readinessId} onClick={()=>setShowReadiness(value=>!value)}>Check campaign readiness</button>
  <div id={readinessId} role="region" aria-label="Campaign readiness" hidden={!showReadiness}>
   <p className="hint" aria-live="polite">{problems.length?problems.length+(problems.length===1?' requirement needs attention.':' requirements need attention.'):scenes.length===1?'This level meets the player requirement. A win condition is optional for one level.':'All campaign levels meet the player and win requirements.'}</p>
   <p className="hint">This checks campaign structure, not whether the game can be completed.</p>
   {problems.length>0&&<ol>{scenes.map((scene,index)=>{
    const messages=problems.filter(problem=>problem.levelId===scene.id);
    if(!messages.length)return null;
    return <li key={scene.id}>
     <strong>Level {index+1}: {scene.name}</strong>
     <ul>{messages.map(problem=><li key={problem.message}>{problem.message}</li>)}</ul>
     {active!==scene.id&&<button type="button" onClick={event=>editLevel(event,scene.id)}>Edit level {index+1} to resolve campaign checks</button>}
    </li>;
   })}</ol>}
  </div>
 <label>Level name<input maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
 <button disabled={!name.trim()||scenes.length>=MAX_SCENES} onClick={event=>saveLevelName(event,true)}>Add level</button><button disabled={!name.trim()} onClick={event=>saveLevelName(event,false)}>Rename current level</button>{error&&<p role="alert">{error}</p>}</fieldset>;
}
