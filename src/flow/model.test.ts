import {it,expect} from 'vitest'
import {example,readFlow,compileFlow,insert,block,activities,effects,type Kind} from './model'
import {campaign} from '../core/scenes'
import {parseProject} from '../core/project'
import {advance,begin,compileWorld} from '../runtime/simulation'
import {trigger} from '../runtime/rules'

it('runs a saved starter through automatic scoring, checkpoint and portal',()=>{
 const f=readFlow(JSON.stringify(example()))
 const p=parseProject(JSON.stringify(compileFlow(f)))
 const world=compileWorld(p)
 let s=begin(p)
 for(let i=0;i<200&&!s.won;i++)s=advance(world,s,{x:0,z:1},.05)
 expect(s.won).toBe(true)
 expect(s.logic.score).toBe(30)
 expect(s.checkpointProgress?.collected.size).toBe(3)
 expect(s.openGates.size).toBe(1)
})
it('moves existing steps in either direction and rebuilds the gem requirement',()=>{
 const f=example(),gate=f.blocks[2]
 f.blocks=insert(f.blocks,gate,0)
 expect(f.blocks[0]).toBe(gate)
 expect(compileFlow(f).entities.some(e=>e.gate)).toBe(false)
 f.blocks=insert(f.blocks,gate,3)
 f.blocks=insert(f.blocks,block('gems'),1)
 expect(compileFlow(f).entities.find(e=>e.gate)?.gate?.value).toBe(6)
})
it('round trips all block types with fresh level counters',()=>{
 const f=example(true)
 for(const k of Object.keys(activities) as Kind[])(effects.includes(k)?f.rules:f.blocks).push(block(k))
 f.blocks.push(block('gate'))
 const levels=campaign(parseProject(JSON.stringify(compileFlow(readFlow(JSON.stringify(f))))))
 expect(levels).toHaveLength(2)
 expect(levels[0].entities.some(e=>e.gate)).toBe(true)
 expect(levels[1].entities.some(e=>e.gate)).toBe(false)
})
it('runs conditional actions in order and respects timers',()=>{
 const f=example()
 f.rules.push({...block('win'),event:'collect',minimum:10},block('lose'))
 const p=compileFlow(f),logic=p.logic!,s=begin(p).logic
 expect(trigger(logic,s,'collect').won).toBe(true)
 expect(trigger(logic,s,'second',undefined,29).lost).toBeFalsy()
 expect(trigger(logic,s,'second',undefined,30).lost).toBe(true)
 f.rules.reverse()
 expect(trigger(compileFlow(f).logic!,s,'collect').won).toBe(false)
})
it('rejects invalid kinds, settings, duplicates, and oversized flows',()=>{
 const f=example()
 for(const b of [{kind:'constructor'},{n:1000},{event:'__proto__'},{kind:'win'},{lane:-9},{text:42}]){
  expect(()=>readFlow(JSON.stringify({...f,blocks:[{...f.blocks[0],...b}]}))).toThrow()
 }
 expect(()=>readFlow(JSON.stringify({...f,blocks:[...f.blocks,...f.blocks]}))).toThrow()
 expect(()=>insert(Array(24).fill(f.blocks[0]),block('save'),0)).toThrow()
})
