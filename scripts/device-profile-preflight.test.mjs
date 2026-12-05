import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDeviceTiming} from './device-profile-preflight.mjs';
const workload={source:'reference-v1',mode:'solo-playtest',entities:126,sha256:'744973ec9825634759c206c24b902abcbc2b977dbaba36671ee4762713566e37'};
const report=(scale=1,frame=33,simulation=8)=>({
 version:2,fiveMinuteWindow:true,workload:{...workload},viewport:{width:1280,height:800,pixelRatio:1},
 render:{width:1280,height:800,scale,shadows:false,shadowSize:1024},timing:{activeMs:300000,
  frame:{samples:12000,p95Ms:frame,maxMs:75},simulation:{samples:12000,p95Ms:simulation,maxMs:12.5},
  renderSubmit:{samples:12000,p95Ms:2,maxMs:1.75}}
});
test('apply the documented inclusive timing targets without claiming physical acceptance',()=>{
 const desktop=checkDeviceTiming(report(),'desktop');
 assert.equal(desktop.status,'timing-target-met');assert.match(desktop.scope,/hardware.*still required/);
 assert.equal(checkDeviceTiming(report(.5,50),'compact').status,'timing-target-met');
 assert.deepEqual(checkDeviceTiming(report(1,34,9),'desktop').reasons,['frame-p95-over-target','simulation-p95-over-target']);
 assert.equal(checkDeviceTiming(report(.5,51),'compact').status,'timing-target-not-met');
});
test('decline short windows, altered reference digests and other render profiles',()=>{
 const short=report(.5);short.timing.activeMs=299999;short.fiveMinuteWindow=false;
 assert.deepEqual(checkDeviceTiming(short,'compact').reasons,['under-five-active-minutes']);
 assert.equal(checkDeviceTiming(report(),'compact').status,'not-comparable');
 const fake=report();fake.workload.sha256='a'.repeat(64);fake.render.shadows=true;
 assert.deepEqual(checkDeviceTiming(fake,'desktop').reasons,['not-the-pinned-reference-workload','wrong-render-profile']);
});
test('reject incorrect claims, malformed timing arrays and non-finite values',()=>{
 const invalid=report();invalid.timing.activeMs=100;
 assert.throws(()=>checkDeviceTiming(invalid,'desktop'),/Inconsistent/);
 invalid.timing.activeMs=300000;invalid.timing.simulation.samples--;
 assert.throws(()=>checkDeviceTiming(invalid,'desktop'),/Inconsistent/);
 assert.throws(()=>checkDeviceTiming(report(1,Infinity),'desktop'),/Inconsistent/);
 assert.throws(()=>checkDeviceTiming(report(),'toString'),/Choose/);
 assert.throws(()=>checkDeviceTiming({version:1},'desktop'),/Invalid version/);
});

test('CLI distinguishes accepted timing, unmet targets and malformed or oversized files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'device-profile-preflight-'));
 const input=join(dir,'report.json');
 const script=fileURLToPath(new URL('./device-profile-preflight.mjs',import.meta.url));
 const run=(profile='desktop')=>spawnSync(process.execPath,[script,profile,input],{encoding:'utf8'});
 try{
  await writeFile(input,JSON.stringify(report()));let result=run();
  assert.equal(result.status,0);assert.equal(JSON.parse(result.stdout).status,'timing-target-met');
  result=run('compact');assert.equal(result.status,1);assert.equal(JSON.parse(result.stdout).status,'not-comparable');
  await writeFile(input,' '.repeat(16*1024+1));result=run();
  assert.equal(result.status,2);assert.match(result.stderr,/exceeds 16 KiB/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
