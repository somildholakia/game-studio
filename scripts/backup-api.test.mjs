import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createBackupStore} from '../server/backup-store.mjs';
import {createBackupAuthenticator,createBackupServer,createBackupAdmission} from '../server/backup-api.mjs';
const token=()=>randomBytes(32).toString('hex');
const credential=(token,tenant,write)=>({tokenHash:createHash('sha256').update(token).digest('hex'),tenant,write});
async function fixture(t){const root=mkdtempSync(join(tmpdir(),'studio-api-'));const a=token(),b=token(),ro=token();const authenticate=createBackupAuthenticator([credential(a,'a',true),credential(b,'b',true),credential(ro,'a',false)]);const store=createBackupStore(root);const server=createBackupServer({store,authenticate,maxBytes:128});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));rmSync(root,{recursive:true,force:true});});const url='http://127.0.0.1:'+server.address().port+'/v1/projects/game/revisions';const request=(key,method='GET',suffix='',body,head)=>fetch(url+suffix,{method,body,headers:{...(key?{Authorization:'Bearer '+key}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...(head!==undefined?{'If-Match':'"'+head+'"'}:{})}});return {request,a,b,ro};}
test('real HTTP credentials scope every revision read and write, restore and conflict',async t=>{const {request,a,b,ro}=await fixture(t);assert.equal((await request()).status,401);assert.equal((await request(token())).status,401);assert.equal((await request(a,'PUT','','{"name":"a"}',0)).status,201);assert.equal((await request(a,'PUT','','{"name":"next"}',0)).status,409);assert.equal((await request(b,'GET','/1')).status,404);assert.deepEqual(await (await request(b)).json(),{revisions:[]});assert.equal((await request(b,'PUT','','{"name":"b"}',0)).status,201);assert.equal(await (await request(a,'GET','/1')).text(),'{"name":"a"}');assert.equal(await (await request(b,'GET','/1')).text(),'{"name":"b"}');assert.equal((await request(ro,'GET','/1')).status,200);assert.equal((await request(ro,'PUT','','{}',1)).status,403);assert.equal((await request(ro,'POST','/1/restore',undefined,1)).status,403);assert.equal((await request(a,'PUT','','{"name":"next"}',1)).status,201);assert.equal((await request(a,'POST','/1/restore',undefined,2)).status,201);assert.equal(await (await request(a,'GET','/3')).text(),'{"name":"a"}');});
test('rejects missing preconditions, oversize and invalid JSON without creating revisions',async t=>{const {request,a}=await fixture(t);assert.equal((await request(a,'PUT','','{}')).status,428);assert.equal((await request(a,'PUT','','[1]',0)).status,400);assert.equal((await request(a,'PUT','','not json',0)).status,400);assert.equal((await request(a,'PUT','',JSON.stringify({x:'x'.repeat(200)}),0)).status,413);assert.deepEqual(await (await request(a)).json(),{revisions:[]});assert.equal((await request(a,'GET','?tenant=b')).status,404);});
test('rejects duplicate credential hashes',()=>{const c=credential(token(),'a',true);assert.throws(()=>createBackupAuthenticator([c,{...c,tenant:'b'}]));assert.throws(()=>createBackupAuthenticator([{...c,tenant:undefined}]));});

test('tenant admission shares capacity across identities and expires only inactive windows',()=>{
 let now=0;const admit=createBackupAdmission({clock:()=>now,windowMs:100,maxRequests:2,maxActive:1,maxTenants:2});
 const a=admit('a');assert.equal(typeof a,'function');assert.equal(admit('a'),null);
 const b=admit('b');assert.equal(typeof b,'function');assert.equal(admit('c'),null);
 a();a();const again=admit('a');assert.equal(typeof again,'function');again();assert.equal(admit('a'),null);
 now=100;const c=admit('c');assert.equal(typeof c,'function');assert.equal(admit('b'),null);
 b();const next=admit('b');assert.equal(typeof next,'function');next();c();
 assert.equal(admit('../escape'),null);
});
test('real HTTP tenant concurrency limits do not block another authenticated tenant',async t=>{
 const a=token(),a2=token(),b=token();
 const authenticate=createBackupAuthenticator([credential(a,'a',true),credential(a2,'a',false),credential(b,'b',true)]);
 let unblock,entered;const gate=new Promise(resolve=>{unblock=resolve;}),started=new Promise(resolve=>{entered=resolve;});
 const store={async list(tenant){if(tenant==='a'){entered();await gate;}return [];}};
 const admit=createBackupAdmission({maxActive:1,maxRequests:2});
 const server=createBackupServer({store,authenticate,admit});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{unblock();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port+'/v1/projects/game/revisions';
 const request=key=>fetch(url,{headers:{Authorization:'Bearer '+key}});
 const first=request(a);await started;
 try{
  assert.equal((await request(a2)).status,429);
  assert.equal((await request(b)).status,200);
 }finally{unblock();}
 assert.equal((await first).status,200);
 assert.equal((await request(a2)).status,200);
 assert.equal((await request(a)).status,429);
});
