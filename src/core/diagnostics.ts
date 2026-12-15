import type {Project} from './project';
import {orderedScenes} from './scenes';
import {bounds,overlaps} from '../runtime/collision';
import {eventSourceRole,matchesCounter,trigger,defaultLogic} from '../runtime/rules';
import {MAX_BODIES} from '../runtime/bodies';
export type Diagnostic={severity:'error'|'warning';level:string;levelId:string;message:string;entityId?:string};
export function diagnose(p:Project):Diagnostic[]{
 const result:Diagnostic[]=[];
 const scenes=orderedScenes(p);
 for(const level of scenes){
 const add=(severity:Diagnostic['severity'],message:string,entityId?:string)=>result.push({severity,level:level.name,levelId:level.id,message,entityId});
 const player=level.entities.find(e=>e.role==='player');const bodies=level.entities.filter(e=>e.role==='dynamic');
 if(!player)add('error','Add a player spawn.');
 if(level.entities.filter(e=>e.role==='player').length>1)add('error','Only one player is allowed per level.');
 if(bodies.length>MAX_BODIES)add('error','Maximum 64 dynamic objects per level.');
 const counterWriters=new Set<string>(),roles=new Map(level.entities.map(e=>[e.id,e.role])),availableRoles=new Set(roles.values());
 let hasWinRule=false,hasUsableWinRule=false;
 for(const [i,rule] of (level.logic?.rules??[]).entries()){
  const role=eventSourceRole(rule.event);
  if(rule.action.kind==='win')hasWinRule=true;
  if(rule.sourceId!==undefined&&(!role||roles.get(rule.sourceId)!==role)){
   add('warning','Rule '+(i+1)+' references a missing or incompatible event object.');continue;
  }
  if(rule.action.kind==='counter'&&rule.action.amount!==0)counterWriters.add(rule.action.key);
  if(rule.action.kind==='win'&&(!role||availableRoles.has(role)))hasUsableWinRule=true;
 }
 const win=((level.logic?.autoWin??true)&&availableRoles.has('goal'))||hasUsableWinRule;
 if(!win)add(scenes.length>1?'error':'warning',hasWinRule?'No usable win rule or automatic goal. Check the win rule’s event objects.':'No configured goal or win rule.');
 if(!level.entities.some(e=>e.kind==='ground'||e.kind==='terrain'))add('warning','No floor mesh; runtime uses an invisible default floor.');
 const zeroLogic={score:0,message:'',won:false};
 const initialLogic=trigger(level.logic??defaultLogic,zeroLogic,'start');
 const solids=level.entities.filter(e=>e.role==='solid'&&(!e.gate||!matchesCounter(initialLogic,e.gate))).map(e=>({e,b:bounds(e)}));
 if(player){const b=bounds(player);for(const obstacle of solids){if(overlaps(b.center,b.half,obstacle.b))add('warning','Player spawn overlaps solid '+obstacle.e.name,player.id);}
 for(const e of level.entities.filter(e=>e.role==='hazard')){if(overlaps(b.center,b.half,bounds(e)))add('warning','Player spawn overlaps hazard '+e.name,player.id);}
 }
 for(const e of level.entities){
  if(e.scale.some(n=>Math.abs(n)<.00001))add('warning','Object has a zero or near-zero scale: '+e.name,e.id);
  if(e.role==='solid'&&e.gate&&!counterWriters.has(e.gate.key)){
   const state=matchesCounter(zeroLogic,e.gate)?'open':'closed';
   add('warning',`${e.name}: no compatible event rule in this level can set gate counter "${e.gate.key}" to a nonzero value. At zero, the gate is ${state}.`,e.id);
  }
 }
 for(const e of bodies){
  const b=bounds(e);if(solids.some(o=>overlaps(b.center,b.half,o.b)))add('warning','Dynamic object starts inside a solid: '+e.name,e.id);
  const angular=e.body?.angular,motor=angular?.motor,target=motor&&'targetDegrees' in motor?motor.counterTarget:undefined;
  if(angular?.pin&&angular.hingeAxis!==undefined&&target&&!counterWriters.has(target.condition.key)){
   const atZero=matchesCounter(zeroLogic,target.condition)?'alternate':'regular';
   add('warning',`${e.name}: no compatible event rule in this level can set hinge counter "${target.condition.key}" to a nonzero value. At zero, the hinge uses its ${atZero} target.`,e.id);
  }
 }
 }
 return result;
}
