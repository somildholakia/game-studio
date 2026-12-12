import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {buildMatchmakingService} from '../server/matchmaking-service.mjs';
test('built matchmaking service loads pinned keys and pairs signed users over HTTP',async t=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'current',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='studio-race',jwksUrl=issuer+'keys';
 const object=(id,role,position)=>({id,name:id,kind:'box',role,position,rotation:[0,0,0],scale:[1,1,1],color:'#6688bb'});
 const project=JSON.stringify({version:1,name:'Course',entities:[object('player','player',[0,.75,0]),object('goal','goal',[8,.75,0])]});
 const {server,identity}=buildMatchmakingService({issuer,audience,jwksUrl,subjects:[{sub:'a',tenant:'one',name:'A'},{sub:'b',tenant:'one',name:'B'},{sub:'c',tenant:'two',name:'C'}],courses:[{id:'course',project},{id:'training',project,tenants:['one']}]},{autoTick:false,fetcher:async(url,opts)=>{assert.equal(url,jwksUrl);assert.equal(opts.redirect,'error');return new Response(JSON.stringify({keys:[jwk]}));}});
 assert.equal(await identity.refresh(),true);server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 function token(sub){const now=Math.floor(Date.now()/1000),raw=encode({alg:'RS256',typ:'at+jwt',kid:'current'})+'.'+encode({iss:issuer,aud:audience,sub,iat:now,exp:now+300,scope:'race:play'});return 'Bearer '+raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');}
 const request=async (sub,body,expected=200)=>{const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/matchmaking',{method:'POST',headers:{...(sub?{Authorization:token(sub)}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,expected);assert.equal(response.headers.get('cache-control'),'no-store');return response.json();};
 assert.deepEqual(await request('a',{action:'courses'}),{courses:['course','training']});
 assert.deepEqual(await request('c',{action:'courses'}),{courses:['course']});
 await request(null,{action:'courses'},401);
 await request('c',{action:'courses',tenant:'one'},400);
 const unavailable=await request('c',{action:'join',course:'training'},404);
 assert.deepEqual(unavailable,await request('c',{action:'join',course:'missing'},404));
 assert.deepEqual(unavailable,{error:'Course not found'});
 const join={action:'join',course:'training'};
 assert.equal((await request('a',join)).phase,'queued');const b=await request('b',join);
 assert.equal(b.phase,'matched');assert.equal(b.snapshot.phase,'running');assert.equal(b.snapshot.racers.length,2);assert.equal((await request('a',join)).snapshot.racers.length,2);
 assert.equal((await request('c',{action:'join',course:'course'})).phase,'queued');
});

test('compiled authenticated service isolates 32 clients across 16 concurrent authoritative matches',async t=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'load',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='studio-race',jwksUrl=issuer+'keys';
 const subjects=Array.from({length:32},(_,i)=>({sub:'user'+i,tenant:'tenant'+Math.floor(i/8),name:'Racer'+i}));
 const object=(id,role,position)=>({id,name:id,kind:'box',role,position,rotation:[0,0,0],scale:[1,1,1],color:'#6688bb'});
 const project=JSON.stringify({version:1,name:'Load course',entities:[object('player','player',[0,.75,0]),object('goal','goal',[80,.75,0])]});
 let time=0;const {server,identity,matchmaker}=buildMatchmakingService({issuer,audience,jwksUrl,subjects,courses:[{id:'course',project}]},{autoTick:false,now:()=>time,fetcher:async()=>new Response(JSON.stringify({keys:[jwk]}))});
 assert.equal(await identity.refresh(),true);server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),iat=Math.floor(Date.now()/1000);
 const tokens=subjects.map(({sub})=>{const raw=encode({alg:'RS256',typ:'at+jwt',kid:'load'})+'.'+encode({iss:issuer,aud:audience,sub,iat,exp:iat+300,scope:'race:play'});return 'Bearer '+raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');});
 const url='http://127.0.0.1:'+server.address().port+'/v1/matchmaking',latencies=[];let requestCount=0;
 async function request(i,body,expected=200){const start=performance.now();const response=await fetch(url,{method:'POST',headers:{Authorization:tokens[i],'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();latencies.push(performance.now()-start);requestCount++;assert.equal(response.status,expected);return data;}
 async function batch(fn){const values=[];for(let i=0;i<32;i+=8)values.push(...await Promise.all(Array.from({length:8},(_,j)=>fn(i+j))));return values;}
 const joined=await batch(i=>request(i,{action:'join',course:'course'}));
 assert.deepEqual(matchmaker.counts(),{tickets:32,matches:16,queues:0});
 const initial=await batch(i=>request(i,{action:'poll',ticket:joined[i].ticket}));
 const racerIds=new Set(initial.map(r=>r.id));assert.equal(racerIds.size,32);
 for(let i=0;i<32;i++){const r=initial[i];assert.equal(r.phase,'matched');assert.equal(r.snapshot.racers.length,2);assert.ok(r.snapshot.racers.some(p=>p.id===r.id));for(const p of r.snapshot.racers)assert.ok(subjects.filter(s=>s.tenant===subjects[i].tenant).some(s=>s.name===p.name));}
 await request(0,{action:'poll',ticket:joined[8].ticket},404);
 for(let sequence=0;sequence<8;sequence++){
  const responses=await batch(i=>request(i,{action:'input',ticket:joined[i].ticket,sequence,input:{x:1,z:0,jump:false},knownProjectSha:initial[i].projectSha}));
  for(const r of responses)assert.equal(r.project,undefined);
  time+=1000/15;matchmaker.pump();
 }
 const final=await batch(i=>request(i,{action:'poll',ticket:joined[i].ticket,knownProjectSha:initial[i].projectSha}));
 for(let i=0;i<32;i++){const r=final[i];assert.equal(r.project,undefined);assert.ok(r.snapshot.tick>=30);assert.ok(r.snapshot.racers.find(p=>p.id===r.id).position[0]>0);assert.equal(r.snapshot.racers.find(p=>p.id===r.id).ack,7);}
 await batch(i=>request(i,{action:'leave',ticket:joined[i].ticket}));assert.deepEqual(matchmaker.counts(),{tickets:0,matches:0,queues:0});
 latencies.sort((a,b)=>a-b);t.diagnostic(JSON.stringify({scope:'signed-loopback-32-clients-16-matches',requests:requestCount,p95Ms:Math.round(latencies[Math.ceil(latencies.length*.95)-1]*100)/100}));
});
