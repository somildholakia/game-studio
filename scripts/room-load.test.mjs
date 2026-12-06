import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('real room load command records reproducible, redacted local capacity evidence',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'game-studio-room-load-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const path=join(dir,'report.json');
 const stdout=execFileSync(process.execPath,['scripts/room-load.mjs',path],{encoding:'utf8',timeout:60000,env:{...process.env,UNUSED_BENCHMARK_SECRET:'never-in-a-report'}});
 const report=JSON.parse(stdout),file=JSON.parse(await readFile(path,'utf8'));
 assert.deepEqual(report,file);assert.match(report.scope,/loopback/);assert.match(report.scope,/no WAN/);
 assert.equal(report.version,2);assert.equal(report.checkout.sha,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
 assert.equal(typeof report.checkout.trackedChanges,'boolean');
 assert.ok(report.environment.availableParallelism>=1);assert.equal(report.environment.platform,process.platform);
 assert.equal(report.rooms,32);assert.equal(report.clients,256);assert.equal(report.rounds,8);assert.equal(report.updates,2048);
 assert.equal(report.statusCounts['200'],report.calls-5);
 assert.deepEqual({...report.statusCounts,200:0},{200:0,400:1,403:1,404:1,409:1,429:1});
 assert.ok(report.p50Ms<=report.p95Ms&&report.p95Ms<=report.p99Ms&&report.p99Ms<=report.maxMs);
 assert.equal(report.budget.p95Ms,3000);assert.equal(report.budget.updates,2048);
 assert.ok(report.resources.cpuUserMs+report.resources.cpuSystemMs>=0);
 assert.ok(report.resources.rssStartBytes>0&&report.resources.rssEndBytes>0);
 assert.doesNotMatch(stdout,/never-in-a-report|127\.0\.0\.1|privateToken|"token"|"code"|abc-12345678-abcdef12/);
});
