import {useId,useState} from 'react';
import {defaultBody,MAX_BODY_GRAVITY_SCALE,readBody,validBodyGravityScale,type AngularSettings,type BodySettings,type HingeCounterTarget,type HingeMotor} from '../runtime/bodies';
import {eventSourceRole,validCounterKey,type CounterCondition,type Rule} from '../runtime/rules';
import type {Entity,Vec3} from '../core/project';
type BodyCopyScope='all'|'translation'|'angular';
function copyBodyScope(current:BodySettings,source:BodySettings,scope:BodyCopyScope):BodySettings{
 if(scope==='all')return source;
 const {angular:currentAngular,...currentTranslation}=current,{angular:sourceAngular,...sourceTranslation}=source;
 const angular=scope==='translation'?currentAngular:sourceAngular;
 return {...(scope==='translation'?sourceTranslation:currentTranslation),...(angular?{angular}:{})};
}
export function BodyPanel({value,sources,rules,onChange}:{value?:BodySettings;sources:Entity[];rules?:readonly Rule[];onChange:(b:BodySettings)=>void}){
 const b=value??defaultBody;const fields:[keyof Pick<BodySettings,'mass'|'restitution'|'friction'>,string,number,number,number][]=[['mass','Mass',.1,100,.1],['restitution','Bounce',0,.9,.05],['friction','Friction',0,20,.1]];
 const [sourceId,setSourceId]=useState(''),[scope,setScope]=useState<BodyCopyScope>('all');
 const donors=sources.filter(entity=>entity.role==='dynamic');
 const source=donors.find(entity=>entity.id===sourceId);
 const names=new Map<string,number>();donors.forEach(entity=>names.set(entity.name,(names.get(entity.name)??0)+1));
 const current=readBody(b),sourceBody=source?copyBodyScope(current,readBody(source.body),scope):undefined;
 const resetHint=useId();
 const defaults=readBody(defaultBody),canReset=JSON.stringify(current)!==JSON.stringify(defaults);
 const canApply=!!sourceBody&&JSON.stringify(sourceBody)!==JSON.stringify(current);
 const motor=b.angular?.motor;
 const counterKeys:string[]=[];
 if(motor&&'targetDegrees' in motor&&motor.counterTarget&&rules?.length){
  const roles=new Map(sources.map(entity=>[entity.id,entity.role]));
  const keys=new Set<string>();
  for(const rule of rules){
   if(rule.action.kind!=='counter')continue;
   const role=eventSourceRole(rule.event);
   if(rule.sourceId!==undefined&&(!role||roles.get(rule.sourceId)!==role))continue;
   keys.add(rule.action.key);
  }
  counterKeys.push(...[...keys].sort());
 }
 return <fieldset><legend>Dynamic body</legend><p className="hint">Gravity, translation, collision, bounce, contact friction and player pushing. Friction controls ground damping and dynamic contact friction. Optional angular contacts use inertia, quaternion rotation and bounded collision checks. Conservative box bounds; optional world-point pin or single-axis world hinge.</p>
 {donors.length>0&&<><label>Copy body settings from<select value={source?.id??''} onChange={e=>setSourceId(e.target.value)}>
 <option value="">Choose another dynamic body</option>{donors.map((entity,index)=><option key={entity.id} value={entity.id}>{(names.get(entity.name)??0)>1?entity.name+' (body '+(index+1)+')':entity.name}</option>)}
 </select></label>
 <label>Body copy scope<select value={scope} onChange={e=>{const next=e.target.value;if(next==='all'||next==='translation'||next==='angular')setScope(next);}}>
  <option value="all">Everything</option><option value="translation">Translation and contacts only</option><option value="angular">Angular dynamics and joints only</option>
 </select></label><button type="button" aria-disabled={!canApply} onClick={()=>{if(canApply&&sourceBody)onChange(sourceBody);}}>Apply copied body settings</button>
 <p className="hint" aria-live="polite">{sourceBody&&!canApply?'This body already has those settings.':scope==='translation'?'Copies mass, bounce, friction, gravity and initial velocity. Angular settings and joints stay unchanged.':scope==='angular'?'Copies the angular settings and joint, including when the source has none. Translation and contacts stay unchanged.':'Copies physics settings, including any hinge. The recipient keeps its own geometry, position, rotation, and role.'}</p></>}

 <button type="button" aria-disabled={!canReset} aria-describedby={resetHint} onClick={()=>{if(canReset)onChange(defaults);}}>Reset body settings</button>
 <p id={resetHint} className="hint">{canReset?'Restores default body physics, including removing its joint or motor. The object stays where it is. Use Undo to recover previous settings.':'This body already uses the default settings.'}</p>
 {fields.map(([key,label,min,max,step])=><label key={key}>{label}<input type="number" min={min} max={max} step={step} value={b[key]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=min&&n<=max)onChange({...b,[key]:n});}}/></label>)}
 <label>Body gravity multiplier<input type="number" min="0" max={MAX_BODY_GRAVITY_SCALE} step="any" value={b.gravityScale??1} onChange={e=>{
  const n=e.target.valueAsNumber;if(!validBodyGravityScale(n))return;
  const {gravityScale:_,...base}=b;onChange(n===1?base:{...base,gravityScale:n});
 }}/></label>
 <p className="hint">1 uses world gravity; 0 applies no gravity to this body. Initial velocity, collisions and pushing still work. The player is unaffected.</p>
 <fieldset><legend>Initial velocity</legend>{b.velocity.map((n,i)=><label key={i}>{['X','Y','Z'][i]}<input type="number" min="-20" max="20" step=".1" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&Math.abs(v)<=20){const velocity=[...b.velocity] as Vec3;velocity[i]=v;onChange({...b,velocity});}}}/></label>)}</fieldset>

 <label><input type="checkbox" checked={!!b.angular} onChange={e=>{if(e.target.checked)onChange({...b,angular:{velocity:[0,0,0],damping:.1}});else{const {angular,...rest}=b;onChange(rest);}}}/> Enable angular dynamics</label>
 {b.angular&&<fieldset><legend>Angular dynamics</legend>{b.angular.velocity.map((n,i)=><label key={i}>{['Spin X','Spin Y','Spin Z'][i]} (rad/s)<input type="number" min="-20" max="20" step=".1" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&Math.abs(v)<=20&&b.angular){const velocity=[...b.angular.velocity] as Vec3;velocity[i]=v;onChange({...b,angular:{...b.angular,velocity}});}}}/></label>)}
 <label>Angular damping<input type="number" min="0" max="10" step=".1" value={b.angular.damping} onChange={e=>{const damping=e.target.valueAsNumber;if(b.angular&&Number.isFinite(damping)&&damping>=0&&damping<=10)onChange({...b,angular:{...b.angular,damping}});}}/></label>
 <label><input type="checkbox" checked={!!b.angular.pin} onChange={e=>{if(!b.angular)return;if(e.target.checked)onChange({...b,angular:{...b.angular,pin:[0,.75,0]}});else{const {pin,hingeAxis,motor,limits,...angular}=b.angular;onChange({...b,angular});}}}/> Pin body to world</label>
 {b.angular.pin&&<><label>Joint type<select value={b.angular.hingeAxis===undefined?'pin':String(b.angular.hingeAxis)} onChange={e=>{if(!b.angular)return;const {hingeAxis,motor,limits,...angular}=b.angular;const axis=e.target.value;if(axis==='pin')onChange({...b,angular});else if(axis==='0'||axis==='1'||axis==='2')onChange({...b,angular:{...angular,hingeAxis:Number(axis) as 0|1|2,...(motor?{motor}:{}),...(limits?{limits}:{})}});}}><option value="pin">Free rotation pin</option><option value="0">Hinge X</option><option value="1">Hinge Y</option><option value="2">Hinge Z</option></select></label>{b.angular.hingeAxis!==undefined&&<><HingeTravel value={b.angular.limits} onChange={limits=>{if(!b.angular)return;const {limits:prior,...angular}=b.angular;onChange({...b,angular:{...angular,...(limits?{limits}:{})}});}}/><HingeMotorSettings value={b.angular.motor} limits={b.angular.limits} counterKeys={counterKeys} onChange={motor=>{if(!b.angular)return;const {motor:prior,...angular}=b.angular;onChange({...b,angular:{...angular,...(motor?{motor}:{})}});}}/></>}<p className="hint">Local attachment offset from the body center in scene units. Its starting world position stays fixed during play.</p>{b.angular.pin.map((n,i)=><label key={i}>{['Pin X','Pin Y','Pin Z'][i]}<input type="number" min="-20" max="20" step=".1" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(b.angular?.pin&&Number.isFinite(v)&&Math.abs(v)<=20){const pin=[...b.angular.pin] as Vec3;pin[i]=v;onChange({...b,angular:{...b.angular,pin}});}}}/></label>)}</>}
 </fieldset>}
 <button onClick={()=>onChange(structuredClone(defaultBody))}>Reset dynamic body</button></fieldset>;
}

// Degrees are measured from the authored orientation, not from world zero.
function HingeTravel({value,onChange}:{value?:{minDegrees:number;maxDegrees:number};onChange:(v?:{minDegrees:number;maxDegrees:number})=>void}){
 return <fieldset><legend>Hinge travel</legend>
  <label><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?{minDegrees:-90,maxDegrees:90}:undefined)}/> Limit hinge travel</label>
  {value&&<><p className="hint">Starting pose is 0°. Use 0° at one end for a door that opens one way.</p>
  <label>Minimum angle (degrees)<input type="number" min="-170" max="0" step="any" value={value.minDegrees} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&v>=-170&&v<=0)onChange({...value,minDegrees:v});}}/></label>
  <label>Maximum angle (degrees)<input type="number" min="0" max="170" step="any" value={value.maxDegrees} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&v>=0&&v<=170)onChange({...value,maxDegrees:v});}}/></label></>}
 </fieldset>;
}

function HingeMotorSettings({value,limits,counterKeys,onChange}:{value?:HingeMotor;limits?:AngularSettings['limits'];counterKeys:readonly string[];onChange:(motor?:HingeMotor)=>void}){
 const mode=value&&'targetDegrees' in value?'angle':'speed';
 function changeMode(next:string){
  if(next==='speed')onChange({speed:2,maxTorque:value?.maxTorque??10});
  else if(next==='angle')onChange({targetDegrees:Math.min(45,limits?.maxDegrees??170),maxSpeed:2,maxTorque:value?.maxTorque??10});
 }
 function number(label:string,n:number,min:number,max:number,change:(v:number)=>void){
  return <label>{label}<input type="number" min={min} max={max} step="any" value={n} onChange={e=>{const v=e.target.valueAsNumber;if(Number.isFinite(v)&&v>=min&&v<=max)change(v);}}/></label>;
 }
 return <fieldset><legend>Hinge drive</legend>
  <label><input type="checkbox" checked={!!value} onChange={e=>e.target.checked?changeMode('speed'):onChange(undefined)}/> Enable hinge motor</label>
  {value&&<label>Motor mode<select value={mode} onChange={e=>changeMode(e.target.value)}><option value="speed">Target speed</option><option value="angle">Target angle</option></select></label>}
  {value&&('speed' in value?number('Motor target speed (rad/s)',value.speed,-20,20,speed=>onChange({...value,speed})):
   <><p className="hint">The starting pose is 0°. The motor slows near the target. Travel stops take priority.</p>
   {number('Motor target angle (degrees)',value.targetDegrees,-170,170,targetDegrees=>onChange({...value,targetDegrees}))}
   {limits&&(value.targetDegrees<limits.minDegrees||value.targetDegrees>limits.maxDegrees)&&
    <p className="hint" role="status">Travel limits set the effective target to {Math.max(limits.minDegrees,Math.min(limits.maxDegrees,value.targetDegrees))}°.</p>}
   {number('Motor speed limit (rad/s)',value.maxSpeed,.1,20,maxSpeed=>onChange({...value,maxSpeed}))}
   <HingeCounterSettings value={value.counterTarget} limits={limits} counterKeys={counterKeys} onChange={counterTarget=>{
    const {counterTarget:prior,...motor}=value;
    onChange({...motor,...(counterTarget?{counterTarget}:{})});
   }}/></>)}
  {value&&number('Motor maximum torque',value.maxTorque,.01,1000,maxTorque=>onChange({...value,maxTorque}))}
 </fieldset>;
}


function HingeCounterSettings({value,limits,counterKeys,onChange}:{value?:HingeCounterTarget;limits?:AngularSettings['limits'];counterKeys:readonly string[];onChange:(target?:HingeCounterTarget)=>void}){
 const clamped=value&&limits?Math.max(limits.minDegrees,Math.min(limits.maxDegrees,value.targetDegrees)):value?.targetDegrees;
 return <fieldset><legend>Alternate hinge target</legend>
  <label><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked?{condition:{key:'keys',comparison:'gte',value:1},targetDegrees:90}:undefined)}/> Switch target using a counter</label>
  {value&&<>
   <p className="hint">Set the counter in Gameplay Studio. The hinge uses this alternate angle when the condition matches, otherwise it returns to the regular angle.</p>
   {counterKeys.length>0&&<label>Use a level rule’s counter<select value={counterKeys.includes(value.condition.key)?value.condition.key:''} onChange={event=>{
    const key=event.target.value;if(key!==value.condition.key&&counterKeys.includes(key))onChange({...value,condition:{...value.condition,key}});
   }}>
    <option value="" disabled>Choose a counter</option>{counterKeys.map(key=><option value={key} key={key}>{key}</option>)}
   </select></label>}
   <label>Hinge counter<input value={value.condition.key} maxLength={32} onChange={e=>{const key=e.target.value;if(validCounterKey(key))onChange({...value,condition:{...value.condition,key}});}}/></label>
   <label>Hinge counter comparison<select value={value.condition.comparison} onChange={e=>onChange({...value,condition:{...value.condition,comparison:e.target.value as CounterCondition['comparison']}})}><option value="gte">At least</option><option value="lte">At most</option><option value="eq">Equals</option></select></label>
   <label>Hinge counter threshold<input type="number" min="-1000000" max="1000000" step="1" value={value.condition.value} onChange={e=>{const threshold=e.target.valueAsNumber;if(Number.isInteger(threshold)&&Math.abs(threshold)<=1e6)onChange({...value,condition:{...value.condition,value:threshold}});}}/></label>
   <label>Alternate target angle (degrees)<input type="number" min="-170" max="170" step="any" value={value.targetDegrees} onChange={e=>{const targetDegrees=e.target.valueAsNumber;if(Number.isFinite(targetDegrees)&&Math.abs(targetDegrees)<=170)onChange({...value,targetDegrees});}}/></label>
   {clamped!==value.targetDegrees&&<p className="hint">Travel limits set the effective alternate target to {clamped}°.</p>}
  </>}
 </fieldset>;
}
