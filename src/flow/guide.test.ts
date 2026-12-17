import {expect,it} from 'vitest'
import {addBuild,suggestions} from './guide'
import {example,block,readFlow,challenge,compileFlow} from './model'
import {campaign} from '../core/scenes'
import {begin,advance,compileWorld} from '../runtime/simulation'
import {commit,undo,start} from '../core/history'

it('expands three editable steps at the chosen slot and undoes them together',()=>{
 const flow=example()
 const {blocks}=addBuild(flow,'slalom',1)
 expect(blocks.slice(1,4).map(b=>b.lane)).toEqual([-1,1,0])
 expect(blocks[4]).toBe(flow.blocks[1])
 expect(undo(commit(start(flow),{...flow,blocks})).present).toEqual(flow)
 flow.blocks=Array.from({length:22},()=>block('save'))
 expect(()=>addBuild(flow,'leap',0)).toThrow('3 free spaces')
 expect(flow.blocks).toHaveLength(22)
})
it('applies gate fixes only to the current level and preserves other blocks',()=>{
 const flow=challenge()
 expect(suggestions(flow).size).toBe(0)
 flow.blocks.splice(4,1)
 const gate=flow.blocks.at(-1)!
 const next=suggestions(flow).get(gate.id)!.fix()
 expect(next.blocks.at(-2)?.kind).toBe('gems')
 expect(next.blocks.at(-1)).toBe(gate)
 expect(campaign(compileFlow(next))[1].entities.some(e=>e.gate?.value===3)).toBe(true)
 expect(suggestions(next).size).toBe(0)
})
it('explains missing events and repairs impossible thresholds using per-level counts',()=>{
 const flow=challenge(),bonus=flow.rules[1]
 bonus.choice!.gems=5
 const fixed=suggestions(flow).get(bonus.id)!.fix()
 expect(fixed.rules[1].choice!.gems).toBe(3)
 expect(bonus.choice!.gems).toBe(5)
 const blank=example(true)
 const action=block('points')
 blank.rules=[action]
 expect(suggestions(blank).get(action.id)!.fix().blocks[0].kind).toBe('gems')
 action.event='checkpoint'
 expect(suggestions(blank).get(action.id)!.fix().blocks[0].kind).toBe('save')
})
it('finishes both the gem hunt and jump challenge from a blank flow',()=>{
 for(const kind of ['treasure','leap'] as const){
  const f=example(true)
  f.blocks=addBuild(f,kind,0).blocks
  const p=compileFlow(readFlow(JSON.stringify(f))),w=compileWorld(p)
  let s=begin(p)
  for(let i=0;i<200&&!s.won;i++)s=advance(w,s,{x:0,z:1,jump:s.position[2]>9.9&&s.position[2]<10.3},.05)
  expect(s.won).toBe(true)
  expect(s.respawns).toBe(0)
 }
})
it('keeps the faceted gem geometry and collision bounds on 3D project import',async()=>{
 const {parseProject}=await import('../core/project')
 const {bounds}=await import('../runtime/collision')
 const p=parseProject(JSON.stringify(compileFlow(example())))
 const gem=p.entities.find(e=>e.role==='collectible')!
 expect(gem.kind).toBe('mesh')
 expect(gem.mesh?.triangles).toHaveLength(8)
 expect(bounds(gem)).toEqual({center:[0,.78,3],half:[.33,.39,.33]})
})
