import type {Project} from '../core/project';

function waitForRetry(hud:HTMLElement,signal:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const button=document.createElement('button');
  button.type='button';button.textContent='Retry opening level';
  const cancel=()=>{button.remove();reject(signal.reason);};
  const retry=()=>{signal.removeEventListener('abort',cancel);button.remove();resolve();};
  signal.addEventListener('abort',cancel,{once:true});
  button.addEventListener('click',retry,{once:true});
  hud.after(button);button.focus();
 });
}

/** Hold startup until a fresh opening-level attempt passes every existing package check. */
export async function loadHostedOpeningLevel(
 name:string,hud:HTMLElement,signal:AbortSignal,load:(attempt:AbortSignal,refresh:boolean)=>Promise<Project>
):Promise<Project>{
 let refresh=false;
 while(!signal.aborted){
  hud.textContent='Loading level: '+name;
  const attempt=new AbortController(),cancel=()=>attempt.abort(signal.reason);
  signal.addEventListener('abort',cancel,{once:true});
  let failure:unknown;
  try{return await load(attempt.signal,refresh);}
  catch(error){failure=error;}
  finally{signal.removeEventListener('abort',cancel);attempt.abort();}
  if(signal.aborted)throw signal.reason;
  hud.textContent='Could not load the opening level. '+(failure instanceof Error?failure.message:String(failure));
  await waitForRetry(hud,signal);
  refresh=true;
 }
 throw signal.reason;
}
