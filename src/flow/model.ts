import {defaultRig} from '../core/characterRig'
import {entity,type Project,type Entity,type Vec3} from '../core/project'
import type {SceneData} from '../core/scenes'
import {defaultEnvironment} from '../core/environment'
import {defaultPresentation} from '../core/presentation'
import {defaults} from '../runtime/physicsSettings'
import {defaultAudio} from '../runtime/audio'
import {trigger,type Rule} from '../runtime/rules'

import {MAX_SCENES} from '../core/scenes'

export const maxSteps=24
export const maxFileBytes=1_500_000
export const activities={
 wander:['Moving gem','Seconds per trip',2,8,5],
 bonus:['Bonus ring','Bonus points',5,100,25],
 switch:['Switch door'],
 lava:['Lava strip','Width',1,3,1],
 wall:['Lane wall'],
 ferry:['Moving bridge','Seconds per trip',3,10,6],
 tunnel:['Archway'],
 gems:['Collect gems','How many gems?',1,6,3],
 jump:['Jump a hurdle','Height',1,3,2],
 patrol:['Dodge a guard','Seconds per trip',2,8,4],
 save:['Save checkpoint'],
 gate:['Unlock a gate'],
 crate:['Push a crate'],
 note:['Show a sign'],
 gap:['Jump a gap','Gap width',1,3,2],
 level:['Next level'],
 points:['Give points','Points',1,100,10],
 say:['Show a message'],
 chime:['Play a chime'],
 win:['Win level'],
 lose:['End in defeat']
} as const
export type Kind=keyof typeof activities
export const events={start:'Game starts',collect:'Gem collected',jump:'Player jumps',checkpoint:'Checkpoint reached',goal:'Portal entered',respawn:'Player returns',second:'Timer ends'} as const
export const worlds={
 Coast:['#67cfde','#fff2c1','#68bda0','#ffd092','#127d7d','#fa7762'],
 Maple:['#ff976c','#ffefae','#dea14e','#f6d099','#ac4438','#ffcc43'],
 Bloom:['#f6a4ba','#ffe7c6','#9ac584','#fab592','#875186','#f56486'],
 Orchard:['#ffc68b','#fef2cd','#8eb774','#f5c079','#328477','#fa8453'],
 Glacier:['#8ec9f1','#fff5ea','#7fc8cf','#d9edf4','#4570ae','#7568ad'],
 Dusk:['#946bba','#ffcdab','#8775ab','#e79a79','#493d80','#ff7595']
}
export type Outcome=Pick<Block,'kind'|'n'|'text'>
export type Choice={gems:number;otherwise:{kind:Kind;n:number;text:string}}
export type Block={choice?:Choice;id:string;kind:Kind;n:number;text:string;event:keyof typeof events;after:number;minimum:number;lane:number}
export type Chapter={title:string;world:keyof typeof worlds}
export type Level=Chapter & {steps:Block[]}
export type Flow={version:1;chapters?:Chapter[];name:string;world:keyof typeof worlds;lives:number;speed:number;blocks:Block[];rules:Block[]}
export const effects:Kind[]=['points','say','chime','win','lose']
export function block(kind:Kind):Block{
 return {kind,id:crypto.randomUUID(),n:activities[kind][4]??1,text:kind==='note'?'Keep going!':'Nice work!',event:kind==='lose'?'second':kind==='win'?'goal':'collect',after:30,minimum:0,lane:0}
}
export function example(blank=false):Flow{
 return {version:1,name:blank?'My game':'Peach Valley',world:'Orchard',speed:5,lives:3,
  blocks:blank?[]:[block('gems'),block('save'),block('gate')],rules:blank?[]:[block('points')]}
}
export function challenge():Flow{
 const f=example()
 const bonus=block('say')
 bonus.choice={gems:3,otherwise:{kind:'points',n:5,text:''}}
 bonus.text='Gate open! Reach the portal.'
 return {...f,name:'Dusk Dash',world:'Dusk',blocks:[...f.blocks,block('level'),block('gems'),block('save'),block('jump'),block('gate')],rules:[...f.rules,bonus,{...block('lose'),after:45}]}
}
export function readFlow(raw:string):Flow{
 if(raw.length>maxFileBytes)throw Error('Flow file too large')
 const f=JSON.parse(raw)
 const integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max
 if(!f||f.version!==1||typeof f.name!=='string'||f.name.length>48||typeof f.world!=='string'||!Object.hasOwn(worlds,f.world)||!integer(f.lives,1,9)||!integer(f.speed,4,8))throw Error('Choose a Game Studio flow file')
 const ids=new Set<string>()
 function list(items:Block[],actions:boolean){
  if(!Array.isArray(items)||items.length>(actions?maxSteps:MAX_SCENES*(maxSteps+1)-1))throw Error('Invalid flow length')
  return items.map(b=>{
   if(!b||typeof b.kind!=='string'||!Object.hasOwn(activities,b.kind)||effects.includes(b.kind)!==actions)throw Error('Unknown block')
   const {id,kind,n,text,event,after,minimum,lane}=b
   const spec=activities[kind as Kind]
   if(typeof id!=='string'||!/^[\w-]{1,60}$/.test(id)||ids.has(id)||!integer(n,spec[2]??1,spec[3]??1)||typeof text!=='string'||text.length>100||typeof event!=='string'||!Object.hasOwn(events,event)||!integer(after,1,300)||!integer(minimum,0,1000)||!integer(lane,-1,1))throw Error('Invalid block settings')
   ids.add(id)
   const out:Block={id,kind,n,text,event,after,minimum,lane}
   if(b.choice!==undefined){
    const c=b.choice,a=c?.otherwise
    if(!actions||!integer(c?.gems,1,144)||!a||!effects.includes(a.kind)||!integer(a.n,1,a.kind==='points'?100:1)||typeof a.text!=='string'||a.text.length>100)throw Error('Invalid branch')
    out.choice={gems:c.gems,otherwise:{kind:a.kind,n:a.n,text:a.text}}
   }
   return out
  })
 }
 const flow:Flow={version:1,name:f.name,world:f.world,lives:f.lives,speed:f.speed,blocks:list(f.blocks,false),rules:list(f.rules,true)}
 const levels=splitLevels(flow)
 validateLevels(levels)
 if(f.chapters!==undefined){
  if(!Array.isArray(f.chapters)||f.chapters.length!==levels.length)throw Error('Invalid chapter count')
  flow.chapters=f.chapters.map((c:Chapter)=>{
   if(!c||typeof c.title!=='string'||c.title.length>40||typeof c.world!=='string'||!Object.hasOwn(worlds,c.world))throw Error('Invalid chapter')
   return {title:c.title,world:c.world}
  })
 }
 return flow
}
export function gemCount(b:Block){
 return b.kind==='gems'?b.n:b.kind==='wander'?1:0
}
export function splitLevels(f:Flow):Level[]{
 const levels:Level[]=[]
 function append(){
  const chapter=f.chapters?.[levels.length]??{title:'',world:f.world}
  levels.push({...chapter,steps:[]})
 }
 append()
 for(const b of f.blocks){
  if(b.kind==='level')append()
  else levels[levels.length-1].steps.push(b)
 }
 return levels
}
function validateLevels(levels:Level[]){
 if(!levels.length||levels.length>MAX_SCENES)throw Error('Use 1 to '+MAX_SCENES+' levels.')
 if(levels.some(l=>l.steps.length>maxSteps||l.steps.some(b=>b.kind==='level')))throw Error('Use up to 24 steps in each level.')
}
// Level markers keep earlier saved projects compatible with the new editor.
export function joinLevels(f:Flow,levels:Level[]):Flow{
 validateLevels(levels)
 const markers=f.blocks.filter(b=>b.kind==='level')
 const blocks=levels.flatMap((l,i)=>i?[markers[i-1]??block('level'),...l.steps]:l.steps)
 return {...f,world:levels[0].world,chapters:levels.map(({title,world})=>({title,world})),blocks}
}
export function copyLevel(level:Level):Level{
 return {...level,title:(level.title?level.title.slice(0,33)+' copy':''),
  steps:level.steps.map(b=>({...b,id:crypto.randomUUID()}))}
}
export function insert(list:Block[],item:Block,index:number){
 const old=list.findIndex(b=>b.id===item.id)

 const next=list.filter(b=>b.id!==item.id)
 next.splice(old>=0&&old<index?index-1:index,0,item)
 if(next.some(b=>b.kind==='level'))validateLevels(splitLevels({...example(true),blocks:next}))
 else if(next.length>maxSteps)throw Error('This level or rule list is full. Use up to 24 blocks.')
 return next
}
function action(b:Block):Rule{
 const rule:Rule={id:'act-'+b.id,event:b.event,minScore:b.minimum,action:{kind:'message',text:b.text}}
 if(b.event==='second')rule.timing={start:b.after,repeat:0}
 if(b.kind==='points')rule.action={kind:'score',amount:b.n}
 if(b.kind==='chime')rule.action={kind:'sound',cue:'checkpoint'}
 if(b.kind==='win'||b.kind==='lose')rule.action={kind:b.kind}
 return rule
}
export function branchRules(b:Block):Rule[]{
 const yes=action(b)
 if(!b.choice)return [yes]
 const {gems,otherwise}=b.choice
 // Outcomes never mutate the gem counter, so the complementary tests stay exclusive.
 const no=action({...b,...otherwise,id:'else.'+b.id})
 yes.condition={key:'gems',comparison:'gte',value:gems}
 no.condition={key:'gems',comparison:'lte',value:gems-1}
 return [yes,no]
}
export function testAction(b:Block,gems:number,score:number){
 const sounds=new Set<import('../runtime/audio').Cue>()
 const result=trigger({autoWin:false,rules:branchRules(b)},{won:false,score,message:'',counters:{gems}},b.event,undefined,b.after,sounds)
 if(score<b.minimum)return 'Skipped · score below '+b.minimum
 const prefix=b.choice?(gems>=b.choice.gems?'Yes · ':'Otherwise · '):''
 const outcome=result.lost?'Game over':result.won?'Level won':sounds.size?'Chime':result.score!==score?'Score becomes '+result.score:result.message||'Message cleared'
 return prefix+outcome
}
function makeLevel(f:Flow,blocks:Block[],index:number,positions?:Map<string,number>):SceneData{
 const [sky,,grass,path,leaf,fruit]=worlds[f.world]
 const objects:Entity[]=[],rules:Rule[]=[]
 const id='course-'+index
 function put(name:string,kind:Entity['kind'],role:Entity['role'],position:Vec3,scale:Vec3,color:string,extra:Partial<Entity>={}){
  const item={...entity(kind),id:id+'-'+objects.length,name,role,position,scale,color,...extra}
  objects.push(item)
  return item.id
 }
 let trees=0
 function road(from:number,to:number){
  const z=(from+to)/2,len=to-from
  // The soil, floating islands and trail markers are visual only. Gaps stay open.
  put('Scenery · soil','box','decoration',[0,-.47,z],[6.39,.59,len/1.5],'#a7664f')
  put('Scenery · turf','box','decoration',[0,-.13,z],[6.4,.17,len/1.5],grass)
  put('Meadow','ground','decoration',[0,0,z],[.8,1,len/12],grass)
  put('Trail','box','decoration',[0,-.065,z],[3.9,.1,len/1.5],path)
  for(let i=from+1.2;i<to;i+=len>180?5.4:3.6){
   const x=trees++%2?3.85:-3.85
   put('Scenery · edging','box','decoration',[Math.sign(x)*2.82,.015,i],[.1,.024,1.2],'#fff1b6')
   put('Scenery · bush','sphere','decoration',[-x+.28,.32,i+.64],[.67,.56,.67],leaf)
   if(trees%3===1){
    const side=trees%2?1:-1
    put('Scenery · island','cone','decoration',[side*10,-3.3,i+4],[4.2,3.2,4.2],'#ab6e68',{rotation:[Math.PI,0,0]})
    put('Scenery · hill','sphere','decoration',[side*10,-1,i+4],[4.2,.92,4.2],grass)
    put('Scenery · pine','cone','decoration',[side*10,1,i+4],[1.95,2.3,1.95],leaf)
    put('Scenery · cloud','sphere','decoration',[-side*8,-3,i],[5,1.25,2.6],'#fff7dc')
   }
   put('Trunk','box','decoration',[x,.66,i],[.28,.88,.28],'#8e5140')
   put('Crown','sphere','decoration',[x,1.8,i],[1.13,1.4,1.13],trees%3?leaf:fruit)
   put('Rock','sphere','decoration',[-x,.15,i],[.5,.38,.46],'#fff1bd')
  }
 }
 put('Explorer','character','player',[0,.8,0],[1,1,1],'#ef5533',{rig:{...defaultRig,hairStyle:'cap',hair:'#ef9a22',clothing:'#334671',skinMode:'weighted'}})
 let z=3,from=-3,gems=0
 rules.push({id:'count',event:'collect',minScore:0,action:{kind:'counter',key:'gems',mode:'add',amount:1}})
 for(const b of blocks){
  positions?.set(b.id,Math.max(0,z-3))
  const x=b.lane*1.9
  switch(b.kind){
   case 'wander':
    put('Moving gem '+(++gems),'sphere','collectible',[-2.3,.8,z],[.53,.53,.53],'#ffbf14',
     {patrol:{offset:[4.6,0,0],period:b.n,easing:'smooth'},material:{metallic:.2,roughness:.31,emissive:'#f4740c'}})
    break
   case 'wall':
    put('Lane wall','box','solid',[x,1.15,z],[1.6,1.534,.55],'#4876a0')
    break
   case 'lava':
    put('Lava','box','hazard',[0,.06,z],[6.4,.08,.26*b.n],'#f34a25',{material:{metallic:0,roughness:.7,emissive:'#e73810'}})
    break
   case 'ferry':
    road(from,z)
    from=z+7
    put('Ferry','box','platform',[0,-.15,z+1],[2.6,.2,2], '#16867c',{patrol:{offset:[0,0,5],period:b.n,easing:'smooth'}})
    z=from
    break
   case 'tunnel':
    for(const side of [-1,1])put('Arch pillar','box','solid',[side*2.4,1.5,z],[.48,2,.66],leaf)
    put('Arch','box','solid',[0,3.24,z],[3.7,.32,.66],fruit)
    break
   case 'switch':{
    const key='door'+objects.length
    const sourceId=put('Switch sensor','box','trigger',[x,.4,z],[1.04,.62,1.04],'#ffee88')
    put('Switch pad','box','decoration',[x,.06,z],[1,.08,1],'#ffb720')
    put('Switch door','box','solid',[0,1.6,z+3],[7.4,3,.32],'#397688',{gate:{key,comparison:'gte',value:1}})
    rules.push({id:b.id+'-open',event:'zone-enter',sourceId,minScore:0,action:{kind:'counter',key,mode:'set',amount:1}},
     {id:b.id+'-hint',event:'zone-enter',sourceId,minScore:0,action:{kind:'message',text:'Door open!'}})
    z+=3
    break
   }
   case 'bonus':{
    const key='ring'+objects.length
    const sourceId=put('Ring sensor','box','trigger',[x,.96,z],[.94,1.3,.36],'#ffb020')
    put('Bonus ring','torus','decoration',[x,1,z],[1.4,1.4,1.4],'#ffb020',{rotation:[Math.PI/2,0,0]})
    // A counter is restored with checkpoint progress, so the reward cannot be farmed by respawning.
    const test={event:'zone-enter' as const,sourceId,minScore:0,condition:{key,comparison:'eq' as const,value:0}}
    rules.push({...test,id:b.id+'-award',action:{kind:'score',amount:b.n}},
     {...test,id:b.id+'-paid',action:{kind:'counter',key,mode:'set',amount:1}})
    break
   }
   case 'gems':
    for(let i=0;i<b.n;i++,z+=2){
     put('Gem '+(++gems),'mesh','collectible',[x,.78,z],[.44,.52,.44],'#ffbf14',{
      mesh:{vertices:[[0,.75,0],[0,-.75,0],[-.75,0,0],[0,0,-.75],[.75,0,0],[0,0,.75]],
       triangles:[[0,2,3],[0,3,4],[0,4,5],[0,5,2],[1,3,2],[1,4,3],[1,5,4],[1,2,5]]},
      material:{metallic:.14,roughness:.26,emissive:'#f4740c'}})
    }
    continue
   case 'gap':road(from,z);from=z+.6*b.n;z=from;break
   case 'jump':{
    const h=.3*b.n
    put('Hurdle','box','solid',[0,h/2,z],[6.4,h/1.5,.34],'#bc5b3a')
    break
   }
   case 'crate':put('Crate','box','dynamic',[x,.75,z],[1,1,1],'#ce7945',{body:{velocity:[0,0,0],mass:1,restitution:.03,friction:2}});break
   case 'patrol':put('Guard','sphere','hazard',[-3,.54,z],[.72,.72,.72],'#df3b4f',{patrol:{offset:[6,0,0],period:b.n,easing:'smooth'}});break
   case 'save':{
    const sourceId=put('Checkpoint','box','checkpoint',[0,.05,z],[6.4,.08,.72],'#258ca6')
    put('Flagpole','box','decoration',[-3,1,z],[.08,1.33,.08],'#fff8da')
    put('Flag','box','decoration',[-2.52,1.72,z],[.62,.4,.08],'#258ca6')
    rules.push({id:b.id+'-save',event:'checkpoint',sourceId,minScore:0,action:{kind:'message',text:'Checkpoint saved'}})
    break
   }
   case 'gate':{
    if(gems)put('Gem gate','box','solid',[0,1.6,z],[7.4,3,.32],'#824b97',{gate:{key:'gems',comparison:'gte',value:gems}})
    for(const side of [-1,1])put('Gate post','box','decoration',[side*4,1.8,z],[.4,2.4,.4],'#613056')
    if(!gems)break
    const sourceId=put('Gate notice','box','trigger',[0,1,z-1.4],[6.4,2,.65],'#ffffff')
    rules.push({id:b.id+'-notice',event:'zone-enter',sourceId,minScore:0,condition:{key:'gems',comparison:'lte',value:gems-1},action:{kind:'message',text:'Collect '+gems+' gems to open the gate.'}})
    break
   }
   case 'note':{
    const sourceId=put('Sign','box','trigger',[0,1,z],[6.4,2,.55],'#ffcc66')
    rules.push({id:b.id+'-note',event:'zone-enter',sourceId,minScore:0,action:{kind:'message',text:b.text}})
    put('Signpost','box','decoration',[3,.68,z],[.22,.9,.2],'#674031')
    put('Signboard','box','decoration',[3,1.47,z],[1,.6,.14],'#ffce76')
    break
   }
  }
  z+=4
 }
 road(from,z+3)
 put('Portal','torus','goal',[0,1.26,z],[1.8,1.8,1.8],'#258273',{rotation:[Math.PI/2,0,0],material:{metallic:.25,roughness:.24,emissive:'#1ae1a9'}})
 rules.unshift({id:'welcome',event:'start',minScore:0,action:{kind:'message',text:gems?'Collect '+gems+' gems and reach the portal.':'Reach the green portal.'}})
 if(gems)rules.push({id:'missed',event:'goal',minScore:0,condition:{key:'gems',comparison:'lte',value:gems-1},action:{kind:'message',text:'Some gems are missing. Go back and collect them.'}})
 rules.push(...f.rules.flatMap(branchRules))
 rules.push({id:'finish',event:'goal',minScore:0,condition:{key:'gems',comparison:'gte',value:gems},action:{kind:'win'}})
 return {id,name:f.chapters?.[index]?.title.trim()||'Level '+(index+1),entities:objects,environment:{...defaultEnvironment,sky,fogEnabled:true,fogRange:{start:16,end:50},fogColor:worlds[f.world][1]},audio:{...defaultAudio,enabled:true},
  physics:{...defaults,moveSpeed:f.speed,coyoteTime:.13,jumpBuffer:.14,fallLimit:-5},
  logic:{autoWin:false,maxLives:f.lives,preserveCheckpointProgress:true,rules}}
}
export function compileFlow(f:Flow,positions?:Map<string,number>):Project{
 const levelsInFlow=splitLevels(f)
 validateLevels(levelsInFlow)
 const [{id,name,...first},...levels]=levelsInFlow.map((l,i)=>makeLevel({...f,world:l.world},l.steps,i,positions))
 return {version:1,name:f.name.trim()||'My game',sceneId:id,sceneName:name,...first,levels,
  graphics:{renderScale:1,shadows:true,shadowSize:1024},
  presentation:{...defaultPresentation,distance:10,showTimer:f.rules.some(r=>r.event==='second'),contrastBackdrop:true}}
}

// Keep inspector updates proportional to one level even for long campaigns.
export function previewLevel(flow:Flow,index:number,positions:Map<string,number>){
 const level=splitLevels(flow)[index]
 return compileFlow(joinLevels(flow,[level]),positions)
}
