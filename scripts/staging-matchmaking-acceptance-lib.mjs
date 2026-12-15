import {createHash} from 'node:crypto';

const idPattern=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const ticketPattern=/^[a-f0-9]{48}$/,racerPattern=/^[a-f0-9]{16}$/,digestPattern=/^[a-f0-9]{64}$/;
const tokenPattern=/^[A-Za-z0-9._~-]{1,8000}$/;
const maxResponse=600000;
class AcceptanceError extends Error{
 constructor(code){super('Matchmaking staging acceptance failed');this.code=code;}
}
const check=(condition,code)=>{if(!condition)throw new AcceptanceError(code);};
export function acceptanceFailureCode(error){return error instanceof AcceptanceError?error.code:'unexpected-check-error';}
export const validAcceptanceToken=token=>typeof token==='string'&&tokenPattern.test(token);

/** Fixed-purpose adapter. Token material goes only to one configured origin, has no
 * ambient environment fallback, and cannot be redirected. */
export function stagingMatchmakingTransport(origin,{fetcher=fetch}={}){
 let url;try{url=new URL(origin);}catch{throw new AcceptanceError('invalid-staging-origin');}
 check(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash,'invalid-staging-origin');
 const endpoint=new URL('/v1/matchmaking',url.origin).href;
 return async function request(token,body){
  const response=await fetcher(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',body:JSON.stringify(body),signal:AbortSignal.timeout(2000)});
  if(!response.ok){await response.body?.cancel();return {status:response.status};}
  check(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json'&&response.body,'invalid-response');
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxResponse){await reader.cancel();throw new AcceptanceError('response-too-large');}chunks.push(value);}
  }finally{reader.releaseLock();}
  let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{throw new AcceptanceError('invalid-response');}
  check(data&&typeof data==='object'&&!Array.isArray(data),'invalid-response');
  return {status:response.status,data};
 };
}
function catalog(data){
 check(Array.isArray(data.courses)&&data.courses.length<=16&&data.courses.every(id=>typeof id==='string'&&idPattern.test(id))&&new Set(data.courses).size===data.courses.length,'invalid-catalog');
 return data.courses;
}
function racers(data,course,ticket,expected=[]){
 check(data.phase==='matched'&&data.course===course&&data.ticket===ticket&&racerPattern.test(data.id),'invalid-match');
 const s=data.snapshot,players=s?.racers;
 check(s?.phase==='running'&&s.mode==='shared'&&Number.isSafeInteger(s.tick)&&s.tick>=0&&Array.isArray(players)&&players.length===2,'invalid-snapshot');
 check(players.every(p=>p&&typeof p.id==='string'&&racerPattern.test(p.id)&&Number.isSafeInteger(p.ack)&&p.ack>=-1)&&new Set(players.map(r=>r.id)).size===2&&players.some(p=>p.id===data.id)&&expected.every(id=>players.some(p=>p.id===id)),'participant-mismatch');
 return s;
}
function verifiedDigest(data){
 check(typeof data.projectSha==='string'&&digestPattern.test(data.projectSha)&&typeof data.project==='string'&&Buffer.byteLength(data.project)<=256000,'invalid-course-data');
 check(createHash('sha256').update(data.project).digest('hex')===data.projectSha,'invalid-course-digest');
 return data.projectSha;
}
/** Small, bounded staging smoke. Use dedicated fixture courses and identities only.
 * External authorizer and real TLS are verified by the caller's selected environment. */
export async function runMatchmakingAcceptance({request,tokens,sharedCourse,privateCourse}){
 check(typeof request==='function'&&Array.isArray(tokens)&&tokens.length===3&&tokens.every(validAcceptanceToken)&&new Set(tokens).size===3,'invalid-fixture-credentials');
 check(typeof sharedCourse==='string'&&typeof privateCourse==='string'&&idPattern.test(sharedCourse)&&idPattern.test(privateCourse)&&sharedCourse!==privateCourse,'invalid-fixture-courses');
 const tickets=new Map();
 let outcome,failure;
 async function send(i,body,status=200){
  const r=await request(tokens[i],body);
  check(r?.status===status,'unexpected-http-status');
  return r.data;
 }
 async function join(i){
  const r=await send(i,{action:'join',course:sharedCourse});
  check(typeof r?.ticket==='string'&&ticketPattern.test(r.ticket),'invalid-ticket');
  tickets.set(i,r.ticket);check(r.course===sharedCourse,'invalid-match');
  return r;
 }
 try{
  for(let i=0;i<3;i++){
   const list=catalog(await send(i,{action:'courses'}));
   check(list.includes(sharedCourse)&&list.includes(privateCourse)===(i<2),'fixture-entitlement-mismatch');
  }
  // Queue the isolated test tenant first. It must not pair with either later peer.
  const isolated=await join(2);check(isolated.phase==='queued','fixture-not-isolated');
  const queued=await join(0);check(queued.phase==='queued','fixture-not-isolated');
  const second=await join(1),b=racers(second,sharedCourse,tickets.get(1));
  const sha=verifiedDigest(second);
  const first=await send(0,{action:'poll',ticket:tickets.get(0)});
  const a=racers(first,sharedCourse,tickets.get(0),[second.id]);
  check(first.id!==second.id&&b.racers.some(r=>r.id===first.id)&&verifiedDigest(first)===sha,'participant-mismatch');
  const own=a.racers.find(p=>p.id===first.id);
  check(own.ack===-1,'fixture-not-fresh');
  const reply=await send(0,{action:'input',ticket:tickets.get(0),knownProjectSha:sha,sequence:0,input:{x:0,z:0,jump:false}});
  const after=racers(reply,sharedCourse,tickets.get(0),[first.id,second.id]);
  check(reply.project===undefined&&reply.projectSha===sha&&after.tick>=a.tick&&after.racers.find(p=>p.id===first.id).ack===0,'input-not-acknowledged');
  const peer=await send(1,{action:'poll',ticket:tickets.get(1),knownProjectSha:sha});
  const observed=racers(peer,sharedCourse,tickets.get(1),[first.id,second.id]);
  check(observed.tick>=after.tick&&observed.racers.find(p=>p.id===first.id).ack===0,'peer-cannot-observe-input');
  const stillIsolated=await send(2,{action:'poll',ticket:tickets.get(2)});
  check(stillIsolated?.phase==='queued'&&stillIsolated.ticket===tickets.get(2),'fixture-not-isolated');
  outcome={participants:3,tenants:2,verifiedChecks:['course-entitlements','tenant-separated-pairing','authoritative-input-acknowledgement']};
 }catch(error){failure=error;}
 const released=await Promise.allSettled([...tickets].map(async([i,ticket])=>{
  const response=await send(i,{action:'leave',ticket});check(response?.phase==='left','ticket-cleanup-failed');
 }));
 if(released.some(result=>result.status!=='fulfilled'))throw new AcceptanceError('ticket-cleanup-failed');
 if(failure)throw failure;
 return {...outcome,releasedTickets:released.length};
}
