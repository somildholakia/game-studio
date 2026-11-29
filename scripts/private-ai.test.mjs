import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {createPrivateAiServer} from '../server/ai-proxy.mjs';
import {createJwtBackupAuthenticator} from '../server/backup-jwt.mjs';
import {createBackupAdmission} from '../server/backup-api.mjs';
test('signed private BYOK isolates tenant admission and requires user-owned provider credentials',async t=>{
 const origin='https://studio.example.test',issuer='https://identity.example.test/',audience='studio-ai';
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const jwks={keys:[{...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'}]};
 const auth=createJwtBackupAuthenticator({issuer,audience,jwks,subjects:[{sub:'a',tenant:'red'},{sub:'b',tenant:'red'},{sub:'c',tenant:'blue'}],purpose:'ai'});
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 function token(sub,scope='ai:plan'){const now=Math.floor(Date.now()/1000),raw=encode({alg:'RS256',typ:'at+jwt',kid:'test'})+'.'+encode({iss:issuer,aud:audience,sub,iat:now,exp:now+600,scope});return raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');}
 const plan='{"version":1,"summary":"Fixture","commands":[]}';let calls=0;
 const fetcher=async(url,options)=>{calls++;assert.equal(url,'https://api.openai.com/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer synthetic-byok');assert.equal(options.redirect,'error');return new Response(JSON.stringify({choices:[{message:{content:plan}}]}));};
 const original=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='must-not-use';
 t.after(()=>{if(original===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=original;});
 const server=createPrivateAiServer({origin,authenticate:auth,fetcher,admit:createBackupAdmission({maxRequests:2,maxActive:1})});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port+'/v1/ai/plan';
 const body={provider:'openai',model:'fixture',apiKey:'synthetic-byok',context:'schema',task:'Create a game'};
 const request=(credential,input=body,source=origin)=>fetch(url,{method:'POST',headers:{Origin:source,'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify(input)});
 assert.equal((await request(null)).status,401);
 assert.equal((await request(token('a','backup:read race:play'))).status,401);
 assert.equal((await request(token('a'),body,'https://untrusted.example')).status,403);
 assert.equal((await request(token('a'),{...body,apiKey:undefined})).status,400);assert.equal(calls,0);
 const first=await request(token('b'));assert.equal(first.status,200);assert.deepEqual(await first.json(),{plan});
 assert.equal((await request(token('a'))).status,429);
 const second=await request(token('c'));assert.equal(second.status,200);assert.deepEqual(await second.json(),{plan});assert.equal(calls,2);
});

import {createUpstreamBudget} from '../server/local-policy.mjs';
test('private BYOK releases admission after stalled fetch and response stream, rejects late data',async t=>{
 const origin='https://studio.example.test';let calls=0,late,firstSignal,cancelled=false;
 const server=createPrivateAiServer({origin,authenticate:async()=>({tenant:'red',subject:'a'}),providerTimeoutMs:50,budget:createUpstreamBudget({maxConcurrent:1,maxStarts:8,windowMs:60000}),admit:createBackupAdmission({maxRequests:8,maxActive:1}),maxConcurrent:1,fetcher:async(url,options)=>{
  calls++;if(calls===1){firstSignal=options.signal;return new Promise(resolve=>{late=resolve;});}
  if(calls===2)return new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{'));},cancel(){cancelled=true;}}));
  return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port+'/v1/ai/plan';
 const request=()=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer synthetic'},body:JSON.stringify({provider:'openai',model:'fixture',apiKey:'synthetic',context:'schema',task:'Build'})});
 const first=await request();assert.equal(first.status,502);await first.json();assert.equal(firstSignal.aborted,true);
 late(new Response(JSON.stringify({choices:[{message:{content:'late'}}]})));
 const second=await request();assert.equal(second.status,502);await second.json();assert.equal(cancelled,true);
 const third=await request();assert.equal(third.status,200);assert.deepEqual(await third.json(),{plan:'{}'});assert.equal(calls,3);
});
