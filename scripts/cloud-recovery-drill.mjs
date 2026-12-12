import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createCloudBackupStore,replicateCloudTenant} from '../server/cloud-backup-store.mjs';

/** Shared evidence drill. Only the opt-in CLI chooses real GCS adapters. */
export async function runCloudRecoveryDrill({primary,secondary,replacement,tenant,clock=()=>performance.now()}){
 if(new Set([primary,secondary,replacement]).size!==3)throw Error('Three independent recovery stores are required');
 const project='synthetic-game',source=createCloudBackupStore(primary);
 const first=Buffer.from('{"version":1,"name":"Synthetic initial"}');
 const second=Buffer.from('{"version":1,"name":"Synthetic revised"}');
 const a=await source.append(tenant,project,0,first);
 const b=await source.append(tenant,project,1,second);
 await assert.rejects(source.append(tenant,project,1,first),e=>e.status===409);
 const replicationStarted=clock();
 const copy=await replicateCloudTenant(primary,secondary,tenant);
 const recoveryStarted=clock();
 // Recover the already verified snapshot without contacting the primary.
 // A changed replica must fail before the replacement is accessed.
 const restored=await replicateCloudTenant(secondary,replacement,tenant,{expectedSourceIndexSha:copy.indexSha});
 assert.equal(restored.indexSha,copy.indexSha,'Recovered manifest must match the verified replica');
 const recovered=createCloudBackupStore(replacement);
 const restoredHead=await recovered.restore(tenant,project,1,2);
 assert.deepEqual(restoredHead,{revision:3,sha:a.sha});
 // A conditional PUT acknowledgement is not proof the new head can be reopened.
 const reader=createCloudBackupStore(replacement);
 const expected=[a,b,{revision:3,sha:a.sha}];
 assert.deepEqual(await reader.list(tenant,project),expected,'Replacement history must include the restored head');
 const verified=[];
 for(const [i,bytes] of [first,second,first].entries()){
  const record=await reader.read(tenant,project,i+1);
  assert.deepEqual({revision:record.revision,sha:record.sha},expected[i]);
  assert.deepEqual(record.bytes,bytes);verified.push(record.revision);
 }
 const finished=clock();
 const duration=(start,end)=>Math.round((end-start)*1000)/1000;
 return {tenant,copy,restored,verifiedRevisions:verified.length,timing:{
  scope:'synthetic replication and restore readback only; no provisioning, detection, traffic switch or RTO claim',
  replicationMs:duration(replicationStarted,recoveryStarted),
  recoveryThroughReadbackMs:duration(recoveryStarted,finished),
 }};

}
