type ShortcutEvent=Pick<KeyboardEvent,'key'|'repeat'|'isComposing'|'defaultPrevented'|'altKey'|'ctrlKey'|'metaKey'|'shiftKey'>;
function isViewportShortcut(event:ShortcutEvent,key:'p'|'f'):boolean{
 return event.key.toLowerCase()===key&&!event.repeat&&!event.isComposing&&!event.defaultPrevented&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey;
}
/** Call only from a focused viewport. */
export const isPauseShortcut=(event:ShortcutEvent)=>isViewportShortcut(event,'p');
export const isFrameShortcut=(event:ShortcutEvent)=>isViewportShortcut(event,'f');
export type Control='up'|'down'|'left'|'right'|'jump';
export type PadInput={x:number;z:number;jump:boolean};
/** Read the first connected standard gamepad. Ignore noisy stick motion near rest. */
export function gamepadInput(pads:readonly (Pick<Gamepad,'connected'|'mapping'|'axes'|'buttons'>|null)[]):PadInput{
 const pad=pads.find(p=>p?.connected&&p.mapping==='standard');
 if(!pad)return {x:0,z:0,jump:false};
 const pressed=(index:number)=>pad.buttons[index]?.pressed===true;
 const axis=(index:number)=>{const value=pad.axes[index];return Number.isFinite(value)&&Math.abs(value)>.2?Math.max(-1,Math.min(1,value)):0;};
 const x=Number(pressed(15))-Number(pressed(14));
 const z=Number(pressed(12))-Number(pressed(13));
 return {x:x||axis(0),z:z||-axis(1)||0,jump:pressed(0)};
}
/** A restricted iframe or unavailable browser API must not interrupt the render loop. */
export function pollGamepad(read:()=>Parameters<typeof gamepadInput>[0]):PadInput{
 try{return gamepadInput(read());}catch{return {x:0,z:0,jump:false};}
}
const controls:readonly Control[]=['up','down','left','right','jump'];
const ACTIVATION_PULSE_MS=160;

/** Pointer holds, focused keyboard holds, and virtual button clicks share input without cancelling each other. */
export function bindTouchControls(root:HTMLElement,onChange:(control:Control,active:boolean)=>void,onVirtualJump?:()=>boolean){
 const pointers=new Map<number,Control>(),keys=new Map<string,HTMLButtonElement>(),pulses=new Map<Control,ReturnType<typeof setTimeout>>();
 const active=new Set<Control>();
 function buttonAt(target:EventTarget|null){
  const button=target instanceof Element?target.closest<HTMLButtonElement>('button[data-control]'):null;
  return button&&root.contains(button)&&!button.disabled&&controls.includes(button.dataset.control as Control)?button:null;
 }
 const controlOf=(button:HTMLButtonElement)=>button.dataset.control as Control;
 function sync(){
  for(const control of controls){
   const next=pulses.has(control)||[...pointers.values()].includes(control)||[...keys.values()].some(button=>controlOf(button)===control);
   if(next===active.has(control))continue;
   if(next)active.add(control);else active.delete(control);
   root.querySelector(`button[data-control="${control}"]`)?.toggleAttribute('data-control-active',next);
   onChange(control,next);
  }
 }
 function clear(){
  for(const timer of pulses.values())clearTimeout(timer);
  pulses.clear();pointers.clear();keys.clear();sync();
 }
 function down(e:PointerEvent){
  const button=buttonAt(e.target);if(!button||e.button!==0)return;
  e.preventDefault();pointers.set(e.pointerId,controlOf(button));
  try{button.setPointerCapture(e.pointerId);}catch{}sync();
 }
 function up(e:PointerEvent){if(pointers.delete(e.pointerId))sync();}
 const activationKey=(key:string)=>key===' '||key==='Enter';
 function keyDown(e:KeyboardEvent){
  const button=buttonAt(e.target);
  if(!button||!activationKey(e.key)||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  e.preventDefault();if(e.repeat||keys.has(e.key))return;
  keys.set(e.key,button);sync();
 }
 function keyUp(e:KeyboardEvent){if(keys.delete(e.key)){e.preventDefault();sync();}}
 function focusOut(e:FocusEvent){
  for(const [key,button] of keys)if(button===e.target)keys.delete(key);
  sync();
 }
 function click(e:MouseEvent){
  // Native pointer presses were already handled; assistive technologies may activate the button directly.
  const button=buttonAt(e.target);if(!button||e.detail!==0)return;
  const control=controlOf(button);
  // Local play handles a virtual Jump as a discrete simulation action. Returning false
  // keeps the existing timed pulse for server-controlled play.
  if(control==='jump'&&onVirtualJump?.())return;
  clearTimeout(pulses.get(control));pulses.set(control,setTimeout(()=>{pulses.delete(control);sync();},ACTIVATION_PULSE_MS));sync();
 }
 const visibility=()=>{if(document.hidden)clear();};
 const events=new AbortController(),options={signal:events.signal};
 root.addEventListener('pointerdown',down,options);root.addEventListener('pointerup',up,options);
 root.addEventListener('pointercancel',up,options);root.addEventListener('lostpointercapture',up,options);
 root.addEventListener('keydown',keyDown,options);root.addEventListener('keyup',keyUp,options);
 root.addEventListener('focusout',focusOut,options);root.addEventListener('click',click,options);
 window.addEventListener('blur',clear,options);document.addEventListener('visibilitychange',visibility,options);
 return {reset:clear,dispose:()=>{events.abort();clear();}};
}
export const touchMarkup='<button type="button" data-control="up" aria-label="Move forward">↑</button><button type="button" data-control="left" aria-label="Move left">←</button><button type="button" data-control="down" aria-label="Move backward">↓</button><button type="button" data-control="right" aria-label="Move right">→</button><button type="button" data-control="jump" aria-label="Jump">Jump</button>';
