import {cues,type Cue} from './audio';

export const events=['start','collect','goal','respawn','checkpoint','jump','second','zone-enter','zone-exit'] as const;
export type EventKind=typeof events[number];
export const eventSourceRole=(event:EventKind):'collectible'|'checkpoint'|'goal'|'trigger'|undefined=>event==='collect'?'collectible':event==='checkpoint'?'checkpoint':event==='goal'?'goal':event==='zone-enter'||event==='zone-exit'?'trigger':undefined;
export type CounterCondition={key:string;comparison:'gte'|'lte'|'eq';value:number};
export type Action={kind:'score';amount:number}|{kind:'message';text:string}|{kind:'win'}|{kind:'lose'}|{kind:'sound';cue:Cue}|{kind:'counter';key:string;mode:'add'|'set'|'toggle';amount:number};
export type RuleTiming={start:number;repeat:number};
export type Rule={id:string;event:EventKind;minScore:number;sourceId?:string;condition?:CounterCondition;timing?:RuleTiming;once?:boolean;action:Action};
export type Logic={autoWin:boolean;rules:Rule[];maxLives?:number;preserveCheckpointProgress?:boolean};
export type LogicState={score:number;message:string;won:boolean;lost?:boolean;counters?:Record<string,number>;firedRules?:ReadonlySet<string>};
export const defaultLogic:Logic={autoWin:true,rules:[]};
export const validCounterKey=(k:unknown):k is string=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(k)&&!['constructor','prototype','__proto__'].includes(k);
const integer=(n:unknown,limit:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&Math.abs(n)<=limit;
export function readCounterCondition(raw:unknown):CounterCondition{
 const c=raw as CounterCondition;
 if(!c||!validCounterKey(c.key)||!['gte','lte','eq'].includes(c.comparison)||!integer(c.value,1e6))throw Error('Invalid counter condition');
 return {key:c.key,comparison:c.comparison,value:c.value};
}
export function readLogic(raw:unknown):Logic{
 if(raw===undefined)return {autoWin:true,rules:[]};
 const p=raw as Logic;if(!p||typeof p.autoWin!=='boolean'||!Array.isArray(p.rules)||p.rules.length>128)throw Error('Invalid gameplay rules');
 if(p.maxLives!==undefined&&(!integer(p.maxLives,99)||p.maxLives<1))throw Error('Invalid life limit');
 if(p.preserveCheckpointProgress!==undefined&&typeof p.preserveCheckpointProgress!=='boolean')throw Error('Invalid checkpoint progress setting');
 const ids=new Set<string>();const rules=p.rules.map(r=>{
 if(!r||typeof r.id!=='string'||!r.id||r.id.length>200||ids.has(r.id)||!events.includes(r.event)||!integer(r.minScore,1e6)||!r.action)throw Error('Invalid gameplay rule');
 if(r.sourceId!==undefined&&(!eventSourceRole(r.event)||typeof r.sourceId!=='string'||!r.sourceId||r.sourceId.length>200))throw Error('Invalid rule event source');
 if(r.once!==undefined&&typeof r.once!=='boolean')throw Error('Invalid rule repeat setting');
 let timing:RuleTiming|undefined;
 if(r.timing!==undefined){const t=r.timing;if(r.event!=='second'||!t||!integer(t.start,3600)||t.start<1||!integer(t.repeat,3600)||t.repeat<0)throw Error('Invalid timed rule');timing={start:t.start,repeat:t.repeat};}
 ids.add(r.id);const a=r.action;let action:Action;let condition:CounterCondition|undefined;
 if(r.condition!==undefined){condition=readCounterCondition(r.condition);}
 switch(a.kind){case 'score':if(!integer(a.amount,10000))throw Error('Invalid score action');action={kind:'score',amount:a.amount};break;
 case 'message':if(typeof a.text!=='string'||a.text.length>200)throw Error('Invalid message action');action={kind:'message',text:a.text};break;
 case 'win':action={kind:'win'};break;
 case 'lose':action={kind:'lose'};break;
 case 'sound':if(!cues.includes(a.cue))throw Error('Invalid rule sound cue');action={kind:'sound',cue:a.cue};break;
 case 'counter':if(!validCounterKey(a.key)||!['add','set','toggle'].includes(a.mode)||!integer(a.amount,10000)||(a.mode==='toggle'&&a.amount===0))throw Error('Invalid counter action');action={kind:'counter',key:a.key,mode:a.mode,amount:a.amount};break;
 default:throw Error('Unknown action');}
 return {id:r.id,event:r.event,minScore:r.minScore,...(r.sourceId!==undefined?{sourceId:r.sourceId}:{}),...(condition?{condition}:{}),...(timing?{timing}:{}),...(r.once!==undefined?{once:r.once}:{}),action};});
 return {autoWin:p.autoWin,rules,...(p.maxLives!==undefined?{maxLives:p.maxLives}:{}),...(p.preserveCheckpointProgress===true?{preserveCheckpointProgress:true}:{})};
}
const counter=(state:LogicState,key:string)=>state.counters&&Object.hasOwn(state.counters,key)?state.counters[key]:0;
export function matchesCounter(state:LogicState,c:CounterCondition):boolean{
 const n=counter(state,c.key);return c.comparison==='gte'?n>=c.value:c.comparison==='lte'?n<=c.value:n===c.value;
}
// Keep preview diagnostics and runtime eligibility identical.
export function blockedBy(rule:Rule,state:LogicState,event:EventKind,sourceId?:string,second?:number){
 if(rule.event!==event)return 'Different event';
 if(rule.sourceId!==undefined&&rule.sourceId!==sourceId)return 'Different object';
 if(state.score<rule.minScore)return 'Score too low';
 if(rule.once&&state.firedRules?.has(rule.id))return 'Already ran';
 const t=rule.timing;
 if(t&&(second===undefined||!Number.isSafeInteger(second)||second<t.start||
   (t.repeat===0?second!==t.start:(second-t.start)%t.repeat!==0)))return 'Outside schedule';
 if(rule.condition&&!matchesCounter(state,rule.condition))return 'Counter condition unmet';
}
export function trigger(logic:Logic,state:LogicState,event:EventKind,sourceId?:string,second?:number,sounds?:Set<Cue>):LogicState{
 let next={...state};
 for(const rule of logic.rules){if(blockedBy(rule,next,event,sourceId,second))continue;
 if(rule.once)next.firedRules=new Set([...next.firedRules??[],rule.id]);
 const a=rule.action;if(a.kind==='score')next.score=Math.max(-1e6,Math.min(1e6,next.score+a.amount));
 else if(a.kind==='message')next.message=a.text;
 else if(a.kind==='win'){if(!next.lost)next.won=true;}
 else if(a.kind==='lose'){if(!next.won)next.lost=true;}
 else if(a.kind==='sound')sounds?.add(a.cue);
 else if(a.kind==='counter'){const old=counter(next,a.key),n=a.mode==='set'?a.amount:a.mode==='toggle'?(old===0?a.amount:0):old+a.amount;next.counters={...next.counters,[a.key]:Math.max(-1e6,Math.min(1e6,n))};}
 }return next;
}
