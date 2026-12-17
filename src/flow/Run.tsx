import {useEffect,useMemo,useRef,useState} from 'react'
import {createAudio,type Cue} from '../runtime/audio'
import {begin,advance,compileWorld} from '../runtime/simulation'
import {bindTouchControls,pollGamepad,type Control} from '../runtime/controls'
import {campaign} from '../core/scenes'
import {compileFlow,previewLevel,type Flow} from './model'
import {total,type Result} from './progress'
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
type RunProps={flow:Flow;initialLevel?:number;close?:()=>void;previous?:Result[];save?:(results:Result[])=>void}
export function Run({flow,initialLevel=0,close,previous=[],save}:RunProps){
 const [results,record]=useState<Result[]>(previous)
 const [muted,mute]=useState(false)
 const quiet=useRef(false)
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
 function reset(i:number){
  const completed=results.slice(0,i-(close?initialLevel:0))
  record(completed)
  save?.(completed)
  frozen.current=false;pause(false);go(i);restart(n=>n+1)
 }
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
   const gamepad=pollGamepad(()=>navigator.getGamepads())
   const input={x:(+active.has('right')- +active.has('left'))||gamepad.x,
    z:(+active.has('up')- +active.has('down'))||gamepad.z,jump:active.has('jump')||gamepad.jump}
   const old=state
   state=advance(world,state,input,delta,queued,sounds);queued=false
   if(state.respawns>old.respawns)sounds.add('respawn')
   if(state.collected.size>old.collected.size)sounds.add('collect')
   if(state.jumps>old.jumps)sounds.add('jump')
   if(state.won)sounds.add('win')
   if(state.logic.lost)sounds.add('lose')
   if(!quiet.current)for(const cue of sounds)audio.play(project.audio!,cue)
   sounds.clear()
   stride+=Math.hypot(state.position[0]-old.position[0],state.position[2]-old.position[2])*3
   paint()
   const next={message:state.logic.message,score:state.logic.score,lives:flow.lives-state.respawns,seconds:Math.floor(state.elapsed),gems:state.collected.size,won:state.won,lost:!!state.logic.lost}
   const key=JSON.stringify(next)
   if(signature!==key){signature=key;update(next)}
   if(next.won){
    const completed=[...results,{score:next.score,seconds:next.seconds}]
    record(completed);save?.(completed)
   }
   if(!state.won&&!state.logic.lost)frame=requestAnimationFrame(tick)
  }
  view.focus();tick(last)
  return ()=>{cancelAnimationFrame(frame);resize.disconnect();controls.dispose();audio.dispose()
   window.removeEventListener('blur',blur);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup)}
 },[project,round])
 const summary=total(results)
 const done=hud.won||hud.lost,more=hud.won&&index+1<levels.length
 return <div className="courseRun">
 <canvas tabIndex={0} aria-label="Playing your game" ref={canvas}/>
 <div className="runBar"><b>{flow.chapters?.[index]?.title.trim()||flow.name} · {index+1}/{levels.length}</b>
 <span>♥ {hud.lives}　◆ {hud.gems}/{project.entities.filter(e=>e.role==='collectible').length}　{hud.score} pts　{hud.seconds}s</span>
 {!done&&<button onClick={toggle}>{paused?'Resume':'Pause'}</button>}
 <button aria-pressed={muted} onClick={()=>{quiet.current=!quiet.current;mute(quiet.current);canvas.current?.focus()}}>{muted?'Unmute':'Mute'}</button>
 <button onClick={()=>reset(index)}>Restart</button>
 {close&&<button onClick={close}>Back to flow</button>}</div>
 <div className="runMessage" role="status">{done?'':hud.message}</div>
 {(paused||done)&&<div className="runFinish"><strong>{hud.won?more?'Level complete':'You won!':hud.lost?'Game over':'Paused'}</strong>
 {hud.won&&levels.length>1&&<small>{results.length} cleared · {summary.score} pts · {summary.seconds}s</small>}
 {more&&<small>Up next · {levels[index+1].sceneName}</small>}
 <button onClick={()=>done?reset(more?index+1:hud.won?(close?initialLevel:0):index):toggle()}>{more?'Next level':done?'Play again':'Keep playing'}</button></div>}
 <div ref={pad} className="runPad" hidden={paused||done}>
 <span>WASD or arrows · Space to jump</span>
 {(['left','up','down','right','jump'] as const).map((key,i)=><button key={key} aria-label={key} data-control={key}>{['←','↑','↓','→','Jump'][i]}</button>)}
 </div></div>
}
