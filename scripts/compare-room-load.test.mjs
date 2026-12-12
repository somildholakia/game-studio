import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';

const script=fileURLToPath(new URL('./compare-room-load.mjs',import.meta.url));
const fixture=()=>({
 version:3,scope:'local loopback presence; no WAN or authoritative gameplay',checkout:{sha:'a'.repeat(40),trackedChanges:false},node:'v22.0.0',
 environment:{platform:'linux',arch:'x64',availableParallelism:2},
 rooms:32,clients:256,rounds:8,updates:2048,calls:2567,statusCounts:{200:2562,400:1,403:1,404:1,409:1,429:1},
 p50Ms:27,p95Ms:48,p99Ms:64,maxMs:70,updatesPerSecond:1200,budget:{updates:2048,p95Ms:3000},
});
test('CLI reports descriptive deltas only for comparable clean room-load runs',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'room-comparison-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const first=join(dir,'baseline.json'),second=join(dir,'candidate.json');
 await writeFile(first,JSON.stringify(fixture()));
 const run=()=>spawnSync(process.execPath,[script,first,second],{encoding:'utf8',timeout:5000});
 let candidate=fixture();
 candidate.checkout.sha='b'.repeat(40);candidate.p95Ms=46;candidate.updatesPerSecond=1225;
 await writeFile(second,JSON.stringify(candidate));
 let result=run();
 assert.equal(result.status,0,result.stderr);
 const receipt=JSON.parse(result.stdout);
 assert.deepEqual(receipt.delta,{p95Ms:-2,updatesPerSecond:25});
 assert.equal(receipt.candidate.revision,'b'.repeat(40));
 assert.match(receipt.candidate.reportSha256,/^[a-f0-9]{64}$/);
 assert.match(receipt.scope,/No production capacity/);
 for(const [mutate,message] of [
  [p=>{p.environment.availableParallelism=4;},/different recorded environments/],
  [p=>{p.budget.p95Ms=2000;},/different recorded environments/],
  [p=>{p.checkout.trackedChanges=true;},/clean, revision-recorded/],
  [p=>{p.statusCounts[200]--;},/inconsistent workload/],
  [p=>{p.p99Ms=4;},/invalid reported timings/],
 ]){
  candidate=fixture();mutate(candidate);
  await writeFile(second,JSON.stringify(candidate));result=run();
  assert.equal(result.status,2);assert.equal(result.stdout,'');assert.match(result.stderr,message);
 }
 await writeFile(second,' '.repeat(32769));result=run();
 assert.equal(result.status,2);assert.match(result.stderr,/32 KiB/);
});
