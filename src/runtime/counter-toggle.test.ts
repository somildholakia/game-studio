import {expect,it} from 'vitest';
import {readLogic,trigger,type LogicState} from './rules';

it('toggles a named counter between zero and its configured value in deterministic rule order',()=>{
 const logic=readLogic({autoWin:false,rules:[
  {id:'toggle',event:'zone-enter',sourceId:'plate',minScore:0,action:{kind:'counter',key:'switch',mode:'toggle',amount:3}},
  {id:'check',event:'zone-enter',sourceId:'plate',minScore:0,condition:{key:'switch',comparison:'eq',value:3},action:{kind:'message',text:'On'}},
 ]});
 const initial:LogicState={score:0,won:false,message:'',counters:{other:7}};
 expect(trigger(logic,initial,'zone-enter','invalid')).toEqual(initial);
 const on=trigger(logic,initial,'zone-enter','plate');
 expect(on.counters).toEqual({switch:3,other:7});expect(on.message).toBe('On');
 expect(trigger(logic,on,'zone-enter','plate').counters).toEqual({switch:0,other:7});
 expect(trigger(logic,{...initial,counters:{switch:-2}},'zone-enter','plate').counters).toEqual({switch:0});
 expect(initial.counters).toEqual({other:7});
 for(const amount of [0,10001,.5,null])expect(()=>readLogic({...logic,rules:[{...logic.rules[0],action:{kind:'counter',key:'switch',mode:'toggle',amount}}]})).toThrow('Invalid counter action');
});
