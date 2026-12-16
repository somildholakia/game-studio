import {it,expect} from 'vitest';
import {previewEvent,previewEventSequence} from './eventPreview';
import {trigger,type Logic} from '../runtime/rules';

it('matches ordered runtime dispatch without writing to the initial state',()=>{
 const logic:Logic={autoWin:false,rules:[
  {id:'a',event:'collect',sourceId:'gem',minScore:0,once:true,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
  {id:'b',event:'collect',minScore:0,condition:{key:'keys',comparison:'gte',value:1},action:{kind:'score',amount:5}},
  {id:'c',event:'collect',minScore:5,action:{kind:'sound',cue:'collect'}},
  {id:'d',event:'second',minScore:0,timing:{start:2,repeat:3},action:{kind:'win'}}
 ]};
 const initial={score:0,message:'',won:false};
 expect([...previewEvent(logic,initial,'collect','other').results.values()]).toEqual(['Different object','Counter condition unmet','Score too low']);
 const run=previewEvent(logic,initial,'collect','gem');
 expect(run.state).toEqual(trigger(logic,initial,'collect','gem'));
 expect([...run.sounds]).toEqual(['collect']);
 expect(previewEvent(logic,run.state,'collect','gem').results.get('a')).toBe('Already ran');
 expect(previewEvent(logic,run.state,'second',undefined,4).results.get('d')).toBe('Outside schedule');
 expect(previewEvent(logic,run.state,'second',undefined,5).state.won).toBe(true);
 expect(initial).toEqual({score:0,message:'',won:false});
});

it('carries counters and blocked results through an ordered multi-event objective preview',()=>{
 const logic:Logic={autoWin:false,rules:[
  {id:'a',event:'collect',sourceId:'gem-a',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
  {id:'b',event:'collect',sourceId:'gem-b',minScore:0,action:{kind:'counter',key:'keys',mode:'add',amount:1}},
  {id:'exit',event:'goal',sourceId:'exit',minScore:0,condition:{key:'keys',comparison:'gte',value:2},action:{kind:'win'}}
 ]};
 const initial={score:0,message:'',won:false};
 const steps=previewEventSequence(logic,initial,[
  {event:'collect',sourceId:'gem-a'},
  {event:'goal',sourceId:'exit'},
  {event:'collect',sourceId:'gem-b'},
  {event:'goal',sourceId:'exit'}
 ]);
 expect(steps[0].results.get('a')).toBe('Ran');
 expect(steps[1].results.get('exit')).toBe('Counter condition unmet');
 expect(steps[2].results.get('b')).toBe('Ran');
 expect(steps[3].results.get('exit')).toBe('Ran');
 expect(steps.map(step=>step.state.counters?.keys??0)).toEqual([1,1,2,2]);
 expect(steps.at(-1)?.state.won).toBe(true);
 expect(initial).toEqual({score:0,message:'',won:false});
});
