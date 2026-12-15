import test from 'node:test';
import {runCloudRecoveryDrill} from './cloud-recovery-drill.mjs';
import assert from 'node:assert/strict';
import {BackupError} from '../server/backup-store.mjs';
import {createCloudBackupStore,replicateCloudTenant} from '../server/cloud-backup-store.mjs';
import {createBackupServer,createBackupAuthenticator} from '../server/backup-api.mjs';
import {randomBytes,createHash} from 'node:crypto';
import {once} from 'node:events';
function objects(){
 const data=new Map();let seq=0;
 return {data,async get(key,max){const r=data.get(key);if(!r)return null;if(r.bytes.length>max)throw Error('Bound exceeded');return {bytes:Buffer.from(r.bytes),version:r.version};},async put(key,bytes,expected){const r=data.get(key);if((r?.version??null)!==expected)return false;data.set(key,{bytes:Buffer.from(bytes),version:String(++seq)});return true;}};
}
const b=value=>Buffer.from(JSON.stringify(value));
const status=n=>e=>e.status===n;
test('independent service instances share a CAS index, reject conflicting revisions and enforce tenant quotas',async()=>{
 const obj=objects(),a=createCloudBackupStore(obj,{maxProjects:2,maxVersions:3}),other=createCloudBackupStore(obj,{maxProjects:2,maxVersions:3});
 const race=await Promise.allSettled([a.append('one','game',0,b('first')),other.append('one','game',0,b('second'))]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal(race.find(r=>r.status==='rejected').reason.status,409);
 const first=await a.read('one','game',1);assert.deepEqual(await other.list('one','game'),[{revision:1,sha:first.sha}]);
 await Promise.all([a.append('one','game',1,b('edit')),other.append('one','other',0,b('different project'))]);
 assert.deepEqual(await a.restore('one','game',1,2),{revision:3,sha:first.sha});assert.deepEqual((await other.read('one','game',3)).bytes,first.bytes);
 await assert.rejects(a.append('one','game',3,b('more')),status(429));await assert.rejects(a.append('one','third',0,b('third')),status(429));
 assert.deepEqual(await a.list('two','game'),[]);await assert.rejects(a.read('two','game',1),status(404));await other.append('two','game',0,b('private'));
 assert.deepEqual((await a.read('two','game',1)).bytes,b('private'));await assert.rejects(a.list('../one','game'),status(400));
});
test('copies all verified history into an independent store and restores after primary loss',async()=>{
 const primary=objects(),secondary=objects(),replacement=objects(),a=createCloudBackupStore(primary);
 await a.append('tenant','level',0,b({name:'original'}));await a.append('tenant','level',1,b({name:'changed'}));await a.append('other','private',0,b({name:'secret'}));
 const report=await replicateCloudTenant(primary,secondary,'tenant');assert.deepEqual({projects:report.projects,revisions:report.revisions},{projects:1,revisions:2});assert.ok(report.bytes>0);
 primary.data.clear();await replicateCloudTenant(secondary,replacement,'tenant');const recovered=createCloudBackupStore(replacement);
 assert.deepEqual((await recovered.read('tenant','level',1)).bytes,b({name:'original'}));assert.deepEqual((await recovered.read('tenant','level',2)).bytes,b({name:'changed'}));assert.deepEqual(await recovered.list('other','private'),[]);
 await recovered.append('tenant','level',2,b('diverged'));await assert.rejects(replicateCloudTenant(secondary,replacement,'tenant'),status(409));
});
test('corrupted content cannot be read, restored or published to a recovery index',async()=>{
 const primary=objects(),secondary=objects(),a=createCloudBackupStore(primary);
 const r=await a.append('tenant','game',0,b('original'));const key='studio/tenant/game/blobs/'+r.sha+'.json';primary.data.get(key).bytes=b('tampered');
 await assert.rejects(a.read('tenant','game',1),status(500));await assert.rejects(a.restore('tenant','game',1,1),status(500));
 await assert.rejects(replicateCloudTenant(primary,secondary,'tenant'),status(500));assert.deepEqual(await createCloudBackupStore(secondary).list('tenant','game'),[]);
});
test('authenticated HTTP API awaits async storage and preserves tenant and revision preconditions',async t=>{
 const store=createCloudBackupStore(objects()),a=randomBytes(32).toString('hex'),btoken=randomBytes(32).toString('hex');
 const credentials=[a,btoken].map((token,i)=>({tokenHash:createHash('sha256').update(token).digest('hex'),tenant:'tenant'+i,write:true}));
 const server=createBackupServer({store,authenticate:createBackupAuthenticator(credentials)});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base='http://127.0.0.1:'+server.address().port+'/v1/projects/game/revisions';
 const request=(key,method='GET',suffix='',body,head)=>fetch(base+suffix,{method,body,headers:{Authorization:'Bearer '+key,...(body!==undefined?{'Content-Type':'application/json'}:{}),...(head!==undefined?{'If-Match':'"'+head+'"'}:{})}});
 const first=await request(a,'PUT','','{"name":"a"}',0);assert.equal(first.status,201);assert.equal((await first.json()).revision,1);assert.equal((await request(btoken,'GET','/1')).status,404);
 assert.deepEqual((await (await request(a)).json()).revisions.map(r=>r.revision),[1]);assert.equal((await request(a,'PUT','','{}',0)).status,409);
 assert.equal((await request(a,'POST','/1/restore',undefined,1)).status,201);assert.equal(await (await request(a,'GET','/2')).text(),'{"name":"a"}');
});

test('rejects missing and empty source histories rather than certifying empty recovery',async()=>{
 const source=objects(),destination=objects();
 await assert.rejects(replicateCloudTenant(source,destination,'tenant'),status(404));
 assert.equal(destination.data.size,0);
 await source.put('studio/tenant/index.json',b({version:1,projects:[]}),null);
 await assert.rejects(replicateCloudTenant(source,destination,'tenant'),status(404));assert.equal(destination.data.size,0);
});
test('reports a verified manifest digest and rejects an acknowledged but missing destination index',async()=>{
 const primary=objects(),destination=objects(),source=createCloudBackupStore(primary);
 await source.append('tenant','game',0,b({name:'original'}));
 const report=await replicateCloudTenant(primary,destination,'tenant');
 const key='studio/tenant/index.json';assert.equal(report.indexSha,createHash('sha256').update(destination.data.get(key).bytes).digest('hex'));
 const broken=objects(),put=broken.put;broken.put=async(key,bytes,expected)=>key.endsWith('/index.json')?true:put(key,bytes,expected);
 await assert.rejects(replicateCloudTenant(primary,broken,'tenant'),status(409));assert.equal(broken.data.has(key),false);
});

test('recovery evidence reopens all three revisions and does not depend on primary after failover',async()=>{
 const primary=objects(),secondary=objects(),replacement=objects(),get=primary.get;let reachedReplacement=false,elapsed=100,replacementReads=0;
 primary.get=async(...args)=>{
  assert.equal(reachedReplacement,false,'Primary must be offline during replacement recovery');
  elapsed+=5;return get(...args);
 };
 const write=replacement.put,reopen=replacement.get;
 replacement.put=async(...args)=>{reachedReplacement=true;return write(...args);};
 replacement.get=async(...args)=>{replacementReads++;elapsed+=7;return reopen(...args);};
 const report=await runCloudRecoveryDrill({primary,secondary,replacement,tenant:'safe-drill',clock:()=>elapsed});
 assert.equal(report.verifiedRevisions,3);assert.equal(report.copy.indexSha,report.restored.indexSha);
 assert.ok(report.timing.replicationMs>0);
 assert.ok(replacementReads>=3);
 assert.equal(report.timing.recoveryThroughReadbackMs,replacementReads*7);
 assert.match(report.timing.scope,/no provisioning, detection, traffic switch or RTO claim/);
});
test('recovery drill does not access replacement when the verified secondary has advanced',async()=>{
 const primary=objects(),secondary=objects(),tenant='advanced-secondary',secondaryStore=createCloudBackupStore(secondary);
 const indexKey='studio/'+tenant+'/index.json';
 let publishedIndexReads=0,advanced=false,replacementAccess=0;
 const replica={
  put:secondary.put,
  async get(key,max){
   const observed=await secondary.get(key,max);
   // Return the snapshot read by the copy's final index verification. Once
   // served, the primary-to-secondary receipt is valid but already stale.
   if(key===indexKey&&observed&&++publishedIndexReads===2){
    await secondaryStore.append(tenant,'synthetic-game',2,b({name:'New revision before failover'}));
    advanced=true;
   }
   return observed;
  }
 };
 const target=objects();
 const replacement={
  async get(...args){replacementAccess++;return target.get(...args);},
  async put(...args){replacementAccess++;return target.put(...args);}
 };
 await assert.rejects(runCloudRecoveryDrill({primary,secondary:replica,replacement,tenant}),error=>error.status===409&&/expected index digest/.test(error.message));
 assert.equal(advanced,true);
 assert.equal((await secondaryStore.list(tenant,'synthetic-game')).length,3);
 assert.equal(replacementAccess,0);
 assert.equal(target.data.size,0);
});
test('recovery evidence rejects a restored head acknowledged but never persisted',async()=>{
 const replacement=objects(),put=replacement.put;let dropped=false;
 replacement.put=async(key,bytes,expected)=>{
  if(key.endsWith('/index.json')&&JSON.parse(bytes.toString()).projects[0].revisions.length===3){dropped=true;return true;}
  return put(key,bytes,expected);
 };
 await assert.rejects(runCloudRecoveryDrill({primary:objects(),secondary:objects(),replacement,tenant:'lost-head'}),/Backup write could not be verified/);
 assert.equal(dropped,true);
});

test('reconciles a lost cloud index acknowledgement without repeating a mutation',async()=>{
 const obj=objects(),store=createCloudBackupStore(obj),put=obj.put;let indexWrites=0;
 obj.put=async(key,bytes,expected)=>{
  const result=await put(key,bytes,expected);
  if(key.endsWith('/index.json')){indexWrites++;throw new BackupError(503,'Object storage unavailable');}
  return result;
 };
 const first=await store.append('tenant','game',0,b({name:'Committed'}));
 assert.equal(indexWrites,1);assert.equal(first.revision,1);
 assert.deepEqual((await store.read('tenant','game',1)).bytes,b({name:'Committed'}));
});
test('cannot acknowledge an unobserved revision, an uncertain absent write or missing content',async()=>{
 for(const mode of ['lost-ack-no-write','false-success','lost-content']){
  const obj=objects(),store=createCloudBackupStore(obj),put=obj.put;let indexWrites=0;
  obj.put=async(key,bytes,version)=>{
   if(!key.endsWith('/index.json'))return put(key,bytes,version);
   indexWrites++;
   if(mode==='lost-ack-no-write')throw new BackupError(503,'Object storage unavailable');
   if(mode==='lost-content'){
    assert.equal(await put(key,bytes,version),true);
    for(const k of obj.data.keys())if(k.includes('/blobs/'))obj.data.delete(k);
   }
   return true;
  };
  await assert.rejects(store.append('tenant','game',0,b({name:'Unverified'})),e=>e.status===503&&e.message.includes('Refresh history'));
  assert.equal(indexWrites,1);
 }
});
test('accepts a verified committed ordinal if a second writer already advanced the head',async()=>{
 const obj=objects(),a=createCloudBackupStore(obj),bStore=createCloudBackupStore(obj),put=obj.put;
 obj.put=async(key,bytes,version)=>{
  const committed=await put(key,bytes,version);
  if(key.endsWith('/index.json')&&version===null){assert.equal(committed,true);await bStore.append('tenant','game',1,b({name:'Concurrent successor'}));}
  return committed;
 };
 const first=await a.append('tenant','game',0,b({name:'First commit'}));
 assert.equal(first.revision,1);assert.equal((await a.list('tenant','game')).length,2);
});

test('reconciling an already restored pinned snapshot is read-only and verifies every blob',async()=>{
 const source=objects(),target=objects(),writer=createCloudBackupStore(source);
 await writer.append('tenant','game',0,b('one'));await writer.append('tenant','game',1,b('two'));
 const report=await replicateCloudTenant(source,target,'tenant'),key='studio/tenant/index.json';
 const generation=target.data.get(key).version;
 let writeAttempts=0,reads=[];
 const get=target.get;
 target.get=async(...args)=>{reads.push(args[0]);return get(...args);};
 target.put=async()=>{writeAttempts++;throw Error('Recovery reconciliation may not write');};
 const options={expectedSourceIndexSha:report.indexSha};
 assert.deepEqual(await replicateCloudTenant(source,target,'tenant',options),report);
 assert.equal(writeAttempts,0);assert.equal(target.data.get(key).version,generation);
 assert.equal(reads.filter(path=>path.includes('/blobs/')).length,2);
 // A matching manifest is not sufficient evidence if a referenced blob is missing.
 const blob=[...target.data.keys()].find(path=>path.includes('/blobs/'));
 const original=target.data.get(blob);target.data.delete(blob);
 await assert.rejects(replicateCloudTenant(source,target,'tenant',options),status(500));
 assert.equal(writeAttempts,0);target.data.set(blob,original);
 // Even the same bytes aren't certification after a concurrent generation change.
 target.get=async(...args)=>{
  const result=await get(...args);
  if(args[0]===blob)target.data.get(key).version='concurrent';
  return result;
 };
 await assert.rejects(replicateCloudTenant(source,target,'tenant',options),status(409));assert.equal(writeAttempts,0);
});
