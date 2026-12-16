import {block,insert,type Flow,type Block} from './model'

// Expand shortcuts into ordinary blocks so each step stays editable.
export const builds={
 treasure:{label:'Gem hunt',hint:'Gems, save & gate',icon:'gems'},
 leap:{label:'Jump challenge',hint:'Tip, checkpoint & gap',icon:'jump'},
 slalom:{label:'Zigzag trail',hint:'Gems in 3 lanes',icon:'route'}
} as const
export type Build=keyof typeof builds
export function addBuild(flow:Flow,kind:Build,at:number){
 const added:Block[]=kind==='treasure'?[block('gems'),block('save'),block('gate')]:
  kind==='leap'?[{...block('note'),text:'Jump just before the gap. Press Space or tap Jump.'},block('save'),block('gap')]:
  [-1,1,0].map(lane=>({...block('gems'),lane,n:2}))
 if(flow.blocks.length+added.length>24)throw Error('This set needs 3 free spaces. Remove a block or add a single step.')
 const blocks=flow.blocks.slice()
 blocks.splice(at,0,...added)
 return {blocks,first:added[0]}
}
export type Tip={why:string;label:string;fix:()=>Flow}
export function suggestions(flow:Flow){
 const tips=new Map<string,Tip>()
 const {blocks,rules}=flow
 function missing(b:Block,at:number,kind:'gems'|'save',why:string){
  tips.set(b.id,{why,label:kind==='gems'?'Add gems':'Add checkpoint',fix:()=>({...flow,blocks:insert(blocks,block(kind),at)})})
 }
 let gems=0,max=0
 blocks.forEach((b,i)=>{
  if(b.kind==='level')gems=0
  if(b.kind==='gems'){gems+=b.n;max=Math.max(max,gems)}
  if(b.kind==='gate'&&!gems)missing(b,i,'gems','This gate starts open. Put gems before it to lock it.')
 })
 for(const b of rules){
  function revise(why:string,label:string,patch:Partial<Block>){
   tips.set(b.id,{why,label,fix:()=>({...flow,rules:rules.map(r=>r.id===b.id?{...r,...patch}:r)})})
  }
  if(b.event==='collect'&&!max)missing(b,0,'gems','This event needs gems. Add some to level 1.')
  else if(b.event==='checkpoint'&&!blocks.some(step=>step.kind==='save'))missing(b,0,'save','This event needs a checkpoint. Add one to level 1.')
  else if(b.choice&&b.event==='start')revise('Players start with zero gems. Only Otherwise can run.','Check on pickup',{event:'collect'})
  else if(b.choice&&!max)missing(b,0,'gems','Your Yes branch needs gems. Add some to level 1.')
  else if(b.choice&&b.choice.gems>max)revise('No level has more than '+max+(max===1?' gem.':' gems.')+' Only Otherwise can run.','Use '+max,{choice:{...b.choice,gems:max}})
  else if(b.minimum&&!rules.some(r=>r.kind==='points'||r.choice?.otherwise.kind==='points'))revise('This rule needs points, but no rule gives them.','Remove minimum',{minimum:0})
 }
 return tips
}
