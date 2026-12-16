import {defaults} from '../runtime/physicsSettings';
import {environmentPresets} from './environment';
import {compileTerrain,defaultTerrain} from './terrain';
import {entity,type Entity,type Project,type Vec3} from './project';
import type {SceneData} from './scenes';
function placed(kind:Entity['kind'],role:NonNullable<Entity['role']>,name:string,position:Vec3,color:string,scale:Vec3=[1,1,1]):Entity {return {...entity(kind),role,name,position,color,scale};}
export function treasureTemplate():Project {
 return {version:1,name:'Treasure Run',entities:[
 placed('ground','decoration','Arena',[0,0,0],'#344d45',[1.5,1,1.5]),
 placed('box','player','Player',[0,.6,-6],'#5ac8fa',[.5,.8,.5]),
 placed('sphere','collectible','Gem A',[-4,.6,0],'#ffce54',[.5,.5,.5]),
 placed('sphere','collectible','Gem B',[4,.6,0],'#ffce54',[.5,.5,.5]),
 placed('box','goal','Exit',[0,.6,6],'#53dc88',[1,.5,1]),
 placed('box','solid','Wall',[0,.75,0],'#8397af',[2,1,.65]),
 placed('box','solid','Left barrier',[-8,.75,0],'#8397af',[.4,1,11]),
 placed('box','solid','Right barrier',[8,.75,0],'#8397af',[.4,1,11]),
 placed('box','solid','Front barrier',[0,.75,8],'#8397af',[11,1,.4]),
 placed('box','solid','Back barrier',[0,.75,-8],'#8397af',[11,1,.4])
 ]};
}

export function platformTemplate():Project{
 return {version:1,name:'Sky Steps',physics:{...defaults,coyoteTime:.12,jumpBuffer:.12},entities:[
 placed('ground','decoration','Start island',[0,0,0],'#355d52',[.35,1,.35]),
 placed('character','player','Explorer',[0,.8,0],'#67b9fa'),
 placed('box','solid','Step 1',[0,.25,3],'#7d90bc',[2,.5,1.4]),
 placed('box','solid','Step 2',[0,.9,5.2],'#7d90bc',[2,.5,1.4]),
 placed('box','solid','Step 3',[0,1.55,7.4],'#7d90bc',[2,.5,1.4]),
 placed('sphere','collectible','Sky gem',[0,2.3,7.4],'#ffce54',[.45,.45,.45]),
 placed('box','solid','Landing',[0,2.15,9.7],'#7d90bc',[2,.5,1.5]),
 placed('box','goal','Finish',[0,2.9,9.7],'#53dc88',[.5,.5,.5])
 ]};
}

export function terrainTemplate():Project{
 const terrain:Entity={...entity('terrain'),name:'Rolling meadow',scale:[2,1,2],terrain:{...defaultTerrain,amplitude:.45,frequency:1.25}};
 const surface=compileTerrain(terrain);
 const at=(x:number,z:number,h:number):Vec3=>[x,(surface.height(x,z)??0)+h,z];
 return {version:1,name:'Meadow Explorer',environment:{...environmentPresets.Day},entities:[terrain,
 placed('character','player','Explorer',at(0,-7,.85),'#6ac3ff'),
 placed('sphere','collectible','Gem A',at(-3,-2,.55),'#ffd052',[.5,.5,.5]),
 placed('sphere','collectible','Gem B',at(3,2,.55),'#ffd052',[.5,.5,.5]),
 placed('box','goal','Exit',at(0,7,.65),'#5be68a',[.8,.7,.8])
 ]};
}

export function adventureCampaign():Project{
 const first=treasureTemplate(),second=terrainTemplate();const ground=second.entities[0],surface=compileTerrain(ground);
 const at=(x:number,z:number,h:number):Vec3=>[x,(surface.height(x,z)??0)+h,z];
 second.entities.push(placed('box','checkpoint','Checkpoint',at(0,-4,.15),'#55bffa',[.8,.2,.8]),placed('box','hazard','Hazard',at(0,0,.15),'#e25757',[1.5,.3,.8]));
 second.logic={autoWin:true,rules:[{id:crypto.randomUUID(),event:'checkpoint',minScore:0,action:{kind:'message',text:'Checkpoint reached'}},{id:crypto.randomUUID(),event:'respawn',minScore:0,action:{kind:'message',text:'Try again'}}]};
 const id=crypto.randomUUID();return {...first,name:'Adventure Campaign',sceneId:'main',sceneName:'Treasure Run',sceneOrder:['main',id],levels:[{id,name:'Meadow Explorer',entities:second.entities,environment:second.environment,logic:second.logic}]};
}

export function physicsTemplate():Project{
 return {version:1,name:'Physics Playground',environment:{...environmentPresets.Day},entities:[
 placed('ground','decoration','Playground',[0,0,0],'#486759',[1.5,1,1.5]),
 placed('character','player','Explorer',[0,.8,-5],'#67b9fa'),
 {...placed('box','dynamic','Pushable crate',[0,.75,-2],'#a9754e'),body:{mass:.6,restitution:.1,friction:2,velocity:[0,0,0]}},
 {...placed('sphere','dynamic','Bouncing ball',[-3,4,1],'#6ac3ff',[.65,.65,.65]),body:{mass:1,restitution:.65,friction:1,velocity:[1,0,0]}},
 {...placed('box','hazard','Moving obstacle',[-4,.5,2],'#e25757',[.7,.65,.7]),patrol:{offset:[8,0,0],period:5}},
 {...placed('sphere','collectible','Moving gem',[-3,.7,5],'#ffce54',[.5,.5,.5]),patrol:{offset:[6,0,0],period:6}},
 placed('box','goal','Exit',[0,.6,8],'#53dc88',[.8,.5,.8]),
 placed('box','solid','Wall',[4,.75,-1],'#8397af',[.5,1,3])
 ]};
}

/** A compact demonstration of platform motion, collecting keys, and counter gates. */
export function skyTransitTemplate():Project{
 const key=placed('sphere','collectible','Transit key',[3,1,0],'#ffce54',[.4,.4,.4]);
 return {version:1,name:'Sky Transit',environment:{...environmentPresets.Day},physics:{...defaults,coyoteTime:.12,jumpBuffer:.12},entities:[
 placed('ground','decoration','Transit yard',[0,0,0],'#355d52',[1.5,1,1.5]),
 placed('box','player','Rider',[0,1,0],'#67b9fa',[.5,.8,.5]),
 {...placed('box','platform','Shuttle',[0,.25,0],'#7099d0',[2,.2,2]),patrol:{offset:[6,0,0],period:8}},key,
 {...placed('box','solid','Key gate',[4.5,1,0],'#bd7953',[.15,1,2]),gate:{key:'keys',comparison:'gte',value:1}},
 placed('box','goal','Arrival',[6,1,0],'#53dc88',[.5,.5,.5])
 ],logic:{autoWin:true,rules:[{id:crypto.randomUUID(),event:'start',minScore:0,action:{kind:'message',text:'Ride the shuttle to collect the key and reach the arrival point.'}},{id:crypto.randomUUID(),event:'collect',sourceId:key.id,minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},{id:crypto.randomUUID(),event:'collect',sourceId:key.id,minScore:0,action:{kind:'message',text:'Key collected! Gate unlocked.'}}]}};
}

type ExpeditionTheme={ground:string;stone:string;trim:string;crystal:string;sky:string;ambient:string;sun:string;fog:string;message:string};
function material(entity:Entity,metallic:number,roughness:number,emissive='#000000'):Entity{
 return {...entity,material:{metallic,roughness,emissive}};
}
function skyforgeLevel(id:string,name:string,theme:ExpeditionTheme,checkpointZ:number,shardZ:number[],kind:'ruins'|'bridges'|'core'):SceneData{
 const entities:Entity[]=[];
 const add=(item:Entity)=>entities.push(item);
 if(kind==='bridges'){
  // Keep the spawn island small so the Cloud Bridges level has real gaps.
  // The stepping stones are one-way supports and the moving lift is a usable route.
  add(placed('ground','decoration','Cloud landing',[0,0,-8],theme.ground,[1,1,.45]));
  add(material(placed('box','decoration','Landing foundation',[0,-.66,-8],'#18252c',[8,.88,3.5]),.12,.88));
  for(const z of [-5,-2,1,7,10])add(material(placed('box','platform','Cloud bridge',[0,-.1,z],theme.stone,[1.4,.12,1.25]),.05,.9));
 }else{
  add(placed('ground','decoration','Expedition floor',[0,0,0],theme.ground,[2,1,2.2]));
  add(material(placed('box','decoration','Foundation',[0,-.66,0],'#18252c',[16,.88,18]),.12,.88));
  for(const z of [-8,-5,-2,1,4,7,10])add(material(placed('box','decoration','Stone path',[0,-.08,z],theme.stone,[1.65,.12,1.25]),.05,.9));
 }
 for(const z of [-6,-1,4])for(const x of [-4.2,4.2]){
  add(material(placed('cylinder','solid','Ruined pillar',[x,1.35,z],theme.stone,[.65,1.35,.65]),.18,.68));
  add(material(placed('sphere','decoration','Pillar crown',[x,2.8,z],theme.trim,[.72,.35,.72]),.32,.38));
  add(material(placed('sphere','decoration','Waylight',[x,3.25,z],theme.crystal,[.22,.22,.22]),.45,.2,theme.crystal));
 }
 for(const x of [-5.3,5.3])for(const z of [-3.5,3.5]){
  add(material(placed('cylinder','decoration','Torch sconce',[x,1.35,z],theme.trim,[.14,.9,.14]),.42,.3));
  add(material(placed('sphere','decoration','Torch flame',[x,2.35,z],theme.crystal,[.2,.3,.2]),.1,.25,theme.crystal));
 }
 const player=placed('character','player','Wayfinder',[0,.8,-9],'#347fe5',[1,1,1]);
 player.rig={skin:'#d6a67f',hair:'#382821',clothing:'#347fe5',shoes:'#202936',hairStyle:'cap',motion:true,pose:{head:0,leftShoulder:0,rightShoulder:0,leftElbow:0,rightElbow:0,leftHip:0,rightHip:0,leftKnee:0,rightKnee:0}};
 add(player);
 const shards:Entity[]=[];
 for(let i=0;i<shardZ.length;i++){
  const z=shardZ[i],shard=material(placed('sphere','collectible','Aether shard '+(i+1),[0,.9,z],theme.crystal,[.42,.58,.42]),.48,.16,theme.crystal);
  shards.push(shard);add(shard);
  add(material(placed('torus','decoration','Shard halo '+(i+1),[0,.9,z],theme.trim,[.72,.72,.12]),.72,.22,theme.crystal));
  add(material(placed('cylinder','decoration','Shard plinth '+(i+1),[0,.22,z],theme.stone,[.62,.22,.62]),.28,.5));
 }
 const checkpoint=placed('box','checkpoint','Waystone',[0,.16,checkpointZ],'#57d7d0',[1.25,.2,1.25]);add(material(checkpoint,.38,.28,'#168b88'));
 const gateZ=7.55;
 for(const x of [-3.15,3.15]){
  add(material(placed('cylinder','solid','Gate column',[x,1.45,gateZ],theme.stone,[.72,1.45,.72]),.3,.52));
  add(material(placed('sphere','decoration','Gate crown',[x,3.05,gateZ],theme.trim,[.9,.36,.9]),.5,.28,theme.crystal));
 }
 const gate=material(placed('box','solid','Sealed arch',[0,1.2,gateZ],theme.trim,[3.6,1.45,.28]),.68,.24,theme.crystal);
 gate.gate={key:'shards',comparison:'gte',value:shardZ.length};add(gate);
 add(material(placed('torus','decoration','Portal ring',[0,3.25,gateZ],theme.crystal,[1.05,1.05,.16]),.72,.18,theme.crystal));
 const exit=placed('box','goal','Aether portal',[0,.8,10.5],'#70efbd',[1.4,.8,.65]);add(material(exit,.32,.22,'#267d68'));
 if(kind==='bridges'){
  add({...material(placed('box','platform','Cloudlift',[0,.35,2.5],'#8fd8ee',[1.8,.25,1.7]),.4,.28),patrol:{offset:[0,0,4],period:8,startDelay:4}});
  add({...material(placed('sphere','hazard','Storm wisp',[1.5,.8,8.4],'#e77773',[.55,.55,.55]),.2,.3,'#b93932'),patrol:{offset:[2,0,0],period:5}});
 }
 if(kind==='core'){
  add({...material(placed('box','dynamic','Pushable core crate',[-4,.78,1],'#c17a55',[.9,1,.9]),.24,.56),body:{mass:1.5,restitution:.08,friction:2,velocity:[0,0,0]}});
  add({...material(placed('sphere','dynamic','Loose energy orb',[4,2,2],'#f48673',[.58,.58,.58]),.36,.22,'#bc4838'),body:{mass:.7,restitution:.42,friction:.8,velocity:[0,0,0]}});
 }
 const rules:NonNullable<Project['logic']>['rules']=[{id:id+'-welcome',event:'start',minScore:0,action:{kind:'message',text:theme.message}}];
 for(const shard of shards)rules.push({id:id+'-collect-'+shard.id,event:'collect' as const,sourceId:shard.id,minScore:0,action:{kind:'counter' as const,key:'shards',mode:'add' as const,amount:1}});
 rules.push({id:id+'-relics-ready',event:'collect',minScore:0,condition:{key:'shards',comparison:'gte' as const,value:shards.length},action:{kind:'message',text:'All shards recovered. The sealed arch is open.'}});
 rules.push({id:id+'-checkpoint',event:'checkpoint',sourceId:checkpoint.id,minScore:0,action:{kind:'message',text:'Waystone active. Your relic progress is preserved.'}});
 rules.push({id:id+'-respawn',event:'respawn',minScore:0,action:{kind:'message',text:'The waystone returns you to safety.'}});
 rules.push({id:id+'-finish',event:'goal',sourceId:exit.id,minScore:0,condition:{key:'shards',comparison:'gte',value:shards.length},action:{kind:'win'}});
 const palette={ruins:{sky:'#84b9c6',ambient:'#c8e7d9',sun:'#ffe2b0',fog:'#83b8b0'},bridges:{sky:'#548fb4',ambient:'#b5dcf2',sun:'#fff0d4',fog:'#8ac3d8'},core:{sky:'#201f42',ambient:'#8c8bd0',sun:'#ff9f79',fog:'#423d72'}}[kind];
 const environment={sky:palette.sky,ambient:palette.ambient,ambientIntensity:kind==='core'?.62:.85,sunColor:palette.sun,sunIntensity:kind==='core'?1.35:2.2,sunAzimuth:135,sunElevation:kind==='core'?28:52,fogEnabled:true,fogColor:palette.fog,fogDensity:.008,fogRange:{start:24,end:105}};
 return {id,name,entities,physics:{...defaults,coyoteTime:.14,jumpBuffer:.14},environment,logic:{autoWin:false,maxLives:5,preserveCheckpointProgress:true,rules}};
}

/** A complete low-poly 3D campaign that demonstrates the editor's player, material, gate, checkpoint, platform and physics workflows together. */
export function skyforgeExpedition():Project{
 const first=skyforgeLevel('sunken-ruins','Sunken Ruins',{ground:'#29483d',stone:'#64756a',trim:'#9ca982',crystal:'#55e5d6',sky:'#84b9c6',ambient:'#c8e7d9',sun:'#ffe2b0',fog:'#83b8b0',message:'Find 3 aether shards, then cross the sealed arch.'},0,[-4,1,5],'ruins');
 const second=skyforgeLevel('cloudbridges','Cloud Bridges',{ground:'#405f78',stone:'#728da5',trim:'#c3d7e7',crystal:'#81e5ff',sky:'#548fb4',ambient:'#b5dcf2',sun:'#fff0d4',fog:'#8ac3d8',message:'Jump between the cloud bridges. Ride Cloudlift to cross the wide gap and reach the sky shards.'},1,[-2,7],'bridges');
 const third=skyforgeLevel('embercore','Ember Core',{ground:'#342a46',stone:'#655477',trim:'#be8a80',crystal:'#ff956d',sky:'#201f42',ambient:'#8c8bd0',sun:'#ff9f79',fog:'#423d72',message:'Claim 3 ember shards and reach the portal. Push the core crate to test its physics.'},-1,[-4,1,5],'core');
 const sceneOrder=[first.id,second.id,third.id];
 return {version:1,name:'Skyforge Expedition',sceneId:first.id,sceneName:first.name,sceneOrder,entities:first.entities,physics:first.physics,environment:first.environment,logic:first.logic,levels:[second,third],presentation:{camera:'follow',distance:13,hudTitle:'SKYFORGE EXPEDITION',hudColor:'#f3f7fb',showScore:false,showCollectibles:true,showMessages:true,showCounters:true,showLives:true,contrastBackdrop:true,hudSize:'large'}};
}
