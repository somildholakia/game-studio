import {useEffect,useRef,useState} from 'react';
import type {RaceProps} from './RacePanel';
import {matchmakingRequest,readMatchResponse,readCourseCatalog,validMatchmakingToken,validMatchmakingTarget,type MatchConnection} from '../runtime/matchmakingClient';
import type {RaceSnapshot} from '../runtime/raceMatch';
export function AuthenticatedRacePanel(props:RaceProps){
 const [course,setCourse]=useState('course'),[token,setToken]=useState(''),[active,setActive]=useState(false),[snapshot,setSnapshot]=useState<RaceSnapshot|null>(null),[self,setSelf]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [courses,setCourses]=useState<string[]|null>(null),[loadingCourses,setLoadingCourses]=useState(false);
 const courseRequest=useRef<AbortController|null>(null);
 const callbacks=useRef(props);callbacks.current=props;
 function discardCourses(){courseRequest.current?.abort();courseRequest.current=null;setLoadingCourses(false);setCourses(null);}
 function clearCredentials(){
  discardCourses();setCourse('course');setActive(false);setToken('');setSnapshot(null);setSelf('');setStatus('');setError('');
 }
 async function findCourses(){
  if(courseRequest.current||!validMatchmakingToken(token))return;
  const request=new AbortController();courseRequest.current=request;setLoadingCourses(true);setError('');
  try{
   const choices=readCourseCatalog(await matchmakingRequest(token,{action:'courses'},request.signal));
   if(courseRequest.current!==request)return;
   setCourses(choices);setCourse(previous=>choices.includes(previous)?previous:choices[0]??'');
  }catch(error){
   if(courseRequest.current===request){setCourses(null);setError(String(error));}
  }finally{
   if(courseRequest.current===request){courseRequest.current=null;setLoadingCourses(false);}
  }
 }
 useEffect(()=>{
  window.addEventListener('pagehide',clearCredentials);
  return()=>{window.removeEventListener('pagehide',clearCredentials);courseRequest.current?.abort();courseRequest.current=null;};
 },[]);
 useEffect(()=>{
  if(!active)return;
  const controller=new AbortController();let alive=true,connected=false,ticket:string|undefined,cache:MatchConnection|undefined,timer:ReturnType<typeof setTimeout>|undefined,sequence=0;
  const leave=()=>{if(ticket){const previous=ticket;ticket=undefined;void matchmakingRequest(token,{action:'leave',ticket:previous},new AbortController().signal).catch(()=>{});}};
  const disconnect=()=>{if(connected){connected=false;callbacks.current.onDisconnect();}};
  const stop=()=>{alive=false;controller.abort();clearTimeout(timer);leave();disconnect();};
  // A page can be frozen and later restored from the back/forward cache without
  // unmounting React. Do not retain credentials or a dead authoritative session.
  const unload=stop;
  async function update(){
   try{
    const input=callbacks.current.getInput();
    const body=!ticket?{action:'join',course}:cache?.snapshot.phase==='running'?{action:'input',ticket,sequence:sequence++,input:{x:input.x,z:input.z,jump:!!input.jump},knownProjectSha:cache.projectSha}:{action:'poll',ticket,...(cache?{knownProjectSha:cache.projectSha}:{})};
    const raw=await matchmakingRequest(token,body,controller.signal);
    const next=await readMatchResponse(raw,course,ticket,cache);
    if(!alive)return;ticket=next.ticket;
    if(next.phase==='queued')setStatus('Waiting for an authenticated opponent');
    else{
     if(!connected){callbacks.current.onConnect(next.project,next.snapshot,next.id);connected=true;setSelf(next.id);sequence=next.snapshot.racers.find(r=>r.id===next.id)!.ack+1;}
     else callbacks.current.onSnapshot(next.snapshot,next.id);
     cache=next;setSnapshot(next.snapshot);setStatus(next.snapshot.phase==='finished'?'Race finished: '+(next.snapshot.winnerId===next.id?'You won':next.snapshot.racers.find(r=>r.id===next.snapshot.winnerId)?.name??'A departed racer'):'Authenticated race running');
    }
    timer=setTimeout(update,cache?100:500);
   }catch(e){if(alive){setError(String(e));setStatus('');setActive(false);}}
  }
  setStatus('Joining matchmaking');void update();window.addEventListener('pagehide',unload);
  return()=>{window.removeEventListener('pagehide',unload);stop();};
 },[active,course,token]);
 return <fieldset><legend>Authenticated matchmaking</legend><p className="hint">Join an operator-approved static course using a short-lived race access token. The private same-origin service pairs users in the same tenant. Your authored project is unchanged.</p>
 <label>Matchmaking access token<input type="password" autoComplete="off" maxLength={8000} value={token} disabled={active} onChange={e=>{discardCourses();setError('');setToken(e.target.value);if(courses!==null)setCourse('course');}}/></label>
 <button disabled={active||loadingCourses||!validMatchmakingToken(token)} onClick={()=>void findCourses()}>{loadingCourses?'Finding race courses…':'Find race courses'}</button>
 {courses===null?<label>Matchmaking course ID<input value={course} maxLength={64} disabled={active||loadingCourses} onChange={e=>setCourse(e.target.value)}/></label>:courses.length>0?<label>Available race courses<select value={course} disabled={active||loadingCourses} onChange={e=>setCourse(e.target.value)}>{courses.map(id=><option key={id} value={id}>{id}</option>)}</select></label>:<p role="status">No race courses are available for this account.</p>}
 {!active?<button disabled={loadingCourses||!validMatchmakingTarget(course,token)} onClick={()=>{setError('');setSnapshot(null);setSelf('');setActive(true);}}>Join authenticated race</button>:<button onClick={()=>{setActive(false);setSnapshot(null);setSelf('');setStatus('');}}>Leave authenticated race</button>}
 <button onClick={clearCredentials}>Clear matchmaking credentials</button>
 {status&&<p role="status">{status}</p>}{active&&snapshot&&<><ul>{snapshot.racers.map(r=><li key={r.id}>{r.name}{r.id===self?' (you)':''} · gems claimed: {r.claimed}</li>)}</ul><button onClick={()=>callbacks.current.focus()}>Focus race viewport</button></>}
 {error&&<p role="alert">{error}</p>}</fieldset>;
}
