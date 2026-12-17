import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

function cases(report, label, executed) {
 if (!Array.isArray(report?.suites) || !Array.isArray(report.errors) || report.errors.length) throw Error(label+': invalid report or reporter errors');
 const found=new Map();
 function visit(suite) {
  for (const spec of suite.specs??[]) {
   for (const test of spec.tests??[]) {
    if (typeof spec.id!=='string'||typeof test.projectId!=='string'||test.expectedStatus!=='passed') throw Error(label+': unexpected test definition for '+spec.title);
    const id=JSON.stringify([spec.id,test.projectId]);
    if (found.has(id)) throw Error(label+': duplicate test '+spec.title);
    if (executed&&(test.status!=='expected'||test.results?.length!==1||test.results[0].status!=='passed')) throw Error(label+': test did not pass exactly once: '+spec.title);
    found.set(id,spec.file+' › '+spec.title);
   }
  }
  for (const nested of suite.suites??[]) visit(nested);
 }
 report.suites.forEach(visit);
 if (!found.size) throw Error(label+': no tests');
 return found;
}

function assertSameDiscovery(first, second) {
 const expected=cases(first,'unsharded discovery 1',false);
 const actual=cases(second,'unsharded discovery 2',false);
 if(expected.size!==actual.size||[...expected].some(([id,name])=>actual.get(id)!==name))
  throw Error('Independent full-suite discoveries differ');
}

export function verifyShards(full, discoveries, executed, browser = 'WebKit') {
 const expected=cases(full,'unsharded discovery',false), actual=new Map(), counts=[];
 if(discoveries.length!==2||executed.length!==2)throw Error('Expected exactly two '+browser+' shards');
 for (let i=0;i<2;i++) {
  const label=browser+' shard '+(i+1);
  const discovered=cases(discoveries[i],label+' discovery',false);
  const passed=cases(executed[i],label+' execution',true);
  if(passed.size!==discovered.size||[...discovered.keys()].some(id=>!passed.has(id)))throw Error(label+': executed tests differ from discovery');
  for(const [id,name] of passed){
   if(actual.has(id))throw Error('Test present in both shards: '+name);
   if(!expected.has(id))throw Error('Unexpected test: '+name);
   actual.set(id,name);
  }
  counts.push(passed.size);
 }
 if(actual.size!==expected.size)throw Error('Missing test(s): '+[...expected].filter(([id])=>!actual.has(id)).map(([,name])=>name).join(', '));
 return {total:expected.size,counts};
}

const performanceCases=[
 ['performance.spec.ts','mesh-performance.json','mesh'],
 ['runtime-profile.spec.ts','runtime-profile.json','runtime'],
];
const validCount=(n,min)=>Number.isInteger(n)&&n>=min;
const validTiming=n=>Number.isFinite(n)&&n>=0;
export function collectPerformanceEvidence(revision,browser,executions){
 if(!/^[a-f0-9]{40}$/.test(revision??''))throw Error('Performance evidence requires the exact checkout SHA');
 const performance={};
 for(const [file,attachment,key] of performanceCases){
  const matches=[];
  const visit=suite=>{
   for(const spec of suite.specs??[])if(spec.file===file)for(const test of spec.tests??[]){
    if(test.status!=='expected'||test.results?.length!==1||test.results[0].status!=='passed')continue;
    for(const item of test.results[0].attachments??[])if(item.name===attachment)matches.push(item);
   }
   for(const child of suite.suites??[])visit(child);
  };
  for(const report of executions)for(const suite of report.suites??[])visit(suite);
  const item=matches[0];
  if(matches.length!==1||item.contentType!=='application/json'||typeof item.body!=='string'||item.body.length>8192)
   throw Error('Expected one inline performance attachment: '+attachment);
  const bytes=Buffer.from(item.body,'base64');
  if(bytes.toString('base64')!==item.body)throw Error('Invalid performance attachment encoding: '+attachment);
  const data=JSON.parse(bytes.toString('utf8'));
  if(data?.browser!==browser||typeof data.scope!=='string')throw Error('Performance evidence browser mismatch: '+attachment);
  for(const name of ['desktop','compact']){
   const readings=data[name];
   const metrics=key==='mesh'?['p95Ms','maxMs']:['frameP95Ms','simulationP95Ms','renderSubmitP95Ms'];
   if(!validCount(readings?.samples,key==='mesh'?30:24)||!metrics.every(m=>validTiming(readings[m])))throw Error('Incomplete '+name+' performance evidence: '+attachment);
  }
  if(key==='runtime'&&(!/^[a-f0-9]{64}$/.test(data.desktop.workloadSha??'')||data.desktop.workloadSha!==data.compact.workloadSha))
   throw Error('Reference workload mismatch in runtime performance evidence');
  performance[key]={attachment,sha256:createHash('sha256').update(bytes).digest('hex'),data};
 }
 return {version:1,revision,browser,scope:'Software-rendered browser CI only; not physical-device or GPU acceptance.',performance};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const paths=process.argv.slice(2);
 if(paths.length!==5&&paths.length!==6)throw Error('Usage: verify-browser-shards.mjs full-list [full-list-2] shard1-list shard2-list shard1-results shard2-results');
 const reports=paths.map(file=>JSON.parse(readFileSync(file,'utf8')));
 const requested=process.env.GAME_STUDIO_BROWSER??'webkit';
 const browser=new Map([['chromium','Chromium'],['firefox','Firefox'],['webkit','WebKit']]).get(requested);
 if(!browser)throw Error('Unknown browser: '+requested);
 const hasIndependentFull=reports.length===6;
 if(hasIndependentFull)assertSameDiscovery(reports[0],reports[1]);
 const executionReports=reports.slice(hasIndependentFull?4:3);
 const {total,counts}=verifyShards(reports[0],reports.slice(hasIndependentFull?2:1,hasIndependentFull?4:3),executionReports,browser);
 const performancePath=process.env.GAME_STUDIO_PERFORMANCE_OUTPUT;
 if(performancePath){
  const evidence=collectPerformanceEvidence(process.env.GITHUB_SHA,requested,executionReports);
  writeFileSync(performancePath,JSON.stringify(evidence,null,2)+'\n');
  console.log(browser+' performance evidence: mesh and active-game desktop/compact measurements pinned to '+evidence.revision+'.');
 }
 console.log(`${browser} coverage verified: ${total} unique tests passed across required file shards (${counts.join(' + ')}), no skips or duplicates.`);
}
