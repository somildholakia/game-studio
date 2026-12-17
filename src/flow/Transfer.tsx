import {useState} from 'react'
import {compileFlow,readFlow,type Flow} from './model'
import type {Project} from '../core/project'

const transferKey='studio:transfer'
export function stageCopy(flow:Flow){
 sessionStorage.setItem(transferKey,JSON.stringify(flow))
 location.assign('?advanced&copy')
}
export function Transfer({apply}:{apply:(p:Project)=>void}){
 const [source,choose]=useState(()=>{
  if(!new URLSearchParams(location.search).has('copy'))return null
  try{return readFlow(sessionStorage.getItem(transferKey)??'')}catch{return null}
 })
 if(!source)return null
 function clear(){
  choose(null)
  history.replaceState(null,'','?advanced')
  sessionStorage.removeItem(transferKey)
 }
 return <div className="transferBar">
 <strong>Open a 3D copy of {source.name||'My game'}?</strong> This replaces the current scene and levels. Undo restores them. The flow stays separate.
 <button className="createGame" onClick={()=>{apply(compileFlow(source));clear()}}>Open copy</button>
 <button onClick={clear}>Keep current project</button>
 </div>
}
