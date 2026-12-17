import {entity,type Entity,type Project,type Vec3} from './project'
import {defaultEnvironment} from './environment'
import {defaults} from '../runtime/physicsSettings'

export const pieces = {
 Hero:['★','#7651b5','Move the starting point'],
 Gem:['◆','#ce6815','Collect every gem to unlock the exit'],
 Exit:['◎','#117264','Move the finish portal'],
 Wall:['▤','#75483e','Block a path'],
 Checkpoint:['⚑','#237096','Return here after a mistake'],
 Patrol:['✹','#b63646','Moves sideways and costs a life'],
 Crate:['▧','#9e532b','Push it out of the way'],
 Erase:['×','#675964','Clear a square']
} as const
export type Piece=keyof typeof pieces
export type Board=Array<Piece|null>
export function paint(board:Board,i:number,piece:Piece):Board{
 return board.map((old,j)=>j===i?(piece==='Erase'?null:piece):
  (piece==='Hero'||piece==='Exit')&&old===piece?null:old)
}
export function starter(){
 const board:Board=Array(49).fill(null)
 for(const [i,p] of [[45,'Hero'],[3,'Exit'],[38,'Gem'],[10,'Gem'],[24,'Checkpoint'],[22,'Patrol'],[26,'Crate'],[16,'Wall'],[18,'Wall']] as const)board[i]=p
 return board
}
export const themes={Apricot:['#ffd5ac','#b76549'],Lagoon:['#a5e2eb','#398577'],Berry:['#f4bed6','#835777']}
export function buildBoard(board:Board,name:string,theme:keyof typeof themes):Project{
 if(!board.includes('Hero')||!board.includes('Exit'))throw Error('Place a hero and an exit.')
 const [sky,floor]=themes[theme]
 const entities:Entity[]=[{...entity('ground'),name:'Island',scale:[1.2,1,1.2],color:floor}]
 board.forEach((piece,i)=>{
  if(!piece||piece==='Erase')return
  const x=(i%7-3)*2,z=(3-Math.floor(i/7))*2
  function put(kind:Entity['kind'],role:Entity['role'],y:number,scale:Vec3,extra:Partial<Entity>={}){
   entities.push({...entity(kind),name:piece+' '+(i+1),role,position:[x,y,z],scale,color:pieces[piece!][1],...extra})
  }
  switch(piece){
   case 'Hero':put('character','player',.8,[1,1,1]);break
   case 'Exit':put('torus','goal',.86,[1,1,1],{rotation:[Math.PI/2,0,0],material:{metallic:.3,roughness:.4,emissive:'#21c5a4'}});break
   case 'Gem':put('sphere','collectible',.72,[.44,.44,.44],{material:{metallic:.4,roughness:.3,emissive:'#ffba24'}});break
   case 'Wall':put('box','solid',1,[1.32,1.34,1.32]);break
   case 'Checkpoint':put('cylinder','checkpoint',.1,[1,.13,1]);break
   case 'Patrol':put('sphere','hazard',.5,[.6,.6,.6],{patrol:{offset:[x>0?-.8:.8,0,0],period:3}});break
   case 'Crate':put('box','dynamic',.75,[.9,.9,.9],{body:{mass:1,restitution:.05,friction:2,velocity:[0,0,0]}})
  }
 })
 const count=board.filter(p=>p==='Gem').length
 return {version:1,name:name.trim()||'Sunset Island',entities,environment:{...defaultEnvironment,sky},
  physics:{...defaults,jumpBuffer:.12,coyoteTime:.12},
  logic:{autoWin:false,preserveCheckpointProgress:true,maxLives:5,rules:[
   {id:'intro',event:'start',minScore:0,action:{kind:'message',text:count?'Collect all '+count+' gems and enter the green portal.':'Enter the green portal.'}},
   {id:'gems',event:'collect',minScore:0,action:{kind:'counter',key:'gems',mode:'add',amount:1}},
   {id:'ready',event:'collect',minScore:0,condition:{key:'gems',comparison:'gte',value:count},action:{kind:'message',text:'Portal open! Head to the green ring.'}},
   {id:'exit',event:'goal',minScore:0,condition:{key:'gems',comparison:'gte',value:count},action:{kind:'win'}}
  ]}}
}
