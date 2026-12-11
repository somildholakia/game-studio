import {entity,type Entity,type Project} from './project';
import type {PhysicsSettings} from '../runtime/physicsSettings';
import {defaultLogic,eventSourceRole,readLogic,validCounterKey,type Logic} from '../runtime/rules';
import type {AudioSettings} from '../runtime/audio';
import type {Environment} from './environment';
export type SceneData={id:string;name:string;entities:Entity[];physics?:PhysicsSettings;logic?:Logic;audio?:AudioSettings;environment?:Environment};
export const MAIN_SCENE='main';
export const MAX_SCENES=32;
export function activeScene(p:Project):SceneData{return {id:p.sceneId??MAIN_SCENE,name:p.sceneName??'Level 1',entities:p.entities,physics:p.physics,logic:p.logic,audio:p.audio,environment:p.environment};}
export function orderedScenes(p:Project):SceneData[]{
 const scenes=[activeScene(p),...(p.levels??[])];const map=new Map(scenes.map(s=>[s.id,s]));return (p.sceneOrder??scenes.map(s=>s.id)).map(id=>{const scene=map.get(id);if(!scene)throw Error('Unknown level');return scene;});
}
export function sceneProject(p:Project,s:SceneData):Project{return {...p,entities:s.entities,physics:s.physics,logic:s.logic,audio:s.audio,environment:s.environment,sceneId:s.id,sceneName:s.name,levels:undefined,sceneOrder:undefined};}
export function switchScene(p:Project,id:string):Project{
 const scenes=orderedScenes(p),target=scenes.find(s=>s.id===id);if(!target)throw Error('Unknown level');
 return {...sceneProject(p,target),levels:scenes.filter(s=>s.id!==id),sceneOrder:scenes.map(s=>s.id)};
}
export function addScene(p:Project,name:string):Project{
 const scenes=orderedScenes(p);if(scenes.length>=MAX_SCENES)throw Error('Level limit reached');
 const title=name.trim();if(!title||title.length>200)throw Error('Enter a level name');
 const s:SceneData={id:crypto.randomUUID(),name:title,entities:[entity('ground'),{...entity('character'),role:'player',position:[0,.85,0]}]};
 return {...sceneProject(p,s),levels:scenes,sceneOrder:[...scenes.map(s=>s.id),s.id]};
}
/** Copy a level's authored state, with fresh entity and rule IDs and remapped event sources. */
export function duplicateScene(p:Project,id:string,name?:string):Project{
 const scenes=orderedScenes(p),index=scenes.findIndex(s=>s.id===id);
 if(index<0)throw Error('Unknown level');
 if(scenes.length>=MAX_SCENES)throw Error('Level limit reached');
 const source=scenes[index],title=(name??(source.name.slice(0,195)+' copy')).trim();
 if(!title||title.length>200)throw Error('Enter a level name');
 if(scenes.reduce((total,s)=>total+s.entities.length,0)+source.entities.length>20000)throw Error('Game exceeds the 20,000 entity limit.');
 const copy=structuredClone(source),ids=new Map<string,string>();
 copy.id=crypto.randomUUID();copy.name=title;
 for(const e of copy.entities){const previous=e.id;e.id=crypto.randomUUID();ids.set(previous,e.id);}
 if(copy.logic)for(const rule of copy.logic.rules){
  rule.id=crypto.randomUUID();
  if(rule.sourceId!==undefined){const old=rule.sourceId;
   // Preserve an unresolved target as unresolved rather than broadening it to every object.
   if(!ids.has(old))ids.set(old,crypto.randomUUID());
   rule.sourceId=ids.get(old)!;
  }
 }
 const order=scenes.map(s=>s.id);order.splice(index+1,0,copy.id);
 return {...sceneProject(p,copy),levels:scenes,sceneOrder:order};
}
export function copyDecorationToLevel(p:Project,objectId:string,levelId:string):Project{
 const source=p.entities.find(e=>e.id===objectId);
 if(!source||(source.role&&source.role!=='decoration'))throw Error('Choose a decoration in the current level.');
 const level=p.levels?.find(item=>item.id===levelId);
 if(!level||levelId===(p.sceneId??MAIN_SCENE))throw Error('Choose another level.');
 if(level.entities.length>=10000||orderedScenes(p).reduce((total,item)=>total+item.entities.length,0)>=20000)throw Error('The destination or campaign has reached its object limit.');
 const copy={...structuredClone(source),id:crypto.randomUUID()};
 return {...p,levels:p.levels!.map(item=>item.id===levelId?{...item,entities:[...item.entities,copy]}:item)};
}
function conditionalHingeCounter(entity:Entity){
 const motor=entity.body?.angular?.motor;
 return motor&&'targetDegrees' in motor?motor.counterTarget?.condition.key:undefined;
}
/** Rename a written counter and its exact references in the active level only. */
export function renameLevelCounter(project:Project,source:string,target:string):Project{
 if(!validCounterKey(target))throw Error('Use 1–32 letters, digits or underscores, starting with a letter.');
 const logic=project.logic;
 if(!logic?.rules.some(rule=>rule.action.kind==='counter'&&rule.action.key===source))throw Error('Choose a counter written by this level.');
 if(source===target)return project;
 if(logic.rules.some(rule=>rule.condition?.key===target||(rule.action.kind==='counter'&&rule.action.key===target))||project.entities.some(entity=>entity.gate?.key===target||conditionalHingeCounter(entity)===target))
  throw Error('That counter name is already used in this level.');
 return {...project,logic:{...logic,rules:logic.rules.map(rule=>{
  const action=rule.action.kind==='counter'&&rule.action.key===source?{...rule.action,key:target}:rule.action;
  const condition=rule.condition?.key===source?{...rule.condition,key:target}:rule.condition;
  return action===rule.action&&condition===rule.condition?rule:{...rule,action,condition};
 })},entities:project.entities.map(entity=>{
  const gate=entity.gate?.key===source?{...entity.gate,key:target}:entity.gate;
  const body=entity.body,angular=body?.angular,motor=angular?.motor;
  const alternate=motor&&'targetDegrees' in motor?motor.counterTarget:undefined;
  const nextBody=body&&angular&&motor&&alternate?.condition.key===source
   ?{...body,angular:{...angular,motor:{...motor,counterTarget:{...alternate,condition:{...alternate.condition,key:target}}}}}
   :body;
  return gate===entity.gate&&nextBody===body?entity:{...entity,gate,body:nextBody};
 })};
}
export function copyRuleToLevel(p:Project,ruleId:string,levelId:string,destinationSourceId?:string):Project{
 const rule=p.logic?.rules.find(r=>r.id===ruleId);
 if(!rule)throw Error('Choose a rule from the current level.');
 const level=p.levels?.find(l=>l.id===levelId);
 if(!level||levelId===(p.sceneId??MAIN_SCENE))throw Error('Choose another level.');
 if(rule.sourceId!==undefined){
  const role=eventSourceRole(rule.event);
  if(!role||!destinationSourceId||!level.entities.some(e=>e.id===destinationSourceId&&e.role===role))throw Error('Object-scoped rules require a compatible destination object.');
 }else if(destinationSourceId!==undefined)throw Error('Unscoped rules do not take a destination object.');
 const logic=level.logic??defaultLogic;
 if(logic.rules.length>=128)throw Error('The destination level already has 128 rules.');
 const next=readLogic({...logic,rules:[...logic.rules,{...structuredClone(rule),id:crypto.randomUUID(),sourceId:destinationSourceId}]});
 return {...p,levels:p.levels!.map(l=>l.id===levelId?{...l,logic:next}:l)};
}
export function renameScene(p:Project,name:string):Project{const title=name.trim();if(!title||title.length>200)throw Error('Enter a level name');return {...p,sceneId:p.sceneId??MAIN_SCENE,sceneName:title};}
function placeScene(p:Project,order:string[],from:number,to:number):Project{
 if(from<0||!Number.isInteger(to)||to<0||to>=order.length||from===to)return p;
 const [id]=order.splice(from,1);order.splice(to,0,id);
 return {...p,sceneOrder:order};
}
export function moveScene(p:Project,id:string,direction:-1|1):Project{
 const order=orderedScenes(p).map(s=>s.id),from=order.indexOf(id);
 return placeScene(p,order,from,from+direction);
}
export function moveSceneTo(p:Project,id:string,index:number):Project{
 const order=orderedScenes(p).map(s=>s.id);
 return placeScene(p,order,order.indexOf(id),index);
}
export function removeScene(p:Project,id:string):Project{
 const scenes=orderedScenes(p);if(scenes.length<=1)throw Error('Keep at least one level');if(!scenes.some(s=>s.id===id))throw Error('Unknown level');
 const remaining=scenes.filter(s=>s.id!==id),target=remaining.find(s=>s.id===(p.sceneId??MAIN_SCENE))??remaining[0];
 return {...sceneProject(p,target),levels:remaining.filter(s=>s.id!==target.id),sceneOrder:remaining.map(s=>s.id)};
}
type CampaignProblem={levelId:string;message:string};
function* campaignProblems(scenes:SceneData[],start=0):Generator<CampaignProblem,void>{
 for(const s of scenes.slice(start)){
  if(!s.entities.some(e=>e.role==='player'))yield {levelId:s.id,message:'Add a player to '+s.name};
  if(scenes.length>1&&!((s.logic?.autoWin??true)&&s.entities.some(e=>e.role==='goal'))&&!s.logic?.rules.some(r=>r.action.kind==='win'))yield {levelId:s.id,message:'Add a goal or win rule to '+s.name};
 }
}
export function campaignReadiness(p:Project):CampaignProblem[]{
 return Array.from(campaignProblems(orderedScenes(p)));
}
function prepareCampaign(p:Project,scenes:SceneData[],index:number):Project[]{
 const problem=campaignProblems(scenes,index).next().value;
 if(problem)throw Error(problem.message);
 return scenes.map(s=>sceneProject(p,s));
}
export function campaign(p:Project):Project[]{
 return prepareCampaign(p,orderedScenes(p),0);
}
/** Editor preview keeps real campaign indices while validating only reachable levels. */
export function campaignStartingAt(p:Project,id:string):{levels:Project[];index:number}{
 const scenes=orderedScenes(p),index=scenes.findIndex(s=>s.id===id);
 if(index<0)throw Error('Unknown level');
 return {levels:prepareCampaign(p,scenes,index),index};
}
