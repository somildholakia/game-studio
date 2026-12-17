import {Icon} from './Icon'
import {activities,copyLevel,gemCount,worlds,type Level} from './model'
import {MAX_SCENES} from '../core/scenes'
import {useState,type RefObject} from 'react'

export function Landscape({world}:{world:Level['world']}){
 const [sky,haze,grass,path,leaf,fruit]=worlds[world]
 return <svg className="atlasArt" aria-hidden="true" viewBox="0 0 160 72" preserveAspectRatio="xMidYMid slice">
  <path fill={sky} d="M0 0H160V72H0z"/>
  <circle cx="108" cy="25" r="15" fill="#fff7ca"/>
  <path fill={haze} d="M12 17q1-4 7-3q7-12 15 0q9-2 10 3zm51 7q4-6 8-4q6-9 11 0q7-1 9 4zm60-12q3-5 6-3q6-8 10 0q6-2 7 3z"/>
  <path fill={leaf} opacity=".45" d="M0 44L32 21 57 46 79 25 98 42 141 19 160 33V72H0"/>
  <path fill={haze} d="M22 28L32 21 44 33 32 28 30 31ZM71 33L79 25 87 33 79 30 75 33Z"/>
  <path fill={grass} d="M0 33Q42 60 88 42T160 35V72H0"/>
  <path fill={path} d="M90 41C54 56 127 57 94 72H52C130 56 46 58 90 41"/>
  <path fill={leaf} d="M0 50Q28 40 57 72H0M160 39Q117 55 114 72H160"/>
  {[[17,48,1.4],[33,54,1],[45,58,.7],[122,56,.8],[143,47,1.3]].map(([x,y,k],i)=>
   <g key={i} transform={'translate('+x+' '+y+') scale('+k+')'}>
    <path stroke="#664040" strokeWidth="3" d="M0 2V-14"/>
    <path fill={i%2?fruit:leaf} d="M0-24Q-17-3 0-5Q17-3 0-24"/>
    <path fill="#fff3be" opacity=".33" d="M0-24Q-17-3 0-5Z"/>
   </g>)}
  <path fill="#fff8df" d="M54 51L57 30H68L71 51Z"/>
  <path fill="#b7402c" d="M52 32L62 22 73 32ZM60 51V44Q62 41 65 44V51"/>
  <path stroke="#fffde8" strokeWidth="3.5" d="M51 24L74 40M55 44L70 20"/>
  <circle cx="62" cy="32" r="2.6" fill="#723327"/>
 </svg>
}

export function levelName(level:Level,n:number){
 return level.title.trim()||'Level '+(n+1)
}
type Props={
 modal:RefObject<HTMLDialogElement|null>
 levels:Level[]
 current:number
 open:(index:number)=>void
 test:(index:number)=>void
 replace:(next:Level[],index:number)=>void
}
export function Atlas({modal,levels,current,open,test,replace}:Props){
 const [filter,search]=useState('')
 const [renaming,rename]=useState<number|null>(null)
 const matching=levels.map((level,i)=>i===renaming||[i+1,levelName(level,i),level.world,...level.steps.map(b=>activities[b.kind][0])].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
 function change(i:number,action:'up'|'down'|'copy'|'trash'){
  const next=levels.slice()
  if(action==='copy'){
   next.splice(i+1,0,copyLevel(levels[i]))
   replace(next,i+1)
  }else if(action==='trash'){
   next.splice(i,1)
   replace(next,Math.min(i,next.length-1))
  }else{
   const dest=i+(action==='up'?-1:1)
   next.splice(dest,0,...next.splice(i,1))
   replace(next,dest)
  }
 }
 return <dialog className="atlas" ref={modal} aria-label="Campaign" onClose={()=>search('')}>
  <div className="panelTitle">Campaign · {levels.length} / {MAX_SCENES}
   <button aria-label="Close campaign" onClick={()=>modal.current?.close()}><Icon name="close"/></button>
  </div>
  <p>Each portal opens the next level. Select a landscape to edit that level.</p>
  <input type="search" className="atlasSearch" placeholder="Find a level, world or block" aria-label="Find a level" value={filter} onChange={e=>search(e.target.value)}/>
  <div className="atlasList">
   {!matching.includes(true)&&<p>No levels match. Try a world name or a block like “bridge”.</p>}
   {levels.map((l,i)=>matching[i]&&<div className="atlasRow" key={i} data-current={i===current}>
    <button className="openLevel" aria-label={'Open level '+(i+1)} onClick={()=>open(i)}>
     <Landscape world={l.world}/><span>{i+1}</span>
    </button>
    <div className="levelTitle">
     <input aria-label={'Level '+(i+1)+' name'} maxLength={40} onFocus={()=>rename(i)} onBlur={()=>rename(null)} value={l.title} placeholder={'Level '+(i+1)}
      onChange={e=>replace(levels.map((part,n)=>n===i?{...part,title:e.target.value}:part),current)}/>
     <small>{l.world} · {l.steps.length} steps · {l.steps.reduce((n,b)=>n+gemCount(b),0)} gems</small>
    </div>
    <div className="atlasTools">
     <button onClick={()=>test(i)} aria-label={'Play level '+(i+1)}><Icon name="play" size={14}/></button>
     {(['up','down','copy','trash'] as const).map((action,n)=>{
      const label=['Move up','Move down','Duplicate','Remove'][n]+' level '+(i+1)
      return <button key={action} title={label} aria-label={label}
       disabled={[i===0,i===levels.length-1,levels.length>=MAX_SCENES,levels.length===1][n]}
       onClick={()=>change(i,action)}><Icon name={action}/></button>
     })}
    </div>
   </div>)}
  </div>
  <div className="atlasFooter">
   <button disabled={levels.length>=MAX_SCENES} onClick={()=>{
    search('');replace([...levels,{title:'',world:levels[current].world,steps:[]}],levels.length)
    requestAnimationFrame(()=>modal.current?.querySelector<HTMLInputElement>('.atlasRow:last-child input')?.focus())
   }}><Icon name="add"/>Add level</button>
   <button className="primary" onClick={()=>open(current)}>Edit level {current+1}</button>
  </div>
 </dialog>
}
