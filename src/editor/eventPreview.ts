import {blockedBy,trigger,type Logic,type LogicState,type EventKind} from '../runtime/rules';
import type {Cue} from '../runtime/audio';

export type EventPreviewInput={event:EventKind;sourceId?:string;second?:number};
export type EventPreviewStep={input:EventPreviewInput;state:LogicState;results:Map<string,string>;sounds:Cue[]};

export function previewEvent(logic:Logic,initial:LogicState,event:EventKind,source?:string,second?:number){
 let state=initial;
 const results=new Map<string,string>();
 const sounds=new Set<Cue>();
 for(const rule of logic.rules){
  if(rule.event!==event)continue;
  const reason=blockedBy(rule,state,event,source,second);
  results.set(rule.id,reason??'Ran');
  if(!reason)state=trigger({...logic,rules:[rule]},state,event,source,second,sounds);
 }
 return {state,results,sounds};
}

export function previewEventSequence(logic:Logic,initial:LogicState,inputs:readonly EventPreviewInput[]):EventPreviewStep[]{
 let state=initial;
 return inputs.map(input=>{
  const preview=previewEvent(logic,state,input.event,input.sourceId,input.second);
  state=preview.state;
  return {input,state,results:preview.results,sounds:[...preview.sounds]};
 });
}
