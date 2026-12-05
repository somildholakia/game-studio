import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {BackupError} from '../server/backup-store.mjs';
import {createBackupServer} from '../server/backup-api.mjs';
import {createCloudBackupStore} from '../server/cloud-backup-store.mjs';

function untilAbort(signal){
 return new Promise((_,reject)=>{
  const abort=()=>reject(new BackupError(503,'Storage fixture canceled'));
  if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 });
}
function fixture(){
 const data=new Map();let generation=0;
 return {data,async get(key,max,_signal){
  const value=data.get(key);if(!value)return null;
  assert.ok(value.bytes.length<=max);return {bytes:Buffer.from(value.bytes),version:value.version};
 },async put(key,bytes,expected,_signal){
  if((data.get(key)?.version??null)!==expected)return false;
  data.set(key,{bytes:Buffer.from(bytes),version:String(++generation)});return true;
 }};
}
async function start(t,objects,storageTimeoutMs){
 const server=createBackupServer({store:createCloudBackupStore(objects),authenticate:()=>({tenant:'test',write:true}),maxConcurrent:1,storageTimeoutMs});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port+'/v1/projects/game/revisions';
 return (method='GET',signal)=>fetch(url,{method,signal,headers:method==='PUT'?{'If-Match':'"0"','Content-Type':'application/json'}:{},...(method==='PUT'?{body:'{"name":"Fixture"}'}:{})});
}

test('one HTTP storage deadline spans index read, blob write and pre-publication verification',async t=>{
 const objects=fixture(),get=objects.get,put=objects.put,signals=[];let shouldStall=true,indexWrites=0;
 objects.get=async(key,max,signal)=>{
  signals.push(signal);
  if(shouldStall&&key.includes('/blobs/'))await untilAbort(signal);
  return get(key,max,signal);
 };
 objects.put=async(key,bytes,version,signal)=>{
  signals.push(signal);if(key.endsWith('/index.json'))indexWrites++;
  return put(key,bytes,version,signal);
 };
 const request=await start(t,objects,400);
 const failed=await request('PUT');assert.equal(failed.status,503);await failed.json();
 assert.equal(indexWrites,0);
 assert.equal(signals.length,3);assert.ok(signals[0] instanceof AbortSignal&&signals.every(s=>s===signals[0]));assert.equal(signals[0].aborted,true);
 shouldStall=false;
 const retry=await request();assert.equal(retry.status,200);assert.deepEqual(await retry.json(),{revisions:[]});
});

test('disconnect after a committed conditional write aborts readback without repeating that write',async t=>{
 const objects=fixture(),get=objects.get,put=objects.put,committed=Promise.withResolvers(),unblocked=Promise.withResolvers();
 let keepStalled=true,indexWrites=0,getsAfterCommit=0,indexCommitted=false;
 objects.get=async(key,max,signal)=>{
  if(keepStalled&&indexCommitted)getsAfterCommit++;
  return get(key,max,signal);
 };
 objects.put=async(key,bytes,version,signal)=>{
  const result=await put(key,bytes,version,signal);
  if(key.endsWith('/index.json')){
   indexWrites++;indexCommitted=true;committed.resolve();
   try{if(keepStalled)await untilAbort(signal);}finally{unblocked.resolve(signal);}
  }
  return result;
 };
 const request=await start(t,objects,5000),controller=new AbortController();
 const response=request('PUT',controller.signal);
 await committed.promise;controller.abort();
 await assert.rejects(response,e=>e.name==='AbortError');
 assert.equal((await unblocked.promise).aborted,true);
 assert.equal(getsAfterCommit,0);assert.equal(indexWrites,1);
 keepStalled=false;
 const after=await request();assert.equal(after.status,200);
 assert.equal((await after.json()).revisions.length,1);
});
