import {Saves} from './Saves'
import {Play3D} from './Play3D'
import {Atlas,Landscape,levelName} from './Atlas'
import {MAX_SCENES} from '../core/scenes'
import {addBuild,expedition,builds,suggestions,type Build} from './guide'
import {stageCopy} from './Transfer'
import {Fragment,useEffect,useRef,useState,type PointerEvent} from 'react'
import {RuleCanvas,outcome} from './RuleCanvas'
import {gemCount,maxFileBytes,joinLevels,splitLevels,type Level,activities,challenge,block,compileFlow,effects,events,example,insert,readFlow,worlds,type Block,type Flow,type Kind} from './model'
import {start,commit,undo,redo} from '../core/history'
import {downloadJson,downloadProjectJson} from '../editor/projectDownload'
import {downloadGame} from '../core/exportGame'
import {downloadFlowGame} from './download'
import {Run,Picture} from './Run'
import {Icon,type SymbolName} from './Icon'
import './studio.css'
import './run.css'

const key='studio:flow:1'
const hints:Record<Kind,string>={
 bonus:'Run through the gold ring to earn points once. You can skip it and still finish.',
 wander:'Catch the gem as it moves from side to side. It counts toward gates and the portal.',
 switch:'Step on the gold pad to open its blue door. Choose a lane for the pad.',
 wall:'A tall wall blocks one lane. Steer around it.',
 lava:'Jump over the glowing strip. Touching it costs a life.',
 ferry:'Wait at the edge for the raft. Step on, release forward and ride to the other side.',
 tunnel:'A shaded arch with solid columns. Run through the center.',
 gems:'The portal opens after you collect every gem in this level.',
 save:'If you fall, restart here with the gems and points you had when you crossed.',
 gate:'The gate opens after you collect all gems placed before it in this level.',
 jump:'Press Space or tap Jump to clear the hurdle.',
 gap:'Jump just before the edge. Falling costs a life.',
 patrol:'The guard moves across the path. Time your run or jump over it.',
 crate:'Drag this into the route to add a box you can push or dodge.',
 note:'The player sees this message when they pass the sign.',
 level:'Add a portal and start a fresh level. Lives, score and gems reset.',
 points:'Add these points each time the event happens.',
 say:'Replace the current hint with your message.',
 chime:'Play a short sound after the event.',
 win:'Finish the level early, even if gems remain.',
 lose:'Stop the run when the condition is met.'
}
const groups:[string,Kind[]][]=[['Collect & progress',['gems','wander','save','gate','switch','bonus']],['Obstacles',['jump','gap','patrol','crate','wall','lava','ferry']],['Story & levels',['note','tunnel','level']]]
function icon(name:SymbolName){
 return <span className={'badge b-'+name}><Icon name={name} size={21}/></span>
}
function load(){
 try{const raw=localStorage.getItem(key);return {data:raw?readFlow(raw):example(),ok:true}}
 catch{return {data:example(),ok:false}}
}
function describe(b:Block,gems:number){
 if(effects.includes(b.kind))return 'When '+events[b.event].toLowerCase()+(b.event==='second'?' ('+b.after+'s)':'')+(b.minimum?' · score ≥ '+b.minimum:'')
 switch(b.kind){
  case 'bonus':return '+'+b.n+' points · '+['Left','Center','Right'][b.lane+1]+' lane'
  case 'tunnel':return 'Pass through the center'
  case 'lava':return ['Narrow','Medium','Wide'][b.n-1]+' strip'
  case 'wander':case 'ferry':return 'Round trip · '+b.n+'s'
  case 'gems':return b.n+(b.n===1?' gem':' gems')+' · '+['Left','Center','Right'][b.lane+1]+' lane'
  case 'patrol':return 'Crosses the trail every '+b.n/2+'s'
  case 'jump':return ['Low','Medium','High'][b.n-1]+' hurdle'
  case 'gap':return ['Short','Medium','Long'][b.n-1]+' jump'
  case 'save':return 'Keep gems and points'
  case 'gate':return gems?'Requires '+gems+(gems===1?' gem':' gems'):'Open · add gems above'
  case 'level':return 'Finish here and start a new trail'
  case 'note':return b.text||'Empty sign'
  default:return ['Left','Center','Right'][b.lane+1]+' lane'
 }
}
export function Studio(){
 const [boot]=useState(load)
 const [history,set]=useState(()=>start(boot.data)),f=history.present
 const [tab,switchTab]=useState<'blocks'|'rules'>('blocks')
 const [id,select]=useState(splitLevels(f)[0].steps[0]?.id??'start')
 const [drawer,show]=useState<''|'library'|'settings'>('')
 const [use3D,mode]=useState(false)
 const [playing,play]=useState<number|null>(null),[saved,save]=useState(boot.ok)
 const [query,search]=useState(''),[slot,choose]=useState<number|null>(null)
 const [alert,notify]=useState(''),[busy,wait]=useState(false)
 const file=useRef<HTMLInputElement>(null),menu=useRef<HTMLDialogElement>(null)
 const runButton=useRef<HTMLButtonElement>(null)
 const stage=useRef<HTMLDivElement>(null)
 const [hover,mark]=useState<number|null>(null)
 const touch=useRef<{pointer:number;x:number;y:number;b:Block;when?:Block['event'];build?:Build;active:boolean}|null>(null)
 const ghost=useRef<HTMLDivElement>(null)
 const atlas=useRef<HTMLDialogElement>(null)
 const [levelIndex,go]=useState(0)
 const levels=splitLevels(f),levelCount=levels.length
 const currentLevel=Math.min(levelIndex,levelCount-1),level=levels[currentLevel]
 const rules=tab==='rules',list=rules?f.rules:level.steps,i=list.findIndex(b=>b.id===id),item=list[i]
 const dest=slot??list.length
 const [kitsOnly,browseKits]=useState(false)
 function navigate(n:number){
  go(n);switchTab('blocks');select(levels[n].steps[0]?.id??'start')
  show('');choose(null);search('');browseKits(false);atlas.current?.close()
  stage.current?.scrollTo(0,0)
 }
 function replaceLevels(next:Level[],n:number){
  edit(joinLevels(f,next));go(n);choose(null)
  if(!rules&&next[n].steps!==level.steps)select(next[n].steps[0]?.id??'start')
 }
 function patchLevel(patch:Partial<Level>){
  edit(joinLevels(f,levels.map((l,n)=>n===currentLevel?{...l,...patch}:l)))
 }
 function changeList(next:Block[]){
  if(rules)edit({rules:next})
  else patchLevel({steps:next})
 }
 function splitHere(at:number){
  if(levelCount>=MAX_SCENES){notify('This campaign already has 32 levels.');return}
  const next=levels.slice()
  next.splice(currentLevel,1,{...level,steps:list.slice(0,at)},{title:'',world:level.world,steps:list.slice(at)})
  replaceLevels(next,currentLevel+1)
  show('');search('');browseKits(false);stage.current?.scrollTo(0,0)
 }
 const tips=suggestions(f)
 const scroll=useRef(0)
 useEffect(()=>{
  const active=document.querySelector<HTMLElement>('.routeStrip button[aria-pressed=true]')
  if(active&&active.parentElement){
   const row=active.parentElement
   row.scrollLeft+=active.getBoundingClientRect().left-row.getBoundingClientRect().left-row.clientWidth/2+active.offsetWidth/2
  }
 },[id,playing])
 useEffect(()=>{
  function shortcut(e:KeyboardEvent){
   if(playing!==null||menu.current?.open||atlas.current?.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
   if(e.key==='Escape'){show('');choose(null);search('')}
   if(e.key==='/'&&!e.ctrlKey&&!e.metaKey){
    e.preventDefault();show('library')
    requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.searchBar input')?.focus())
   }
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();set(e.shiftKey?redo:undo);choose(null)
   }
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[playing])
 function reveal(target:string){
  select(target);choose(null);show('')
  requestAnimationFrame(()=>document.getElementById('step-'+target)?.scrollIntoView({block:'nearest'}))
 }
 function addSet(k:Build,at:number){
  try{
   const {blocks,first}=addBuild({...f,blocks:list},k,at)
   changeList(blocks);reveal(first.id);notify('Added 3 steps. Select any step to change it.')
  }catch(e){notify((e as Error).message)}
 }
 function tip(b:Block){
  const t=tips.get(b.id)
  if(!t)return null
  return <div className="flowTip"><span>{t.why}</span><button onClick={()=>{
   try{const next=t.fix();edit(next)
    if(next.blocks.length>f.blocks.length){
     const index=next.blocks.findIndex(b=>!f.blocks.includes(b))
     go(next.blocks.slice(0,index).filter(b=>b.kind==='level').length)
    }
    notify('Updated your flow. Use Undo to go back.')}
   catch(e){notify((e as Error).message)}
  }}>{t.label}</button></div>
 }
 function run(level:number,webgl=false){
  atlas.current?.close();mode(webgl)
  scroll.current=stage.current?.scrollTop??0
  play(level);show('')
 }
 useEffect(()=>{
  if(!boot.ok)return
  try{localStorage.setItem(key,JSON.stringify(f));save(true)}catch{save(false)}
 },[f,boot])
 useEffect(()=>{
  if(!alert)return
  const timer=setTimeout(()=>notify(''),3800)
  return ()=>clearTimeout(timer)
 },[alert])
 const edit=(patch:Partial<Flow>)=>set(h=>commit(h,{...h.present,...patch}))
 const update=(patch:Partial<Block>)=>changeList(list.map(b=>b.id===id?{...b,...patch}:b))
 function replaceProject(next:Flow){
  set(h=>commit(h,next))
  go(0);browseKits(false);stage.current?.scrollTo(0,0);switchTab('blocks');select(splitLevels(next)[0].steps[0]?.id??'start');choose(null);search('');show('');menu.current?.close()
 }
 function place(b:Block,at:number){
  try{
   if(b.kind==='level'){splitHere(at);return}
   changeList(insert(list,b,at))
   select(b.id);choose(null);show(rules&&!list.includes(b)?'settings':'');mark(null)
   requestAnimationFrame(()=>document.getElementById('step-'+b.id)?.scrollIntoView({block:'nearest'}))
  }catch(e){notify((e as Error).message)}
 }
 function findSlot(y:number){
  const rows=Array.from(stage.current!.querySelectorAll('[data-row]'))
  const index=rows.findIndex(el=>{const box=el.getBoundingClientRect();return box.top+box.height/2>y})
  return index<0?list.length:index
 }
 function setRule(target:Block,patch:Partial<Block>){
  edit({rules:f.rules.map(b=>b===target?{...b,...patch}:b)})
  select(target.id);choose(null)
 }
 function attach(event:Block['event'],target:Block|undefined,at:number){
  if(target)setRule(target,{event})
  else place({...block('say'),event},at)
  show('')
 }
 function dropTarget(x:number,y:number){
  const el=document.elementFromPoint(x,y)
  return {target:f.rules.find(b=>b.id===el?.closest<HTMLElement>('[data-rule]')?.dataset.rule),side:el?.closest<HTMLElement>('[data-side]')?.dataset.side}
 }
 function draggable(get:()=>Block,when?:Block['event'],build?:Build){
  return {
   onPointerDown(e:PointerEvent<HTMLButtonElement>){
    if(!e.isPrimary||e.button!==0||e.pointerType==='touch'&&!(e.target as Element).closest('.grip'))return
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,b:get(),when,build,active:false}
   },
   onPointerMove(e:PointerEvent<HTMLButtonElement>){
    const t=touch.current
    if(!t||t.pointer!==e.pointerId||(!t.active&&Math.hypot(t.x-e.clientX,t.y-e.clientY)<6))return
    t.active=true
    const g=ghost.current!;g.hidden=false;g.textContent=t.build?builds[t.build].label:t.when?events[t.when]:activities[t.b.kind][0]
    g.style.left=e.clientX+'px';g.style.top=e.clientY+'px'
    const box=stage.current!.getBoundingClientRect()
    if(e.clientY<box.top+45)stage.current!.scrollTop-=12
    if(e.clientY>box.bottom-45)stage.current!.scrollTop+=12
    const drop=dropTarget(e.clientX,e.clientY)
    const replace=rules&&drop.target&&(t.when||!list.includes(t.b)&&drop.side)
    stage.current!.querySelector('.dropHere')?.classList.remove('dropHere')
    if(replace){
     document.elementFromPoint(e.clientX,e.clientY)?.closest(t.when?'.eventLine,[data-rule]':'[data-side]')?.classList.add('dropHere')
     mark(null)
    }else mark(findSlot(e.clientY))
   },
   onLostPointerCapture(){if(touch.current)endTouch()},
   onPointerCancel(){endTouch()},
   onPointerUp(e:PointerEvent<HTMLButtonElement>){if(e.pointerId===touch.current?.pointer)endTouch(e)}
  }
 }
 function handle(){
  return <span className="grip" aria-hidden="true">⠿</span>
 }
 function endTouch(e?:PointerEvent){
  const t=touch.current;touch.current=null;ghost.current!.hidden=true;mark(null)
  stage.current?.querySelector('.dropHere')?.classList.remove('dropHere')
  if(!e||!t?.active)return
  const box=stage.current!.getBoundingClientRect()
  if(e.clientY>=box.top&&e.clientY<=box.bottom&&e.clientX>=box.left&&e.clientX<=box.right){
   const {target,side}=dropTarget(e.clientX,e.clientY)
   if(t.build)addSet(t.build,findSlot(e.clientY))
   else if(t.when)attach(t.when,target,findSlot(e.clientY))
   else if(rules&&target&&side&&!list.includes(t.b)){
    const action=outcome(t.b.kind)
    setRule(target,side==='no'&&target.choice?{choice:{...target.choice,otherwise:action}}:action)
   }else place(t.b,findSlot(e.clientY))
  }
  const target=e.currentTarget
  target.addEventListener('click',ev=>{ev.stopPropagation();ev.preventDefault()},{once:true,capture:true,signal:AbortSignal.timeout(250)})
 }
 function connector(n:number){
  return <div className={'wire '+(hover===n||slot===n?'target':'')}><button aria-label={'Insert at position '+(n+1)} onClick={()=>{choose(slot===n?null:n);show('library');search('');browseKits(false)}}><Icon name="add" size={14}/></button></div>
 }
 function changeTab(next:typeof tab){
  browseKits(false);switchTab(next);select((next==='blocks'?level.steps:f.rules)[0]?.id??'start');choose(null);search('');show('');stage.current?.scrollTo(0,0)
 }
 async function download(webgl=false){
  wait(true);menu.current?.close()
  try{if(webgl)await downloadGame(compileFlow(f));else await downloadFlowGame(f)}
  catch(e){notify(String(e))}finally{wait(false)}
 }
 async function open(file:File){
  try{if(file.size>maxFileBytes)throw Error('Choose a smaller flow file')
   const next=readFlow(await file.text());replaceProject(next)
  }catch(e){notify('Cannot open flow. '+(e as Error).message)}
 }
 const palette:[string,Kind[]][]=rules?[['Actions',effects]]:groups
 const matches=(!rules&&kitsOnly&&!query?[]:palette).map(([name,kinds])=>({name,kinds:kinds.filter(k=>activities[k][0].toLowerCase().includes(query.trim().toLowerCase()))})).filter(g=>g.kinds.length)
 const triggers=(Object.keys(events) as Block['event'][]).filter(k=>events[k].toLowerCase().includes(query.trim().toLowerCase()))
 const kits=rules?[]:(Object.keys(builds) as Build[]).filter(k=>(builds[k].label+' '+builds[k].hint).toLowerCase().includes(query.trim().toLowerCase()))
 const visibleKits=!kitsOnly&&!query?kits.filter(k=>['treasure','leap','slalom'].includes(k)):kits
 const current=item?activities[item.kind]:null
 let gems=0
 function exitGame(){
  play(null);requestAnimationFrame(()=>{stage.current?.scrollTo(0,scroll.current);runButton.current?.focus()})
 }
 if(playing!==null)return use3D?<Play3D flow={f} initialLevel={playing} close={exitGame} fallback={level=>{mode(false);play(level)}}/>:<Run flow={f} initialLevel={playing} close={exitGame}/>
 return <div className="flowStudio">
 <div className="flowTop">
 <div className="wordmark"><svg width="42" height="40" viewBox="0 0 44 42" aria-hidden="true">
 <path fill="#ea6028" d="M2 3L16 9Q22 7 28 9L42 3L39 23Q37 33 22 40Q7 33 5 23Z"/>
 <path fill="#fff3d2" d="M5 21Q16 20 22 31Q28 20 39 21Q39 33 22 40Q5 33 5 21"/>
 <path fill="#752f37" d="M6 8L13 12L7 16ZM38 8L31 12L37 16Z"/>
 <path stroke="#402639" strokeLinecap="round" strokeWidth="3.5" d="M14 20v2M30 20v2M20 31h4l-2 2Z"/>
 </svg>Game Studio</div>
 <button className="projectName" onClick={()=>menu.current?.showModal()}><Icon name="folder"/><b>{f.name||'My game'}</b><Icon name="down" size={14}/></button>
 <span className="persist">{saved?'✓ Saved here':'Unsaved · download flow'}</span>
 <div className="spacer"/>
 <button className="square" aria-label="Undo" disabled={!history.past.length} onClick={()=>{set(undo);choose(null)}}><Icon name="undo"/></button>
 <button className="square" aria-label="Redo" disabled={!history.future.length} onClick={()=>{set(redo);choose(null)}}><Icon name="redo"/></button>
 <button className="exportBtn" aria-label="Export game" disabled={busy} onClick={()=>menu.current?.showModal()}><Icon name="download"/><span>Export</span></button>
 <button className="play3D" aria-label="Play in 3D" title="Play in 3D" onClick={()=>run(0,true)}><Icon name="start"/><span>3D</span></button>
 <button className="primary" ref={runButton} onClick={()=>run(0)}><Icon name="play" size={16}/>Play</button>
 </div>
 <div className={'flowLayout drawer-'+drawer}>
 <div className="shelf" key={tab}>
 <div className="panelTitle">{rules?'Rule blocks':'Block library'}<button className="mobileOnly" onClick={()=>show('')} aria-label="Close blocks"><Icon name="close"/></button></div>
 <div className="searchBar"><Icon name="search"/><input type="search" placeholder={'Find a block'} aria-label="Find blocks" value={query} onChange={e=>search(e.target.value)}/></div>
 {!rules&&!query&&<div className="libraryTabs">
 <button aria-pressed={!kitsOnly} onClick={()=>browseKits(false)}>All blocks</button>
 <button aria-pressed={kitsOnly} onClick={()=>browseKits(true)}>Kits · {kits.length}</button></div>}
 {slot!==null&&<button className="insertNote" onClick={()=>{choose(null);show('')}}>Insert at step {slot+1} <Icon name="close" size={15}/></button>}
 {!kits.length&&!matches.length&&(!rules||!triggers.length)&&<p>No matches. Try a shorter name.</p>}
 {!!visibleKits.length&&<><h3>Quick builds</h3>
 {visibleKits.map(k=><button key={k} className={'brick kit kit-'+k} {...draggable(()=>block('gems'),undefined,k)} onClick={()=>addSet(k,dest)}>
 {icon(builds[k].icon)}<span>{builds[k].label}<small>{builds[k].hint}</small></span>{handle()}</button>)}</>}
 {matches.map(group=><Fragment key={group.name}><h3>{group.name}</h3>
 {group.kinds.map(k=><button key={k} className="brick" {...draggable(()=>block(k))} onClick={()=>place(block(k),dest)}>
 {icon(k)}{activities[k][0]}{handle()}</button>)}</Fragment>)}
 {rules&&triggers.length>0&&<><h3>When</h3>{triggers.map(k=><button key={k} className="brick" {...draggable(()=>block('say'),k)} onClick={()=>attach(k,slot===null?item:undefined,dest)}>
 {icon('rules')}{events[k]}{handle()}</button>)}</>}
 <a className="advanced"  href="?advanced">Advanced editor ↗</a>
 </div>
 <div className="flowMid">
 <div className="modeBar">
 <button className="atlasBtn" onClick={()=>{show('');atlas.current?.showModal()}} aria-label="Campaign"><Icon name="map"/><span>Campaign</span></button>
 <div className="switches"><button aria-pressed={!rules} onClick={()=>changeTab('blocks')}><Icon name="route"/>Level flow</button>
 <button aria-pressed={rules} onClick={()=>changeTab('rules')}><Icon name="rules"/>Game rules</button></div>
 <button className="mobileOnly square" onClick={()=>show('settings')} aria-label="Open settings"><Icon name="edit"/></button>
 </div>
 {!rules&&<div className="levelBar">
 <button className="landscapeBtn" onClick={()=>atlas.current?.showModal()} aria-label="Manage levels"><Landscape world={level.world}/></button>
 <div className="currentTitle"><small>{levelCount>1?'Level '+(currentLevel+1)+' of '+levelCount:level.world} · {list.length} / 24 steps</small>
 <button onClick={()=>atlas.current?.showModal()}>{levelName(level,currentLevel)} <Icon name="edit" size={14}/></button></div>
 {levelCount>1&&<><button className="square" aria-label="Previous level" disabled={!currentLevel} onClick={()=>navigate(currentLevel-1)}><Icon name="left"/></button>
 <button className="square" aria-label="Following level" disabled={currentLevel===levelCount-1} onClick={()=>navigate(currentLevel+1)}><Icon name="right"/></button></>}
 <button className="newLevel" aria-label="Add a level" title="Add a level" disabled={levelCount>=MAX_SCENES} onClick={()=>splitHere(list.length)}><Icon name="add"/><span>Level</span></button>
 </div>}
 <div className="flowCanvas" ref={stage}>
 <div className="rail">
 <p className="intro">{rules?'Drop an event on a rule or an action on a branch.':<><span className="desktopOnly">Drag blocks between steps or click a block to add it.</span><span className="mobileOnly">Tap + to insert a block. Drag its handle to move it.</span></>}</p>
 <button id="step-start" className={'cap '+(id==='start'?'focused':'')} onClick={()=>{select('start');show('settings')}}>{icon(rules?'rules':'start')}{rules?'When an event happens':'Start game'}</button>
 {connector(0)}
 {list.map((b,n)=>{
  if(rules)return <Fragment key={b.id}><RuleCanvas item={b} number={n+1} selected={id===b.id} drag={draggable(()=>b)} pick={()=>{select(b.id);choose(null);show('settings')}} update={patch=>setRule(b,patch)}/>{tip(b)}{connector(n+1)}</Fragment>
  if(b.kind==='level')gems=0
  gems+=gemCount(b)
  return <Fragment key={b.id}><button data-row id={'step-'+b.id} {...draggable(()=>b)} aria-pressed={id===b.id}
  className={"flowCard kind-"+b.kind} onClick={()=>{select(b.id);choose(null);show('settings')}}>
  {handle()}{icon(b.kind)}<span><b>{activities[b.kind][0]}{b.kind==='points'?'  +'+b.n:''}</b>
  <small>{describe(b,gems)}</small></span><span className="number">{String(n+1).padStart(2,'0')}</span></button>
  {tip(b)}{connector(n+1)}</Fragment>
 })}
 {!list.length&&<button className="emptySlot" onClick={()=>{show('library');choose(0);search('');requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.searchBar input')?.focus())}}>＋ Add your first {rules?'action':'block'}</button>}
 <div className="cap end">{icon(rules?'save':'finish')}{rules?'Continue playing':currentLevel+1<levelCount?'Portal to level '+(currentLevel+2):'Reach the portal'}</div>
 </div></div>
 <div className="flowBottom">
 {!rules&&levelCount>1?<div className="levelNav">
 <select aria-label="Go to level" value={currentLevel} onChange={e=>navigate(+e.target.value)}>
 {levels.map((l,n)=><option key={n} value={n}>{n+1} / {levelCount} · {levelName(l,n)}</option>)}</select>
 <button aria-label={'Test level '+(currentLevel+1)} onClick={()=>run(currentLevel)}><Icon name="play" size={13}/>Test</button></div>:<span>{levelCount} level{levelCount===1?'':'s'}　·　{f.blocks.length} block{f.blocks.length===1?'':'s'}　·　{f.rules.length} rule{f.rules.length===1?'':'s'}</span>}
 <button className="mobileOnly primary" onClick={()=>{choose(null);show('library')}}>＋ Add {rules?'action':'block'}</button>
 {levelCount===1&&<button className="desktopOnly" onClick={()=>{const fresh=example(true);replaceProject(fresh)}}>Start blank</button>}</div>
 </div>
 <div className="details">
 <div className="panelTitle">Game preview<button aria-label="Close settings" className="mobileOnly" onClick={()=>show('')}><Icon name="close"/></button></div>
 <button className="picture" aria-label={'Play from level '+(currentLevel+1)} onClick={()=>run(currentLevel)}><Picture flow={f} level={currentLevel} focus={item?.id}/><span><Icon name="play" size={12}/> Test level {currentLevel+1}</span></button>
 {!rules&&level.steps.length>1&&<div className="routeStrip" aria-label="Jump to step">
 {level.steps.map((step,n)=><button key={step.id} className={'b-'+step.kind} aria-label={'Go to step '+(n+1)} title={activities[step.kind][0]} aria-pressed={step.id===id} onClick={()=>reveal(step.id)}><Icon name={step.kind} size={17}/></button>)}
 </div>}
 <div className="settings">
 {item&&current?<><div className="settingsTitle">{icon(item.kind)}<b>{current[0]}</b></div>
 {rules&&<label>When<select value={item.event} onChange={e=>update({event:e.target.value as Block['event']})}>
 {Object.entries(events).map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>}
 {rules&&item.event==='second'&&<Range label="After (seconds)" min={1} max={300} value={item.after} set={after=>update({after})}/>}
 {current.length>1&&<Range label={current[1]!} min={current[2]!} max={current[3]!} value={item.n} set={n=>update({n})}/>}
 {(item.kind==='note'||item.kind==='say')&&<label>Message<input value={item.text} maxLength={100} onChange={e=>update({text:e.target.value})}/></label>}
 {(['gems','crate','bonus','wall','switch'].includes(item.kind))&&<label>Lane<select value={item.lane} onChange={e=>update({lane:+e.target.value})}><option value="-1">Left</option><option value="0">Center</option><option value="1">Right</option></select></label>}
 {rules&&<Range label="Minimum score" min={0} max={1000} value={item.minimum} set={minimum=>update({minimum})}/>}
 <p>{hints[item.kind]}</p>
 {!rules&&levelCount>1&&<label className="sendStep">Copy step to another level
 <select value="" onChange={e=>{
  if(!e.target.value)return
  const target=+e.target.value
  const copy={...item,id:crypto.randomUUID()}
  const next=levels.map((l,n)=>n===target?{...l,steps:[...l.steps,copy]}:l)
  replaceLevels(next,target);reveal(copy.id);notify('Copied to level '+(target+1))
 }}>
 <option value="">Choose a level…</option>
 {levels.map((l,n)=>n!==currentLevel&&<option key={n} value={n} disabled={l.steps.length>=24}>{n+1} · {levelName(l,n)}{l.steps.length>=24?' (full)':''}</option>)}
 </select></label>}
 <div className="arrange">{(['up','down','copy','trash'] as const).map((name,n)=><button key={name} aria-label={['Move up','Move down','Duplicate block','Remove block'][n]} disabled={n===0&&i===0||n===1&&i===list.length-1}
 onClick={()=>{if(n<2)place(item,n===0?i-1:i+2);else if(n===2)place({...item,id:crypto.randomUUID()},i+1);else{changeList(list.filter(b=>b!==item));select(list[i+1]?.id??list[i-1]?.id??'start');choose(null)}}}><Icon name={name}/></button>)}</div>
 </>:<><b>Game settings</b><Range label="Lives" min={1} max={9} value={f.lives} set={lives=>edit({lives})}/>
 <Range label="Running speed" min={4} max={8} value={f.speed} set={speed=>edit({speed})}/></>}
 </div>
 <div className="worlds"><h3>Level world</h3>{(Object.keys(worlds) as Flow['world'][]).map(w=><button key={w} aria-pressed={w===level.world} onClick={()=>patchLevel({world:w})}><Landscape world={w}/>{w}</button>)}</div>
 {item&&<button className="configure" onClick={()=>select('start')}>Edit speed & lives</button>}
 </div>
 </div>
 <Atlas modal={atlas} levels={levels} current={currentLevel} open={navigate} test={run} replace={replaceLevels}/>
 <div ref={ghost} hidden className="ghost"/>
 {alert&&!menu.current?.open&&<div role="alert" className="toast">{alert}</div>}
 <input ref={file} hidden type="file" accept=".json" onChange={e=>{const data=e.target.files?.[0];if(data)void open(data);e.target.value=''}}/>
 <dialog ref={menu} className="fileMenu">
 <div className="panelTitle">Your game<button aria-label="Close" onClick={()=>menu.current?.close()}><Icon name="close"/></button></div>
 {alert&&<p role="alert">{alert}</p>}
 <label>Game name<input value={f.name} maxLength={48} onChange={e=>edit({name:e.target.value})}/></label>
 <button className="primary" disabled={busy} onClick={()=>void download()}><Icon name="download"/>Download playable game</button>
 <button onClick={()=>downloadJson(f,'game.flow.json')}>Save editable flow</button>
 <button onClick={()=>file.current?.click()}>Open saved flow</button>
 <Saves flow={f} open={replaceProject} notify={notify}/>
 <div className="arrange">{[true,false].map(blank=><button key={String(blank)} onClick={()=>{const next=example(blank);replaceProject(next)}}>{blank?'New blank game':'Try example'}</button>)}</div>
 <button onClick={()=>{const next=challenge();replaceProject(next);changeTab('rules');select(next.rules[1].id)}}>Try Dusk Dash · branching rules</button>
 <button className="trailDemo" onClick={()=>{const next=expedition(f);replaceProject(next)}}><Landscape world="Maple"/>Try The Sunstone Trail · 6 levels</button>
 <details><summary>Advanced 3D tools</summary>
 <p>Export an independent copy for the 3D editor. Changes there stay separate from your flow.</p>
 <button onClick={()=>{try{stageCopy(f)}catch{notify("Session storage unavailable. Download the 3D project instead.")}}}>Edit a 3D copy</button>
 <button onClick={()=>downloadProjectJson(compileFlow(f),'course.game-studio.json')}>Download 3D project</button>
 <button disabled={busy} onClick={()=>void download(true)}>Download WebGL game</button>
 <a href="?advanced">Open advanced editor ↗</a></details>
 </dialog>
 </div>
}
function Range({label,min,max,value,set}:{label:string;min:number;max:number;value:number;set:(v:number)=>void}){
 return <label className="flowRange">{label}<output>{value}</output><input type="range" aria-label={label} min={min} max={max} value={value} onChange={e=>set(+e.target.value)}/></label>
}
