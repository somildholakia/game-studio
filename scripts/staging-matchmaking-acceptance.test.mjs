import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildMatchmakingService} from '../server/matchmaking-service.mjs';
import {acceptanceFailureCode,runMatchmakingAcceptance,stagingMatchmakingTransport} from './staging-matchmaking-acceptance-lib.mjs';

test('staging acceptance uses real signed service behavior and cleans up every ticket after both pass and failure',async t=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'staging',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='fixture-race',origin='https://intentional-staging.example.test';
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const now=Math.floor(Date.now()/1000);
 function token(sub){const raw=encode({alg:'RS256',typ:'at+jwt',kid:'staging'})+'.'+encode({iss:issuer,aud:audience,sub,iat:now,exp:now+300,scope:'race:play'});return raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');}
 const object=(id,role,x)=>({id,name:id,kind:'box',role,position:[x,.75,0],rotation:[0,0,0],scale:[1,1,1],color:'#6699cc'});
 const project=JSON.stringify({version:1,name:'Staging fixture',entities:[object('spawn','player',0),object('goal','goal',12)]});
 const {server,identity,matchmaker}=buildMatchmakingService({issuer,audience,jwksUrl:issuer+'keys',subjects:[
  {sub:'a',tenant:'test-one',name:'Fixture A'},{sub:'b',tenant:'test-one',name:'Fixture B'},{sub:'c',tenant:'test-two',name:'Fixture C'}
 ],courses:[{id:'canary-shared',project},{id:'canary-private',project,tenants:['test-one']}]},{autoTick:false,fetcher:async()=>new Response(JSON.stringify({keys:[jwk]}))});
 assert.equal(await identity.refresh(),true);server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 let clientCalls=0,corruptOnce=false;
 const transport=stagingMatchmakingTransport(origin,{fetcher:async(url,init)=>{
  assert.equal(url,origin+'/v1/matchmaking');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');clientCalls++;
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/matchmaking',init);
  if(corruptOnce&&response.ok&&JSON.parse(init.body).action==='poll'){
   const actual=await response.json();corruptOnce=false;return Response.json({...actual,projectSha:'1'.repeat(64)});
  }
  return response;
 }});
 const options={request:transport,tokens:['a','b','c'].map(token),sharedCourse:'canary-shared',privateCourse:'canary-private'};
 const result=await runMatchmakingAcceptance(options);
 assert.deepEqual(result,{participants:3,tenants:2,verifiedChecks:['course-entitlements','tenant-separated-pairing','authoritative-input-acknowledgement'],releasedTickets:3});
 assert.equal(clientCalls,13);
 assert.deepEqual(matchmaker.counts(),{tickets:0,queues:0,matches:0});
 corruptOnce=true;
 await assert.rejects(runMatchmakingAcceptance(options),error=>acceptanceFailureCode(error)==='invalid-course-digest');
 assert.deepEqual(matchmaker.counts(),{tickets:0,queues:0,matches:0});
});
test('staging transport rejects incompatible origins before sending credentials',()=>{
 for(const value of ['http://localhost','https://user:pass@example.test','https://example.test/path','https://example.test/?x=1','https://example.test/#fixture']){
  assert.throws(()=>stagingMatchmakingTransport(value),e=>acceptanceFailureCode(e)==='invalid-staging-origin');
 }
});

test('the staging command fails closed before loading credentials unless explicitly opted in',()=>{
 const path=fileURLToPath(new URL('./staging-matchmaking-acceptance.mjs',import.meta.url));
 const run=spawnSync(process.execPath,[path,'/private/nonexistent-fixture.json'],{env:{...process.env,GAME_STUDIO_STAGING_MATCHMAKING:'0'},encoding:'utf8',timeout:3000});
 assert.equal(run.status,2);assert.equal(run.stdout,'');assert.match(run.stderr,/Explicit staging opt-in/);
});

test('the staging command promptly rejects non-regular config and token files',{skip:process.platform==='win32'},t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-staging-private-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const path=fileURLToPath(new URL('./staging-matchmaking-acceptance.mjs',import.meta.url));
 const fifo=join(root,'private-pipe'),config=join(root,'config.json'),a=join(root,'a.txt'),b=join(root,'b.txt');
 const origin='https://synthetic-fixture.invalid';
 assert.equal(spawnSync('mkfifo',['-m','600',fifo],{encoding:'utf8',timeout:3000}).status,0);
 writeFileSync(a,'synthetic-a',{mode:0o600});
 writeFileSync(b,'synthetic-b',{mode:0o600});
 writeFileSync(config,JSON.stringify({origin,tokenFiles:[fifo,a,b],sharedCourse:'shared',privateCourse:'private'}),{mode:0o600});
 for(const input of [fifo,config]){
  const run=spawnSync(process.execPath,[path,input],{env:{...process.env,GAME_STUDIO_STAGING_MATCHMAKING:'1',GAME_STUDIO_STAGING_MATCHMAKING_ORIGIN:origin},encoding:'utf8',timeout:3000});
  assert.equal(run.error,undefined,'Private-file preflight must not block waiting for a writer');
  assert.equal(run.status,1);assert.equal(run.stdout,'');
  assert.deepEqual(JSON.parse(run.stderr),{status:'failed',code:'unexpected-check-error'});
 }
});
