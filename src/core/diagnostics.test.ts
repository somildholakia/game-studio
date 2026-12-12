import {describe,it,expect} from 'vitest';
import {diagnose} from './diagnostics';import {initialProject,entity} from './project';import {physicsTemplate,adventureCampaign,treasureTemplate} from './templates';
import {defaultBody} from '../runtime/bodies';
import type {Rule} from '../runtime/rules';
describe('project diagnostics',()=>{it('detects a missing spawn and warns about missing win conditions',()=>{const d=diagnose(initialProject());expect(d.some(i=>i.severity==='error'&&i.message.includes('player'))).toBe(true);expect(d.some(i=>i.message.includes('win rule'))).toBe(true);});it('reports likely initial collision problems',()=>{const p=initialProject();p.entities.push({...entity('box'),role:'player'},{...entity('box'),role:'solid'});expect(diagnose(p).some(i=>i.message.includes('overlaps solid'))).toBe(true);});it('recognizes the built-in games as structurally playable',()=>{expect(diagnose(physicsTemplate()).filter(i=>i.severity==='error')).toEqual([]);expect(diagnose(adventureCampaign()).filter(i=>i.severity==='error')).toEqual([]);});});

it('warns about missing or role-mismatched rule event objects',()=>{
 const p=initialProject();p.logic={autoWin:false,rules:[{id:'a',event:'collect',sourceId:p.entities[0].id,minScore:0,action:{kind:'win'}}]};
 expect(diagnose(p).some(i=>i.message.includes('incompatible event object'))).toBe(true);
});

it('does not flag an initially open gate as a blocking spawn overlap',()=>{const p=initialProject();p.entities.push({...entity('box'),role:'player'},{...entity('box'),role:'solid',gate:{key:'keys',comparison:'eq',value:0}});expect(diagnose(p).some(i=>i.message.includes('overlaps solid'))).toBe(false);});


it('checks hinge counter writers only in the same level and only with a compatible event source',()=>{
 const p=physicsTemplate(),key={...entity('box'),role:'collectible' as const};p.entities.push(key);
 const lever={...entity('box'),name:'Lever',role:'dynamic' as const,body:{...defaultBody,angular:{
  velocity:[0,0,0] as [number,number,number],damping:.1,pin:[0,0,0] as [number,number,number],hingeAxis:2 as const,
  motor:{targetDegrees:0,maxSpeed:2,maxTorque:20,counterTarget:{condition:{key:'lever_key',comparison:'eq' as const,value:0},targetDegrees:60}}
 }}};p.entities.push(lever);
 const writer:Rule={id:'write',event:'collect',sourceId:key.id,minScore:0,action:{kind:'counter',key:'lever_key',mode:'add',amount:1}};
 p.levels=[{id:'other',name:'Other',entities:[],logic:{autoWin:true,rules:[{...writer,sourceId:undefined}]}}];
 const warnings=()=>diagnose(p).filter(i=>i.message.includes('hinge counter'));
 expect(warnings()).toMatchObject([{severity:'warning',entityId:lever.id,message:expect.stringContaining('uses its alternate target')}]);
 p.logic={autoWin:true,rules:[{...writer,sourceId:lever.id},{...writer,id:'no_op',action:{kind:'counter',key:'lever_key',mode:'add',amount:0}}]};
 expect(warnings()).toHaveLength(1);
 p.logic.rules=[writer];expect(warnings()).toHaveLength(0);
});

it('warns about the zero-state of a gate with no compatible same-level nonzero writer',()=>{
 const p=physicsTemplate(),key={...entity('box'),role:'collectible' as const};p.entities.push(key);
 const gate={...entity('box'),name:'Permit barrier',role:'solid' as const,gate:{key:'permit',comparison:'eq' as const,value:2}};
 p.entities.push(gate);
 const writer:Rule={id:'writer',event:'collect',sourceId:key.id,minScore:0,action:{kind:'counter',key:'permit',mode:'set',amount:2}};
 p.levels=[{id:'other',name:'Other',entities:[],logic:{autoWin:true,rules:[{...writer,sourceId:undefined}]}}];
 p.logic={autoWin:true,rules:[{...writer,sourceId:gate.id},{...writer,id:'zero',action:{kind:'counter',key:'permit',mode:'set',amount:0}}]};
 const findings=()=>diagnose(p).filter(i=>i.message.includes('gate counter'));
 expect(findings()).toEqual([expect.objectContaining({entityId:gate.id,levelId:'main',severity:'warning',message:expect.stringContaining('At zero, the gate is closed.')})]);
 gate.gate.value=0;
 expect(findings()[0].message).toContain('At zero, the gate is open.');
 p.logic.rules.push(writer);expect(findings()).toEqual([]);
});

it('does not count unavailable event objects as a structural win path',()=>{
 const p=treasureTemplate(),removed=entity('box'),gem=p.entities.find(e=>e.role==='collectible')!,gate=p.entities.find(e=>e.role==='goal')!;
 const win:Rule={id:'win',event:'collect',sourceId:removed.id,minScore:0,action:{kind:'win'}};
 const findings=()=>diagnose(p).filter(d=>/win rule/.test(d.message));
 p.logic={autoWin:false,rules:[win]};
 expect(findings()).toMatchObject([{levelId:'main',severity:'warning'}]);
 p.logic.rules=[{...win,sourceId:gate.id}];expect(findings()).toHaveLength(1);
 p.logic.rules=[{...win,sourceId:gem.id}];expect(findings()).toEqual([]);
 p.logic.rules=[{...win,event:'checkpoint',sourceId:undefined}];expect(findings()).toHaveLength(1);
 p.logic.rules=[{...win,sourceId:undefined}];expect(findings()).toEqual([]);
 p.logic.rules=[{...win,event:'second',sourceId:undefined}];expect(findings()).toEqual([]);
 p.logic={autoWin:true,rules:[win]};expect(findings()).toEqual([]);
});
