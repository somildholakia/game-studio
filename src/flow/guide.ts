import {block,gemCount,insert,joinLevels,type Level,type Flow,type Block} from './model'

// Expand shortcuts into ordinary blocks so each step stays editable.
export const builds={
 treasure:{label:'Gem hunt',hint:'Gems, save & gate',icon:'gems'},
 leap:{label:'Jump challenge',hint:'Tip, checkpoint & gap',icon:'jump'},
 vault:{label:'Treasure vault',hint:'Switch, ring & arch',icon:'switch'},
 crossing:{label:'River crossing',hint:'Save, ferry & gems',icon:'ferry'},
 volcano:{label:'Lava run',hint:'Warning, save & lava',icon:'lava'},
 slalom:{label:'Zigzag trail',hint:'Gems in 3 lanes',icon:'route'}
} as const
export type Build=keyof typeof builds
export function addBuild(flow:Flow,kind:Build,at:number){
 const added:Block[]=kind==='treasure'?[block('gems'),block('save'),block('gate')]:
  kind==='leap'?[{...block('note'),text:'Jump just before the gap. Press Space or tap Jump.'},block('save'),block('gap')]:
  kind==='vault'?[block('switch'),block('bonus'),block('tunnel')]:
  kind==='crossing'?[block('save'),block('ferry'),block('gems')]:
  kind==='volcano'?[{...block('note'),text:'Jump over the glowing strip!'},block('save'),block('lava')]:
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
  gems+=gemCount(b);max=Math.max(max,gems)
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
  else if(b.minimum&&!blocks.some(step=>step.kind==='bonus')&&!rules.some(r=>r.kind==='points'||r.choice?.otherwise.kind==='points'))revise('This rule needs points, but no rule gives them.','Remove minimum',{minimum:0})
 }
 return tips
}

export function expedition(flow:Flow):Flow{
 const stage=(title:string,world:Level['world'],hint:string,...steps:Block['kind'][]):Level=>({
  title,world,steps:[{...block('note'),text:hint},...steps.map(block)]
 })
 const levels=[
  stage('First light','Orchard','Follow the gold gems to the portal.','tunnel','gems','save','bonus','gate'),
  stage('Sunflower mill','Maple','Step on the gold pad to open the blue door.','gems','switch','bonus','save','switch','tunnel'),
  stage('Petal pass','Bloom','Go around the blue walls. Return to the center for gems.','wall','gems','save','wall','bonus','gate'),
  stage('Ember ridge','Dusk','Jump the red strips and the wooden hurdle.','save','lava','gems','jump','save','lava','gate'),
  stage('Drift bay','Coast','Wait for the raft. Step on, stop, then walk off at the far bank.','save','ferry','gems','switch','bonus','gate'),
  stage('North star','Glacier','Catch the moving gem, jump the gap and dodge the guard.','wander','gate','save','gap','bonus','save','patrol','tunnel')
 ]
 levels[1].steps[5].lane=1
 levels[2].steps[1].lane=-1
 levels[2].steps[4].lane=1
 return joinLevels({...flow,name:'The Sunstone Trail',speed:5,lives:5,rules:[block('points'),block('chime')]},levels)
}
