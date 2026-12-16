import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyShards,collectPerformanceEvidence} from './verify-browser-shards.mjs';

function report(names,status='expected',result='passed'){
 return {errors:[],suites:[{suites:[{specs:names.map(name=>({id:name,file:'fixture.spec.ts',title:name,tests:[{projectId:'',expectedStatus:'passed',status,results:[{status:result}]}]}))}]}]};
}
const a=report(['a']),b=report(['b']);
test('requires exact disjoint execution of the complete browser suite',()=>{
 assert.deepEqual(verifyShards(report(['a','b']),[a,b],[a,b]),{total:2,counts:[1,1]});
 assert.throws(()=>verifyShards(report(['a','b','c']),[a,b],[a,b]),/Missing/);
 assert.throws(()=>verifyShards(report(['a','b']),[a,a],[a,a]),/both shards/);
 assert.throws(()=>verifyShards(report(['a','b']),[a,b],[b,a]),/differ from discovery/);
 assert.throws(()=>verifyShards(report(['a','b']),[a,b],[a,report(['b'],'skipped','skipped')]),/did not pass exactly once/);
 assert.throws(()=>verifyShards(report(['a','b']),[a,b],[a,report(['b'],'unexpected','failed')]),/did not pass exactly once/);
});

test('Firefox audit rejects retries as well as skipped expected cases',()=>{
 const retried=report(['b']);
 retried.suites[0].suites[0].specs[0].tests[0].results.unshift({status:'failed'});
 assert.throws(()=>verifyShards(report(['a','b']),[a,b],[a,retried],'Firefox'),/Firefox shard 2 execution: test did not pass exactly once/);
 const skipped=report(['b']);
 skipped.suites[0].suites[0].specs[0].tests[0].expectedStatus='skipped';
 assert.throws(()=>verifyShards(report(['a','b']),[a,skipped],[a,b],'Firefox'),/Firefox shard 2 discovery: unexpected test definition/);
});

test('Chromium CI command attests both actual reports and rejects an incomplete inventory',()=>{
 const dir=mkdtempSync(join(tmpdir(),'game-chromium-coverage-'));
 try{
  const args=[fileURLToPath(new URL('./verify-browser-shards.mjs',import.meta.url))];
  const secondFull=report(['a','b']);secondFull.stats={startTime:'different runner time',duration:123};
  const files=[report(['a','b']),secondFull,a,b,a,b].map((fixture,i)=>{
   const path=join(dir,String(i)+'.json');writeFileSync(path,JSON.stringify(fixture));return path;
  });
  const env={...process.env,GAME_STUDIO_BROWSER:'chromium'};
  assert.match(execFileSync(process.execPath,[...args,...files],{env,encoding:'utf8'}),/Chromium coverage verified: 2 unique tests/);
  assert.match(execFileSync(process.execPath,[...args,files[0],files[2],files[3],files[4],files[5]],{env,encoding:'utf8'}),/Chromium coverage verified: 2 unique tests/);
  writeFileSync(files[1],JSON.stringify(report(['a'])));
  const divergent=spawnSync(process.execPath,[...args,...files],{env,encoding:'utf8'});
  assert.notEqual(divergent.status,0);
  assert.match(divergent.stderr,/Independent full-suite discoveries differ/);
  writeFileSync(files[1],JSON.stringify(secondFull));writeFileSync(files[5],JSON.stringify(report(['a'])));
  const incomplete=spawnSync(process.execPath,[...args,...files],{env,encoding:'utf8'});
  assert.notEqual(incomplete.status,0);
  assert.match(incomplete.stderr,/Chromium shard 2: executed tests differ from discovery/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('six-report coverage writes performance evidence from executed reports only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'game-chromium-performance-'));
 try{
  const args=[fileURLToPath(new URL('./verify-browser-shards.mjs',import.meta.url))];
  const browser='chromium',revision='a'.repeat(40);
  const mesh={browser,scope:'software',desktop:{samples:30,p95Ms:10,maxMs:12},compact:{samples:30,p95Ms:20,maxMs:25}};
  const readings={samples:24,frameP95Ms:20,simulationP95Ms:2,renderSubmitP95Ms:3,workloadSha:'b'.repeat(64)};
  const runtime={browser,scope:'software',desktop:readings,compact:{...readings}};
  function execution(file,id,name,data){
   const r=report([id]),spec=r.suites[0].suites[0].specs[0];spec.file=file;
   spec.tests[0].results[0].attachments=[{name,contentType:'application/json',body:Buffer.from(JSON.stringify(data)).toString('base64')}];
   return r;
  }
  const full=report(['mesh','runtime']),listOne=report(['mesh']),listTwo=report(['runtime']);
  const runOne=execution('performance.spec.ts','mesh','mesh-performance.json',mesh);
  const runTwo=execution('runtime-profile.spec.ts','runtime','runtime-profile.json',runtime);
  const files=[full,report(['mesh','runtime']),listOne,listTwo,runOne,runTwo].map((item,index)=>{
   const file=join(dir,index+'.json');writeFileSync(file,JSON.stringify(item));return file;
  });
  const output=join(dir,'performance.json');
  const env={...process.env,GAME_STUDIO_BROWSER:browser,GAME_STUDIO_PERFORMANCE_OUTPUT:output,GITHUB_SHA:revision};
  assert.match(execFileSync(process.execPath,[...args,...files],{env,encoding:'utf8'}),/performance evidence: mesh and active-game/);
  const saved=JSON.parse(readFileSync(output,'utf8'));
  assert.deepEqual(saved.performance.mesh.data,mesh);
  assert.deepEqual(saved.performance.runtime.data,runtime);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('pins exactly two software performance reports and rejects missing or mismatched evidence',()=>{
 const browser='chromium',revision='a'.repeat(40);
 const mesh={browser,scope:'software',desktop:{samples:30,p95Ms:10,maxMs:12},compact:{samples:30,p95Ms:20,maxMs:25}};
 const runtimeReadings={samples:24,frameP95Ms:20,simulationP95Ms:2,renderSubmitP95Ms:3,workloadSha:'b'.repeat(64)};
 const runtime={browser,scope:'software',desktop:runtimeReadings,compact:{...runtimeReadings}};
 function evidence(file,name,data){
  const r=report([name]),spec=r.suites[0].suites[0].specs[0];
  spec.file=file;
  spec.tests[0].results[0].attachments=[{name,contentType:'application/json',body:Buffer.from(JSON.stringify(data)).toString('base64')}];
  return r;
 }
 const a=evidence('performance.spec.ts','mesh-performance.json',mesh);
 const b=evidence('runtime-profile.spec.ts','runtime-profile.json',runtime);
 const saved=collectPerformanceEvidence(revision,browser,[a,b]);
 assert.equal(saved.revision,revision);
 assert.equal(saved.browser,browser);
 assert.deepEqual(saved.performance.mesh.data,mesh);
 assert.match(saved.performance.runtime.sha256,/^[a-f0-9]{64}$/);
 assert.throws(()=>collectPerformanceEvidence('local',browser,[a,b]),/checkout SHA/);
 assert.throws(()=>collectPerformanceEvidence(revision,browser,[a]),/runtime-profile.json/);
 assert.throws(()=>collectPerformanceEvidence(revision,browser,[a,b,b]),/runtime-profile.json/);
 assert.throws(()=>collectPerformanceEvidence(revision,'webkit',[a,b]),/browser mismatch/);
 const bad=evidence('runtime-profile.spec.ts','runtime-profile.json',{...runtime,compact:{...runtimeReadings,workloadSha:'c'.repeat(64)}});
 assert.throws(()=>collectPerformanceEvidence(revision,browser,[a,bad]),/workload mismatch/);
});
