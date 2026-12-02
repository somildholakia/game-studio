import {it,expect} from 'vitest';
import {entity} from '../core/project';
import {readMatchResponse,readCourseCatalog,matchmakingRequest} from './matchmakingClient';
const course='course',ticket='a'.repeat(48),id='b'.repeat(16);
const project=JSON.stringify({version:1,name:'Test course',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('box'),role:'goal',position:[4,.75,0]}]});
const projectSha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(project).buffer)),v=>v.toString(16).padStart(2,'0')).join('');
const snapshot={tick:1,mode:'shared',phase:'running',hostId:id,winnerId:null,collectedIds:[],racers:[{id,name:'A',position:[0,.75,0],ack:-1,score:0,collected:0,claimed:0,won:false,lost:false,elapsed:0,respawns:0}]};
const response={phase:'matched',course,ticket,id,project,projectSha,snapshot};
it('verifies canonical project and reuses cached course without trusting a changed identity',async()=>{
 const first=await readMatchResponse(response,course);if(first.phase!=='matched')throw Error('Expected match');
 const compact=await readMatchResponse({...response,project:undefined,snapshot:{...snapshot,tick:2}},course,ticket,first);
 expect(compact.phase).toBe('matched');if(compact.phase==='matched')expect(compact.project).toBe(first.project);
 await expect(readMatchResponse({...response,project:project+' '},course)).rejects.toThrow('integrity');
 await expect(readMatchResponse({...response,project:undefined},course)).rejects.toThrow('Missing canonical');
 await expect(readMatchResponse({...response,ticket:'c'.repeat(48)},course,ticket,first)).rejects.toThrow('ticket');
 await expect(readMatchResponse({...response,snapshot:{...snapshot,tick:0}},course,ticket,first)).rejects.toThrow('progression');
});
it('uses same-origin bearer request with no redirects or cookie credentials',async()=>{
 let called=false;
 const mock:typeof fetch=async(url,init)=>{called=true;expect(url).toBe('/v1/matchmaking');expect(init?.redirect).toBe('error');expect(init?.credentials).toBe('omit');expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token');return new Response(JSON.stringify({phase:'queued',course,ticket}),{headers:{'content-type':'application/json'}});};
 const result=await matchmakingRequest('token',{action:'join',course},new AbortController().signal,mock);expect(called).toBe(true);expect(await readMatchResponse(result,course)).toEqual({phase:'queued',course,ticket});
});

it('allows only a small leave request to survive page navigation',async()=>{
 const mock:typeof fetch=async(_url,init)=>{expect(init?.keepalive).toBe(JSON.parse(String(init?.body)).action==='leave');return new Response(JSON.stringify({phase:'left'}),{headers:{'content-type':'application/json'}});};
 for(const body of [{action:'leave',ticket},{action:'poll',ticket}])await matchmakingRequest('token',body,new AbortController().signal,mock);
});

it('reads a bounded catalog of unique valid course IDs, including no accessible courses',()=>{
 expect(readCourseCatalog({courses:['beginner','Training_1']})).toEqual(['beginner','Training_1']);
 expect(readCourseCatalog({courses:[]})).toEqual([]);
 for(const courses of [null,{},['x','x'],['../track'],[null],Array(1),Array.from({length:17},(_,i)=>String(i))]){
  expect(()=>readCourseCatalog({courses})).toThrow('Invalid matchmaking course list');
 }
});
