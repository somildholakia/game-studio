import {rendererRetryDelays,useStartupAntialias} from '../engine/rendererStartup';

function waitForRetry(signal:AbortSignal,button:HTMLButtonElement,delay?:number):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  let timer:ReturnType<typeof setTimeout>|undefined;
  const cleanup=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);button.removeEventListener('click',ready);};
  const ready=()=>{cleanup();resolve();};
  const cancel=()=>{cleanup();reject(signal.reason);};
  signal.addEventListener('abort',cancel,{once:true});
  if(delay===undefined)button.addEventListener('click',ready,{once:true});else timer=setTimeout(ready,delay);
 });
}

/** Recover GPU startup, not project parsing or network errors. Never reload a hosted level.
 * A genuine page exit cancels both the timer and manual listener. */
export async function startPlayerRenderer<T>(initial:HTMLCanvasElement,hud:HTMLElement,button:HTMLButtonElement,signal:AbortSignal,mount:(canvas:HTMLCanvasElement,antialias:boolean)=>T):Promise<T>{
 let canvas=initial,attempt=0,manualRecovery=false;
 while(!signal.aborted){
  try{return mount(canvas,useStartupAntialias(attempt,manualRecovery));}
  catch{
   const delay=rendererRetryDelays[attempt];
   if(delay===undefined){
    hud.textContent='Graphics could not start. Check that WebGL is enabled or close another 3D tab, then try again.';
    button.hidden=false;
    try{await waitForRetry(signal,button);}finally{button.hidden=true;}
    attempt=0;manualRecovery=true;
   }else{
    hud.textContent='Starting game graphics again…';
    await waitForRetry(signal,button,delay);attempt++;
   }
   if(signal.aborted)break;
   const fresh=canvas.cloneNode(false) as HTMLCanvasElement;
   canvas.replaceWith(fresh);canvas=fresh;
  }
 }
 throw signal.reason;
}
