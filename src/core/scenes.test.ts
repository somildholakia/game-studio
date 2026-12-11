import {copyRuleToLevel,renameLevelCounter} from './scenes';
import type {Rule} from '../runtime/rules';
import {describe,it,expect} from 'vitest';import {initialProject,entity,parseProject,type Project} from './project';import {addScene,switchScene,orderedScenes,moveScene,moveSceneTo,removeScene,campaign,campaignReadiness,campaignStartingAt,duplicateScene} from './scenes';
describe('multi-level projects',()=>{
 it('preserves independent edits, shared assets and ordering on switching',()=>{const p=initialProject();const next=addScene(p,'Second');expect(next.entities.some(e=>e.role==='player')).toBe(true);const first=switchScene(next,'main');expect(first.entities).toEqual(p.entities);const parsed=parseProject(JSON.stringify(first));expect(orderedScenes(parsed).map(s=>s.name)).toEqual(['Level 1','Second']);const second=orderedScenes(parsed)[1];expect(orderedScenes(moveScene(parsed,second.id,-1))[0].id).toBe(second.id);expect(removeScene(parsed,second.id).levels).toEqual([]);});
 it('validates campaign player and goal for every level',()=>{const p=initialProject();expect(()=>campaign(p)).toThrow();p.entities.push({...entity('box'),role:'player'},{...entity('box'),role:'goal'});let next=addScene(p,'Next');expect(()=>campaign(next)).toThrow();next={...next,entities:[...next.entities,{...entity('box'),role:'goal'}]};expect(campaign(next).map(s=>s.sceneName)).toEqual(['Level 1','Next']);});
});

it('rejects missing or duplicate scene order entries and multiple players in an inactive level',()=>{const p=addScene(initialProject(),'Next');expect(()=>parseProject(JSON.stringify({...p,sceneOrder:['main','main']}))).toThrow();const first=p.levels![0];first.entities.push({...entity('box'),role:'player'},{...entity('box'),role:'player'});expect(()=>parseProject(JSON.stringify(p))).toThrow();});

import {removeModel} from './prefabs';
import {adventureCampaign} from './templates';
it('retains inactive-level asset dependencies and exports the sample campaign in order',()=>{const p=addScene(initialProject(),'Next');p.levels![0].entities.push({...entity('model'),assetId:'shared'});expect(()=>removeModel(p,'shared')).toThrow();expect(campaign(parseProject(JSON.stringify(adventureCampaign()))).map(l=>l.sceneName)).toEqual(['Treasure Run','Meadow Explorer']);});

it('duplicates a level independently and remaps object-specific rules while sharing assets',()=>{
 const p=initialProject();const target={...entity('sphere'),role:'collectible' as const};p.entities.push(target);
 p.logic={autoWin:false,rules:[{id:'a',event:'collect',sourceId:target.id,minScore:0,action:{kind:'score',amount:5}},{id:'b',event:'goal',sourceId:'missing',minScore:0,action:{kind:'win'}}]};
 const before=JSON.stringify(p),next=duplicateScene(p,'main','Variant'),levels=orderedScenes(next);
 expect(levels.map(s=>s.name)).toEqual(['Level 1','Variant']);
 expect(next.entities[2].id).not.toBe(target.id);expect(next.logic!.rules[0].sourceId).toBe(next.entities[2].id);
 expect(next.logic!.rules[0].id).not.toBe('a');expect(next.logic!.rules[1].sourceId).not.toBeUndefined();
 expect(next.entities.some(e=>e.id===next.logic!.rules[1].sourceId)).toBe(false);
 expect(next.assets).toBe(p.assets);expect(next.prefabs).toBe(p.prefabs);
 next.entities[2].position[0]=42;expect(JSON.stringify(p)).toBe(before);
 expect(orderedScenes(parseProject(JSON.stringify(next))).map(s=>s.name)).toEqual(['Level 1','Variant']);
 expect(()=>duplicateScene(p,'unknown')).toThrow();
});

it('preserves trigger zones and remaps their event targets on level duplication',()=>{
 const p=initialProject();const zone={...entity('box'),role:'trigger' as const};p.entities.push(zone);p.logic={autoWin:false,rules:[{id:'enter',event:'zone-enter',sourceId:zone.id,minScore:0,action:{kind:'win'}}]};
 const parsed=parseProject(JSON.stringify(p));const copy=duplicateScene(parsed,'main');expect(copy.entities[2].role).toBe('trigger');expect(copy.logic?.rules[0].sourceId).toBe(copy.entities[2].id);
 expect(()=>parseProject(JSON.stringify({...p,entities:[{...zone,kind:'sphere'}]}))).toThrow('box geometry');
});

it('moves a level across a full campaign once, preserving the other levels and active content',()=>{
 let p=initialProject();
 for(let i=2;i<=32;i++)p=addScene(p,'Stage '+i);
 const active=p.sceneId!,before=[...p.sceneOrder!];
 const first=moveSceneTo(p,active,0);
 expect(first.sceneOrder).toEqual([active,...before.slice(0,-1)]);
 expect(p.sceneOrder).toEqual(before);
 expect(first.sceneId).toBe(active);
 expect(first.entities).toBe(p.entities);
 expect(first.levels).toBe(p.levels);
 expect(moveSceneTo(first,active,31).sceneOrder).toEqual(before);
 for(const index of [-1,32,1.5,NaN,0])expect(moveSceneTo(first,active,index)).toBe(first);
 expect(moveSceneTo(first,'unknown',1)).toBe(first);
});

it('previews a later campaign level without weakening full or forward-level validation',()=>{
 let p=addScene(initialProject(),'Playable middle');
 const middle=p.sceneId!;
 p={...p,entities:[...p.entities,{...entity('box'),role:'goal'}]};
 p=addScene(p,'Unfinished final');
 expect(()=>campaign(p)).toThrow('Add a player to Level 1');
 expect(()=>campaignStartingAt(p,middle)).toThrow('Add a goal or win rule to Unfinished final');
 p={...p,entities:[...p.entities,{...entity('box'),role:'goal'}]};
 const before=JSON.stringify(p),preview=campaignStartingAt(p,middle);
 expect(preview.index).toBe(1);
 expect(preview.levels.map(s=>s.sceneName)).toEqual(['Level 1','Playable middle','Unfinished final']);
 expect(preview.levels[preview.index].sceneId).toBe(middle);
 expect(()=>campaignStartingAt(p,'unknown')).toThrow('Unknown level');
 expect(()=>campaign(p)).toThrow('Add a player to Level 1');
 expect(JSON.stringify(p)).toBe(before);
});

it('reports every missing player and win condition in order while preserving the original export error',()=>{
 let p=addScene(initialProject(),'Second');
 const second=p.sceneId!;
 expect(campaignReadiness(p)).toEqual([
  {levelId:'main',message:'Add a player to Level 1'},
  {levelId:'main',message:'Add a goal or win rule to Level 1'},
  {levelId:second,message:'Add a goal or win rule to Second'},
 ]);
 expect(()=>campaign(p)).toThrow('Add a player to Level 1');
 p.levels![0].entities.push({...entity('box'),role:'player'},{...entity('box'),role:'goal'});
 p.logic={autoWin:false,rules:[{id:'win',event:'start',minScore:0,action:{kind:'win'}}]};
 expect(campaignReadiness(p)).toEqual([]);
 expect(campaign(p)).toHaveLength(2);
});

it('copies unscoped rules into another level without editing the source or destination settings',()=>{
 const award:Rule={id:'award',event:'second',minScore:5,timing:{start:3,repeat:2},condition:{key:'tokens',comparison:'gte',value:2},once:true,action:{kind:'score',amount:7}};
 const scoped:Rule={id:'scoped',event:'collect',sourceId:'gem',minScore:0,action:{kind:'score',amount:1}};
 const base:Project={version:1,name:'Rule copy',entities:[],logic:{autoWin:true,rules:[award,scoped]},levels:[{id:'other',name:'Other',entities:[],logic:{autoWin:false,maxLives:4,rules:[]}}]};
 const copied=copyRuleToLevel(base,award.id,'other');
 expect(copied.logic).toBe(base.logic);
 expect(base.levels?.[0].logic?.rules).toEqual([]);
 const logic=copied.levels?.[0].logic,rule=logic!.rules[0];
 expect(rule.id).not.toBe(award.id);
 expect(logic).toEqual({autoWin:false,maxLives:4,rules:[{...award,id:rule.id}]});
 expect(()=>copyRuleToLevel(base,scoped.id,'other')).toThrow('Object-scoped');
 expect(()=>copyRuleToLevel(base,award.id,'main')).toThrow('Choose another level');
 const full={...base,levels:[{...base.levels![0],logic:{autoWin:true,rules:Array.from({length:128},(_,i)=>({...award,id:String(i)}))}}]};
 expect(()=>copyRuleToLevel(full,award.id,'other')).toThrow('128 rules');
});

it('rebinds scoped rules by compatible destination ID, never by the old source ID or by name',()=>{
 const jewel={...entity('sphere'),id:'new-gem',name:'Gem',role:'collectible' as const};
 const wrong={...entity('box'),id:'wrong',name:'Gem',role:'goal' as const};
 const scoped:Rule={id:'scoped',event:'collect',sourceId:'old-gem',minScore:0,action:{kind:'score',amount:8}};
 const p:Project={version:1,name:'Rebind',entities:[],logic:{autoWin:true,rules:[scoped]},levels:[{id:'other',name:'Other',entities:[jewel,wrong]}]};
 for(const id of [undefined,'old-gem','wrong','Gem'])expect(()=>copyRuleToLevel(p,'scoped','other',id)).toThrow('compatible destination object');
 const copy=copyRuleToLevel(p,'scoped','other',jewel.id);
 const rule=copy.levels![0].logic!.rules[0];
 expect(rule.id).not.toBe(scoped.id);
 expect(rule).toEqual({...scoped,id:rule.id,sourceId:jewel.id});
 expect(p.levels![0].logic).toBeUndefined();
 expect(copy.logic).toBe(p.logic);
});

it('renames exact uses of an authored counter and does not combine reserved names',()=>{
 const gate={...entity('box'),role:'solid' as const,gate:{key:'cashGate',comparison:'gte' as const,value:1}};
 const writer:Rule={id:'writer',event:'start',minScore:0,action:{kind:'counter',key:'Cash',mode:'set',amount:2}};
 const reader:Rule={id:'reader',event:'start',minScore:0,condition:{key:'Cash',comparison:'eq',value:2},action:{kind:'score',amount:8}};
 const other:Rule={...reader,id:'other',condition:{key:'cash',comparison:'lte',value:1}};
 const inactive={id:'other-level',name:'Other',entities:[gate]};
 const source:Project={...initialProject(),entities:[gate],logic:{autoWin:false,maxLives:3,rules:[writer,reader,other]},levels:[inactive]};
 for(const unavailable of ['cash','cashGate'])expect(()=>renameLevelCounter(source,'Cash',unavailable)).toThrow('already used');
 expect(()=>renameLevelCounter(source,'cash','newCash')).toThrow('written by this level');
 expect(()=>renameLevelCounter(source,'Cash','__proto__')).toThrow('Use 1–32');
 expect(renameLevelCounter(source,'Cash','Cash')).toBe(source);
 const copy=renameLevelCounter(source,'Cash','newCash');
 expect(copy.logic).toEqual({...source.logic,rules:[{...writer,action:{...writer.action,key:'newCash'}},{...reader,condition:{...reader.condition,key:'newCash'}},other]});
 expect(copy.entities).toBeDefined();expect(copy.entities[0]).toBe(gate);
 expect(copy.levels).toBe(source.levels);
 expect(source.logic!.rules[0]).toBe(writer);
});

it('renames only matching conditional hinge targets and reserves other hinge keys',()=>{
 const makeHinge=(key:string)=>({...entity('box'),role:'dynamic' as const,body:{
  mass:1,restitution:.2,friction:4,velocity:[0,0,0] as [number,number,number],
  angular:{velocity:[0,0,0] as [number,number,number],damping:.1,pin:[0,0,0] as [number,number,number],
   hingeAxis:2 as const,limits:{minDegrees:0,maxDegrees:90},motor:{targetDegrees:0,maxSpeed:2.5,maxTorque:50,
    counterTarget:{condition:{key,comparison:'eq' as const,value:2},targetDegrees:70}}}
 }});
 const hinge=makeHinge('permit'),unrelated=makeHinge('Permit');
 const inactive={id:'other-level',name:'Other',entities:[hinge]};
 const source:Project={...initialProject(),entities:[hinge,unrelated],logic:{autoWin:false,rules:[
  {id:'writer',event:'start',minScore:0,action:{kind:'counter',key:'permit',mode:'set',amount:2}},
 ]},levels:[inactive]};
 expect(()=>renameLevelCounter(source,'permit','Permit')).toThrow('already used');
 const renamed=renameLevelCounter(source,'permit','newPermit');
 const originalMotor=hinge.body.angular.motor;
 expect(renamed.entities[0].body?.angular?.motor).toEqual({
  ...originalMotor,counterTarget:{...originalMotor.counterTarget,condition:{...originalMotor.counterTarget.condition,key:'newPermit'}},
 });
 expect(originalMotor.counterTarget.condition.key).toBe('permit');
 expect(renamed.entities[1]).toBe(unrelated);
 expect(renamed.levels).toBe(source.levels);
});
