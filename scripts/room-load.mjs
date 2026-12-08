import {createServer} from 'node:http';
import {monitorEventLoopDelay,performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import {availableParallelism} from 'node:os';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import assert from 'node:assert/strict';
import {createRoomMiddleware,createRoomRegistry} from '../server/room-proxy.mjs';
const roomCount=32,membersPerRoom=8,rounds=8;
const fingerprint='abc-12345678-abcdef12';
const handler=createRoomMiddleware(createRoomRegistry());
const server=createServer((req,res)=>handler(req,res,()=>{res.writeHead(404);res.end();}));
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const origin='http://127.0.0.1:'+server.address().port;
const rooms=[],latency=[],statusCounts={};
function checkoutEvidence(){
 const cwd=fileURLToPath(new URL('../',import.meta.url));
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:3000}).trim();
 try{
  const sha=git('rev-parse','HEAD');
  if(/^[a-f0-9]{40}$/.test(sha))return {sha,trackedChanges:git('status','--porcelain','--untracked-files=no')!==''};
 }catch{}
 return {sha:null,trackedChanges:null};
}
let calls=0,updates=0,bytes=0;
const delayResolutionMs=20,loopDelay=monitorEventLoopDelay({resolution:delayResolutionMs});
async function call(body,expected=200,measure=false){
 const start=performance.now();
 const res=await fetch(origin+'/api/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 const raw=await res.text(),data=JSON.parse(raw);
 calls++;bytes+=Buffer.byteLength(raw);statusCounts[res.status]=(statusCounts[res.status]??0)+1;
 if(measure)latency.push(performance.now()-start);
 assert.equal(res.status,expected,JSON.stringify(data));return data;
}
const initial=(action,name,code)=>({action,name,code,fingerprint,position:[0,1,0]});
try{
 // Exercise all documented room and member slots with real HTTP clients.
 for(let i=0;i<roomCount;i++){
  const a=await call(initial('create','R'+i+'-0'));
  const members=[a,...await Promise.all(Array.from({length:membersPerRoom-1},(_,j)=>call(initial('join','R'+i+'-'+(j+1),a.code))))];
  assert.equal(new Set(members.map(m=>m.id)).size,membersPerRoom);
  assert.equal(new Set(members.map(m=>m.token)).size,membersPerRoom);
  rooms.push(members);
 }
 await call(initial('create','Over capacity'),429);
 await call(initial('join','Over capacity',rooms[0][0].code),409);
 const started=performance.now(),cpuBefore=process.cpuUsage(),loopBefore=performance.eventLoopUtilization(),rssStartBytes=process.memoryUsage.rss();
 let rssBoundaryMaxBytes=rssStartBytes,rssEndBytes=rssStartBytes,rssBoundarySamples=1;
 loopDelay.enable();
 for(let sequence=0;sequence<rounds;sequence++){
  await sleep(110);
  await Promise.all(rooms.flatMap((members,i)=>members.map(async(m,j)=>{
   const data=await call({action:'update',code:m.code,id:m.id,token:m.token,sequence,position:[sequence,j,i]},200,true);
   assert.equal(data.peers.length,membersPerRoom-1);
   const expected=new Set(members.filter(x=>x.id!==m.id).map(x=>x.id));
   assert.deepEqual(new Set(data.peers.map(x=>x.id)),expected);
   assert.ok(data.peers.every(x=>!Object.hasOwn(x,'token')&&x.name.startsWith('R'+i+'-')));
   updates++;
  })));
  rssEndBytes=process.memoryUsage.rss();
  rssBoundaryMaxBytes=Math.max(rssBoundaryMaxBytes,rssEndBytes);
  rssBoundarySamples++;
 }
 const elapsed=performance.now()-started,cpu=process.cpuUsage(cpuBefore);
 const eventLoopUtilization=Math.round(performance.eventLoopUtilization(loopBefore).utilization*10000)/10000;
 loopDelay.disable();
 const eventLoopDelaySamples=loopDelay.count;
 const eventLoopDelayP95Ms=eventLoopDelaySamples?Math.round(loopDelay.percentile(95)/10000)/100:null;
 const a=rooms[0][0],b=rooms[1][0];
 await call({action:'update',code:b.code,id:a.id,token:a.token,sequence:rounds,position:[0,1,0]},403);
 await call({action:'update',code:a.code,id:a.id,token:a.token,sequence:rounds-1,position:[0,1,0]},400);
 for(const members of rooms)await Promise.all(members.map(m=>call({action:'leave',code:m.code,id:m.id,token:m.token})));
 await call(initial('join','Expired',a.code),404);
 const replacement=await call(initial('create','Replacement'));await call({action:'leave',code:replacement.code,id:replacement.id,token:replacement.token});
 latency.sort((x,y)=>x-y);
 const percentile=q=>latency[Math.ceil(latency.length*q)-1];
 const budget={p95Ms:3000,updates:roomCount*membersPerRoom*rounds};
 assert.equal(updates,budget.updates);
 assert.ok(percentile(.95)<budget.p95Ms,'Loopback p95 exceeded the generous CI regression budget');
 const report={
  version:3,scope:'local loopback presence; no WAN or authoritative gameplay',checkout:checkoutEvidence(),node:process.version,
  environment:{platform:process.platform,arch:process.arch,availableParallelism:availableParallelism()},
  rooms:roomCount,clients:roomCount*membersPerRoom,rounds,updates,calls,responseBytes:bytes,statusCounts,
  elapsedMs:Math.round(elapsed),updatesPerSecond:Math.round(updates/elapsed*1000),
  p50Ms:Math.round(percentile(.50)),p95Ms:Math.round(percentile(.95)),p99Ms:Math.round(percentile(.99)),maxMs:Math.round(latency.at(-1)),
  resources:{cpuUserMs:Math.round(cpu.user/1000),cpuSystemMs:Math.round(cpu.system/1000),rssStartBytes,rssEndBytes,rssBoundaryMaxBytes,rssBoundarySamples,eventLoopUtilization,eventLoopDelayP95Ms,eventLoopDelaySamples,eventLoopDelayResolutionMs:delayResolutionMs},
  budget
 };
 const evidence=JSON.stringify(report,null,2);
 console.log(evidence);
 if(process.argv[2]){mkdirSync(dirname(process.argv[2]),{recursive:true});writeFileSync(process.argv[2],evidence+'\n');}
}finally{loopDelay.disable();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
