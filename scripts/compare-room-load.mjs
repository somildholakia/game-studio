import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open} from 'node:fs/promises';

const limit=32*1024;
const scope='local loopback presence; no WAN or authoritative gameplay';
const positiveInt=value=>Number.isSafeInteger(value)&&value>0;
const nonNegativeInt=value=>Number.isSafeInteger(value)&&value>=0;
const sha=/^[a-f0-9]{40}$/;

async function readReport(path,label){
 const file=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);
 let bytes;
 try{
  const stat=await file.stat();
  if(!stat.isFile()||stat.size>limit)throw Error(label+' must be a regular report file up to 32 KiB');
  const buffer=Buffer.alloc(limit+1);
  let length=0;
  for(;length<=limit;){
   const {bytesRead}=await file.read(buffer,length,buffer.length-length,length);
   if(!bytesRead)break;
   length+=bytesRead;
  }
  if(length>limit)throw Error(label+' exceeds 32 KiB');
  bytes=buffer.subarray(0,length);
 }finally{await file.close();}
 let report;
 try{report=JSON.parse(bytes.toString('utf8'));}
 catch{throw Error(label+' is not valid JSON');}
 if(report?.version!==3||report.scope!==scope||typeof report.checkout?.sha!=='string'||
    !sha.test(report.checkout.sha)||report.checkout.trackedChanges!==false)
  throw Error(label+' needs a clean, revision-recorded version 3 loopback run');
 const {environment,node,rooms,clients,rounds,updates,calls,statusCounts,budget}=report;
 const expectedUpdates=clients*rounds,expectedSuccess=clients*2+expectedUpdates+2;
 if(typeof node!=='string'||!/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(node)||!environment||
    typeof environment.platform!=='string'||!environment.platform||typeof environment.arch!=='string'||!environment.arch||
    !positiveInt(environment.availableParallelism)||![rooms,clients,rounds,expectedUpdates,expectedSuccess,calls].every(positiveInt)||
    clients%rooms!==0||updates!==expectedUpdates||budget?.updates!==expectedUpdates||!positiveInt(budget.p95Ms)||
    calls!==expectedSuccess+5||Object.keys(statusCounts??{}).length!==6||
    statusCounts?.['200']!==expectedSuccess||!['400','403','404','409','429'].every(code=>statusCounts?.[code]===1))
  throw Error(label+' has inconsistent workload, budget, environment or response counts');
 const {p50Ms,p95Ms,p99Ms,maxMs,updatesPerSecond}=report;
 if(![p50Ms,p95Ms,p99Ms,maxMs].every(nonNegativeInt)||p50Ms>p95Ms||p95Ms>p99Ms||p99Ms>maxMs||
    p95Ms>budget.p95Ms||!positiveInt(updatesPerSecond))
  throw Error(label+' has invalid reported timings');
 return {report,digest:createHash('sha256').update(bytes).digest('hex'),
  signature:JSON.stringify([node,environment.platform,environment.arch,environment.availableParallelism,rooms,clients,rounds,updates,budget.p95Ms])};
}

try{
 const [baselinePath,candidatePath,...extra]=process.argv.slice(2);
 if(!baselinePath||!candidatePath||extra.length)throw Error('Usage: node scripts/compare-room-load.mjs baseline.json candidate.json');
 const baseline=await readReport(baselinePath,'Baseline');
 const candidate=await readReport(candidatePath,'Candidate');
 if(baseline.signature!==candidate.signature)throw Error('Loopback reports use different recorded environments, workloads or budgets');
 const profile=input=>({revision:input.report.checkout.sha,reportSha256:input.digest,p95Ms:input.report.p95Ms,updatesPerSecond:input.report.updatesPerSecond});
 console.log(JSON.stringify({
  scope:'Descriptive comparison only; local loopback presence. No production capacity, WAN, or hardware equivalence claim.',
  baseline:profile(baseline),candidate:profile(candidate),
  delta:{p95Ms:candidate.report.p95Ms-baseline.report.p95Ms,updatesPerSecond:candidate.report.updatesPerSecond-baseline.report.updatesPerSecond}
 }));
}catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=2;}
