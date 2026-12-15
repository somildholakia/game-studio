import type {Project} from '../core/project';
import type {RaceSnapshot} from './raceMatch';
import {readRaceSnapshot,readSharedRaceProject} from './raceClient';
const courseId=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
export const validMatchmakingToken=(token:string)=>token.length>0&&token.length<=8000&&/^[A-Za-z0-9._~-]+$/.test(token);
export const validMatchmakingTarget=(course:string,token:string)=>courseId.test(course)&&validMatchmakingToken(token);
export function readCourseCatalog(data:Record<string,unknown>):string[]{
 const courses=data.courses;
 if(!Array.isArray(courses)||courses.length>16||Array.from(courses).some(id=>typeof id!=='string'||!courseId.test(id))||new Set(courses).size!==courses.length)throw Error('Invalid matchmaking course list');
 return [...courses];
}
const ticketPattern=/^[a-f0-9]{48}$/,hashPattern=/^[a-f0-9]{64}$/,idPattern=/^[a-f0-9]{16}$/;
export type MatchConnection={ticket:string;course:string;id:string;projectSha:string;project:Project;snapshot:RaceSnapshot};
export type MatchResponse={phase:'queued';ticket:string;course:string}|({phase:'matched'}&MatchConnection);
export async function readMatchResponse(data:Record<string,unknown>,course:string,expectedTicket?:string,cached?:MatchConnection):Promise<MatchResponse>{
 const ticket=data.ticket;if(typeof ticket!=='string'||!ticketPattern.test(ticket)||data.course!==course||(expectedTicket&&ticket!==expectedTicket))throw Error('Invalid matchmaking ticket');
 if(data.phase==='queued'){if(cached)throw Error('Match unexpectedly returned to queue');return {phase:'queued',ticket,course};}
 if(data.phase!=='matched'||typeof data.id!=='string'||!idPattern.test(data.id)||typeof data.projectSha!=='string'||!hashPattern.test(data.projectSha))throw Error('Invalid matchmaking response');
 if(cached&&(cached.id!==data.id||cached.projectSha!==data.projectSha||cached.ticket!==ticket))throw Error('Match identity or course changed');
 let project:Project;
 if(data.project===undefined){if(!cached)throw Error('Missing canonical race project');project=cached.project;}
 else{
  if(typeof data.project!=='string'||data.project.length>256000)throw Error('Invalid canonical race project');
  const bytes=new TextEncoder().encode(data.project);const actual=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(actual!==data.projectSha)throw Error('Canonical race project integrity mismatch');
  project=cached?.project??readSharedRaceProject(data.project);
 }
 const snapshot=readRaceSnapshot(data.snapshot,project,data.id);
 if(snapshot.phase==='lobby'||(cached&&snapshot.tick<cached.snapshot.tick))throw Error('Invalid matchmaking snapshot progression');
 return {phase:'matched',ticket,course,id:data.id,projectSha:data.projectSha,project,snapshot};
}
export async function matchmakingRequest(token:string,body:object,signal:AbortSignal,fetcher:typeof fetch=fetch,timeoutMs=10000):Promise<Record<string,unknown>>{
 if(!validMatchmakingToken(token))throw Error('Invalid matchmaking access token');
 const controller=new AbortController(),abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
 const timer=setTimeout(abort,Math.max(1,Math.min(10000,timeoutMs)));
 try{
  let response:Response;
  try{response=await fetcher('/v1/matchmaking',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',keepalive:'action' in body&&body.action==='leave',body:JSON.stringify(body),signal:controller.signal});}
  catch(error){throw classifyTransportFailure(error,signal,controller.signal);}
  if(!response.ok){
   // The headers already determine whether this response is retryable or a
   // rejected identity. A deadline can abort the unread body during cleanup.
   try{await response.body?.cancel();}catch{/* Keep the authoritative HTTP outcome. */}
   throw new MatchmakingRequestError(response.status===401||response.status===403?'Matchmaking authentication failed':response.status===429?'Matchmaking request limit reached':response.status===404||response.status===410?'Course or match ticket not found':'Matchmaking request failed ('+response.status+')',[502,503,504].includes(response.status),response.status===401||response.status===403);
  }
  if(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!response.body){await response.body?.cancel();throw Error('Matchmaking requires a configured same-origin private service');}
  const reader=response.body.getReader();const parts:Uint8Array[]=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2_000_000){await reader.cancel();throw Error('Matchmaking response exceeds limit');}parts.push(value);}}catch(error){throw classifyTransportFailure(error,signal,controller.signal);}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  const data:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid matchmaking response');return data as Record<string,unknown>;
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}

export class MatchmakingRequestError extends Error{
 constructor(message:string,readonly retryable=false,readonly authRejected=false){super(message);}
}
function classifyTransportFailure(error:unknown,outer:AbortSignal,request:AbortSignal):unknown{
 if(outer.aborted)return error;
 if(request.aborted)return new MatchmakingRequestError('Matchmaking request timed out',true);
 if(error instanceof TypeError)return new MatchmakingRequestError('Matchmaking connection interrupted',true);
 return error;
}
