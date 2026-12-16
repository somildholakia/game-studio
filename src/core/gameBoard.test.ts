import {it,expect} from 'vitest'
import {starter,paint,buildBoard,type Board} from './gameBoard'
import {parseProject} from './project'
import {advance,begin,compileWorld} from '../runtime/simulation'
it('moves unique pieces and prevents incomplete games',()=>{
 const b=paint(starter(),0,'Hero')
 expect(b[45]).toBeNull()
 expect(()=>buildBoard(paint(b,3,'Erase'),'','Berry')).toThrow()
})
it('finishes the saved starter along its center path',()=>{
 const p=parseProject(JSON.stringify(buildBoard(starter(),'Test','Apricot')))
 const world=compileWorld(p)
 let s=begin(p)
 for(let i=0;i<150&&!s.won;i++)s=advance(world,s,{x:0,z:1},.05)
 expect(s.collected.size).toBe(2)
 expect(s.checkpointId).toBeTruthy()
 expect(s.won).toBe(true)
})
it('locks the exit until every gem is picked up and supports races without gems',()=>{
 for(const gem of [true,false]){
  const b:Board=Array(49).fill(null)
  b[45]='Hero';b[3]='Exit';if(gem)b[0]='Gem'
  const p=parseProject(JSON.stringify(buildBoard(b,'','Lagoon')))
  const world=compileWorld(p)
  let s=begin(p)
  for(let i=0;i<150&&!s.insideGoal;i++)s=advance(world,s,{x:0,z:1},.05)
  expect(s.insideGoal).toBe(true)
  expect(s.won).toBe(!gem)
 }
})
