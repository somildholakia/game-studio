import {expect,it} from 'vitest';
import {gamepadInput,pollGamepad} from './controls';

function pad(axes:number[],buttons:number[]=[]):Pick<Gamepad,'connected'|'mapping'|'axes'|'buttons'>{
 return {connected:true,mapping:'standard',axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i),touched:false,value:Number(buttons.includes(i))}))};
}

it('maps standard left stick, d-pad and primary action to gameplay input',()=>{
 expect(gamepadInput([pad([.65,-.8])])).toEqual({x:.65,z:.8,jump:false});
 expect(gamepadInput([pad([-.4,.7],[12,15,0])])).toEqual({x:1,z:1,jump:true});
});

it('ignores resting stick noise and disconnected or nonstandard controllers',()=>{
 expect(gamepadInput([pad([.12,-.19])])).toEqual({x:0,z:0,jump:false});
 expect(gamepadInput([{...pad([1,-1],[0]),connected:false},null])).toEqual({x:0,z:0,jump:false});
 expect(gamepadInput([{...pad([1,-1],[0]),mapping:''}])).toEqual({x:0,z:0,jump:false});
});

it('continues with neutral input when gamepad polling is restricted',()=>{
 expect(pollGamepad(()=>{throw new Error('Gamepad API unavailable');})).toEqual({x:0,z:0,jump:false});
 expect(pollGamepad(()=>[pad([.8,-.5])])).toEqual({x:.8,z:.5,jump:false});
});

it('only treats an unmodified nonrepeating P as a viewport pause shortcut',async()=>{
 const {isPauseShortcut}=await import('./controls');
 const press={key:'p',repeat:false,isComposing:false,defaultPrevented:false,altKey:false,ctrlKey:false,metaKey:false,shiftKey:false};
 expect(isPauseShortcut(press)).toBe(true);
 expect(isPauseShortcut({...press,key:'P'})).toBe(true);
 expect(isPauseShortcut({...press,key:'x'})).toBe(false);
 for(const key of ['repeat','isComposing','defaultPrevented','altKey','ctrlKey','metaKey','shiftKey'] as const){
  expect(isPauseShortcut({...press,[key]:true})).toBe(false);
 }
});


it('only treats an unmodified nonrepeating F as a viewport framing shortcut',async()=>{
 const {isFrameShortcut}=await import('./controls');
 const press={key:'f',repeat:false,isComposing:false,defaultPrevented:false,altKey:false,ctrlKey:false,metaKey:false,shiftKey:false};
 expect(isFrameShortcut(press)).toBe(true);
 expect(isFrameShortcut({...press,key:'F'})).toBe(true);
 expect(isFrameShortcut({...press,key:'p'})).toBe(false);
 for(const key of ['repeat','isComposing','defaultPrevented','altKey','ctrlKey','metaKey','shiftKey'] as const){
  expect(isFrameShortcut({...press,[key]:true})).toBe(false);
 }
});
