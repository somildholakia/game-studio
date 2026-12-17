import {it,expect} from 'vitest'
import {parseProject} from '../core/project'
import {campaign} from '../core/scenes'
import {begin,advance,compileWorld} from '../runtime/simulation'
import {block,compileFlow,copyLevel,example,joinLevels,previewLevel,readFlow,splitLevels,type Level} from './model'
import {expedition,suggestions} from './guide'

it('keeps legacy markers, chapter titles and independent copies in order',()=>{
 const f=example()
 f.blocks.push(block('level'),block('wander'),block('gate'))
 const old=readFlow(JSON.stringify(f))
 const [first,last]=splitLevels(old)
 const copy=copyLevel({...last,title:'Islands',world:'Coast'})
 const next=readFlow(JSON.stringify(joinLevels(old,[copy,first,last])))
 expect(splitLevels(next).map(l=>l.steps.length)).toEqual([2,3,2])
 expect(suggestions(next).size).toBe(0)
 const preview=previewLevel(next,0,new Map())
 expect(preview.sceneName).toBe('Islands copy')
 expect(preview.levels).toHaveLength(0)
 expect(preview.entities.find(e=>e.gate)?.gate?.value).toBe(1)
 const stages=campaign(parseProject(JSON.stringify(compileFlow(next))))
 expect(stages[0].environment?.sky).toBe(preview.environment?.sky)
 expect(stages[2].environment?.sky).toBe(stages[1].environment?.sky)
 expect(stages[0].environment?.sky===stages[1].environment?.sky).toBe(false)
})

it('accepts 768 steps, round trips the densest gem course and rejects overflow',()=>{
 const levels=Array.from({length:32},():Level=>({title:'Peak',world:'Maple',
  steps:Array.from({length:24},()=>({...block('gems'),n:6}))}))
 const full=joinLevels(example(),levels)
 const raw=JSON.stringify(compileFlow(readFlow(JSON.stringify(full,null,2))))
 const parsed=campaign(parseProject(raw))
 expect(parsed).toHaveLength(32)
 expect(parsed[31].entities.filter(e=>e.role==='collectible')).toHaveLength(144)
 expect(()=>joinLevels(full,[...levels,levels[0]])).toThrow()
 expect(()=>readFlow(JSON.stringify({...full,blocks:[block('note'),...full.blocks]}))).toThrow()
 expect(()=>readFlow(JSON.stringify({...full,chapters:[]}))).toThrow()
 expect(()=>readFlow(JSON.stringify({...example(),chapters:[{title:'',world:'constructor'}]}))).toThrow()
})

it('does not pay a bonus twice when the player backtracks or returns to a checkpoint',()=>{
 const project=compileFlow({...example(),blocks:[block('bonus'),block('save'),block('lava')]})
 const world=compileWorld(project)
 let state=begin(project)
 const travel=(z:number,n:number)=>{
  for(let k=0;k<n;k++)state=advance(world,state,{x:0,z},.05)
 }
 travel(1,44)
 expect(state.respawns).toBe(1)
 expect(state.logic.score).toBe(25)
 travel(-1,24)
 travel(1,24)
 expect(state.logic.score).toBe(25)
})

it('plays all six levels, including the side switch, moving bridge and timed jumps',()=>{
 const flow=readFlow(JSON.stringify(expedition(example())))
 const stages=campaign(parseProject(JSON.stringify(compileFlow(flow))))
 const scores:number[]=[]
 for(const [i,project] of stages.entries()){
  let state=begin(project)
  const world=compileWorld(project)
  for(let frame=0;frame<400&&!state.won;frame++){
   const [x,,z]=state.position
   let forward=1,side=0,jump=false
   if(i===1){
    if(z>=21&&z<25&&x<1.9)side=1
    if(z>28&&x>.1)side=-1
   }
   if(i===3)jump=[11,21,29].some(n=>z>=n-1.75&&z<n-1)
   if(i===4){
    if(z>10.1&&z<11&&!state.platformId&&state.elapsed<5.6)forward=0
    if(state.platformId&&state.elapsed<8.6)forward=0
   }
   if(i===5){
    if(!state.collected.size&&z>=6.8)forward=0
    jump=z>=18&&z<18.5
   }
   state=advance(world,state,{x:side,z:forward,jump},.05)
  }
  expect(state.won).toBe(true)
  expect(state.respawns).toBe(0)
  scores.push(state.logic.score)
 }
 expect(scores).toEqual([55,55,55,30,55,35])
})

it('keeps portable runs isolated and ignores corrupt or finished saves',async()=>{
 const {progressKey,total,readProgress}=await import('./progress')
 const f=example()
 const scores=[{score:30,seconds:5},{score:25,seconds:7}]
 expect(total(readProgress(JSON.stringify(scores),3))).toEqual({score:55,seconds:12})
 expect(readProgress(JSON.stringify(scores),2)).toEqual([])
 expect(readProgress('[{"score":1,"seconds":-5}]',3)).toEqual([])
 expect(readProgress('{',3)).toEqual([])
 expect(progressKey(f)===progressKey({...f,speed:8})).toBe(false)
})
