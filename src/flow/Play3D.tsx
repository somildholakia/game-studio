import {useEffect,useMemo,useRef,useState} from 'react'
import {campaign} from '../core/scenes'
import {bindTouchControls,isPauseShortcut} from '../runtime/controls'
import type {mountViewport,PlayStatus} from '../engine/viewport'
import {compileFlow,type Flow} from './model'

type Props={flow:Flow;initialLevel:number;close:()=>void;fallback:(level:number)=>void}
type Viewport=ReturnType<typeof mountViewport>

export function Play3D({flow,initialLevel,close,fallback}:Props){
 const levels=useMemo(()=>campaign(compileFlow(flow)),[flow])
 const [index,go]=useState(initialLevel)
 const [hud,update]=useState<PlayStatus>()
 const [paused,pause]=useState(false)
 const [failed,fail]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),pad=useRef<HTMLDivElement>(null)
 const viewport=useRef<Viewport|null>(null)
 const done=hud?.won||hud?.lost,more=hud?.won&&index+1<levels.length
 function start(level:number){
  const view=viewport.current
  if(!view)return
  go(level);pause(false);update(undefined)
  try{view.start(levels[level],update)}
  catch{fail(true)}
 }
 function toggle(){
  if(viewport.current?.setPaused(!paused))pause(!paused)
 }
 useEffect(()=>{
  if(failed)return
  let cancelled=false,controls:ReturnType<typeof bindTouchControls>|undefined
  const error=()=>{if(!cancelled)fail(true)}
  void import('../engine/viewport').then(({mountViewport})=>{
   if(cancelled)return
   const view=mountViewport(canvas.current!,()=>{},error,undefined,undefined,undefined,lost=>{if(lost)error()})
   viewport.current=view
   controls=bindTouchControls(pad.current!,view.setControl,view.requestVirtualJump)
   start(initialLevel)
  }).catch(error)
  const blur=()=>{if(viewport.current?.setPaused(true,{focus:false}))pause(true)}
  window.addEventListener('blur',blur)
  return ()=>{
   cancelled=true
   window.removeEventListener('blur',blur)
   controls?.dispose()
   viewport.current?.dispose()
   viewport.current=null
  }
 },[failed,levels,initialLevel])
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(e.key==='Escape')close()
   if(isPauseShortcut(e)&&hud&&!done&&!failed)toggle()
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 })
 return <div className="courseRun">
 <canvas aria-label="3D game" ref={canvas} tabIndex={0}/>
 <div className="runBar">
 <b>{flow.chapters?.[index]?.title.trim()||flow.name} · {index+1}/{levels.length}</b>
 {hud&&!failed&&<>
 <span>♥ {hud.livesRemaining}　◆ {hud.collected}/{hud.total}　{hud.score} pts{hud.elapsedSeconds!==undefined?'　'+hud.elapsedSeconds+'s':''}</span>
 {!done&&<button onClick={toggle}>{paused?'Resume':'Pause'}</button>}
 <button onClick={()=>start(index)}>Restart</button></>}
 <button onClick={close}>Back to flow</button></div>
 <div className="runMessage" role="status">{failed?'3D graphics unavailable on this device.':done?'':hud?hud.message:'Loading 3D…'}</div>
 {failed?<div className="runFinish"><button onClick={()=>fallback(index)}>Play in standard view</button></div>:
 (paused||done)&&<div className="runFinish"><strong>{hud?.won?more?'Level complete':'You won!':hud?.lost?'Game over':'Paused'}</strong>
 <button onClick={()=>done?start(more?index+1:hud?.won?initialLevel:index):toggle()}>{more?'Next level':done?'Play again':'Keep playing'}</button></div>}
 <div ref={pad} className="runPad" hidden={!hud||failed||paused||done}>
 <span>WASD or arrows · Space to jump</span>
 {(['left','up','down','right','jump'] as const).map((key,i)=><button key={key} aria-label={key} data-control={key}>{['←','↑','↓','→','Jump'][i]}</button>)}
 </div></div>
}
