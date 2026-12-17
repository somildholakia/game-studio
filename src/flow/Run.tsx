import {useEffect,useMemo,useRef,useState} from 'react'
import {createAudio,type Cue} from '../runtime/audio'
import {begin,advance,compileWorld} from '../runtime/simulation'
import {bindTouchControls,type Control} from '../runtime/controls'
import {campaign} from '../core/scenes'
import {compileFlow,previewLevel,type Flow} from './model'
import {draw} from './landscape'

export function Picture({flow,level=0,focus}:{flow:Flow;level?:number;focus?:string}){
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const positions=new Map<string,number>()
  const project=previewLevel(flow,level,positions)
  const view=canvas.current!,state=begin(project)
  state.position=[0,.8,positions.get(focus??'')??0]
  const paint=()=>draw(view,project,state,flow.chapters?.[level]?.world??flow.world,0)
  const observer=new ResizeObserver(paint)
  observer.observe(view);paint()
  return ()=>observer.disconnect()
 },[flow,level,focus])
 return <canvas aria-label="Course preview" ref={canvas}/>
}
const keys:Record<string,Control>={w:'up',arrowup:'up',a:'left',arrowleft:'left',s:'down',arrowdown:'down',d:'right',arrowright:'right',' ':'jump'}
export function Run({flow,initialLevel=0,close}:{flow:Flow;initialLevel?:number;close?:()=>void}){
 const levels=useMemo(()=>campaign(compileFlow(flow)),[flow])
 const [index,go]=useState(initialLevel),[round,restart]=useState(0)
 const [paused,pause]=useState(false)
 const frozen=useRef(false)
 const [hud,update]=useState({message:'',score:0,lives:flow.lives,seconds:0,gems:0,won:false,lost:false})
 const canvas=useRef<HTMLCanvasElement>(null),pad=useRef<HTMLDivElement>(null)
 const project=levels[index]
 function toggle(){
  frozen.current=!frozen.current;pause(frozen.current)
  if(!frozen.current)canvas.current?.focus()
 }
 function reset(i:number){frozen.current=false;pause(false);go(i);restart(n=>n+1)}
 useEffect(()=>{
  const view=canvas.current!,audio=createAudio(),world=compileWorld(project),touch=new Set<Control>(),held=new Set<string>()
  const sounds=new Set<Cue>()
  let state=begin(project,sounds),last=performance.now(),frame=0,signature='',stride=0,queued=false
  const unlock=()=>{void audio.unlock().catch(()=>{})}
  function keydown(e:KeyboardEvent){
   if(e.metaKey||e.ctrlKey||e.altKey)return
   const key=e.key.toLowerCase()
   if(key==='escape'&&close){close();return}
   if(key==='p'&&!e.repeat&&!state.won&&!state.logic.lost){toggle();return}
   if(!Object.hasOwn(keys,key)||frozen.current||key===' '&&e.target instanceof HTMLButtonElement)return
   e.preventDefault();held.add(key)
   if(!e.repeat){unlock();if(key===' ')queued=true}
  }
  function keyup(e:KeyboardEvent){held.delete(e.key.toLowerCase())}
  const controls=bindTouchControls(pad.current!,(key,on)=>{
   if(on){unlock();touch.add(key);if(key==='jump')queued=true}
   else touch.delete(key)
  },()=>{queued=true;return true})
  function clear(){held.clear();controls.reset();touch.clear();queued=false}
  function blur(){clear();if(!frozen.current&&!state.won&&!state.logic.lost)toggle()}
  window.addEventListener('blur',blur)
  window.addEventListener('keydown',keydown)
  window.addEventListener('keyup',keyup)
  const paint=()=>draw(view,project,state,flow.chapters?.[index]?.world??flow.world,stride)
  const resize=new ResizeObserver(paint);resize.observe(view)
  function tick(now:number){
   const delta=Math.min(.1,(now-last)/1000);last=now
   if(frozen.current){clear();frame=requestAnimationFrame(tick);return}
   const active=new Set([...touch,...Array.from(held,k=>keys[k])])
   const input={x:+active.has('right')- +active.has('left'),z:+active.has('up')- +active.has('down'),jump:active.has('jump')}
   const old=state
   state=advance(world,state,input,delta,queued,sounds);queued=false
   if(state.respawns>old.respawns)sounds.add('respawn')
   if(state.collected.size>old.collected.size)sounds.add('collect')
   if(state.jumps>old.jumps)sounds.add('jump')
   if(state.won)sounds.add('win')
   if(state.logic.lost)sounds.add('lose')
   for(const cue of sounds)audio.play(project.audio!,cue)
   sounds.clear()
   stride+=Math.hypot(state.position[0]-old.position[0],state.position[2]-old.position[2])*3
   paint()
   const next={message:state.logic.message,score:state.logic.score,lives:flow.lives-state.respawns,seconds:Math.floor(state.elapsed),gems:state.collected.size,won:state.won,lost:!!state.logic.lost}
   const key=JSON.stringify(next)
   if(signature!==key){signature=key;update(next)}
   if(!state.won&&!state.logic.lost)frame=requestAnimationFrame(tick)
  }
  view.focus();tick(last)
  return ()=>{cancelAnimationFrame(frame);resize.disconnect();controls.dispose();audio.dispose()
   window.removeEventListener('blur',blur);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup)}
 },[project,round])
 const done=hud.won||hud.lost,more=hud.won&&index+1<levels.length
 return <div className="courseRun">
 <canvas tabIndex={0} aria-label="Playing your game" ref={canvas}/>
 <div className="runBar"><b>{flow.chapters?.[index]?.title.trim()||flow.name} · {index+1}/{levels.length}</b>
 <span>♥ {hud.lives}　◆ {hud.gems}/{project.entities.filter(e=>e.role==='collectible').length}　{hud.score} pts　{hud.seconds}s</span>
 {!done&&<button onClick={toggle}>{paused?'Resume':'Pause'}</button>}
 <button onClick={()=>reset(index)}>Restart</button>
 {close&&<button onClick={close}>Back to flow</button>}</div>
 <div className="runMessage" role="status">{done?'':hud.message}</div>
 {(paused||done)&&<div className="runFinish"><strong>{hud.won?more?'Level complete':'You won!':hud.lost?'Game over':'Paused'}</strong>
 <button onClick={()=>done?reset(more?index+1:hud.won?initialLevel:index):toggle()}>{more?'Next level':done?'Play again':'Keep playing'}</button></div>}
 <div ref={pad} className="runPad" hidden={paused||done}>
 <span>WASD or arrows · Space to jump</span>
 {(['left','up','down','right','jump'] as const).map((key,i)=><button key={key} aria-label={key} data-control={key}>{['←','↑','↓','→','Jump'][i]}</button>)}
 </div></div>
}
