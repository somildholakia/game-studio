import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const REFERENCE_SHA='744973ec9825634759c206c24b902abcbc2b977dbaba36671ee4762713566e37';
const profiles={desktop:{scale:1,frameMs:33},compact:{scale:.5,frameMs:50}};
const measurements=['frame','simulation','renderSubmit'];
const maxBytes=16*1024;
const validNumber=(value,min=0)=>Number.isFinite(value)&&value>=min;
const positiveInteger=value=>Number.isSafeInteger(value)&&value>0;

// This verifies the reported timing fields, never the identity of the browser/device
// or that the local JSON file and measurements are authentic.
export function checkDeviceTiming(report,profile){
 if(!Object.hasOwn(profiles,profile))throw Error('Choose desktop or compact');
 const {scale,frameMs}=profiles[profile], {workload,render,timing,viewport}=report??{};
 if(report?.version!==2||!workload||!render||!timing||!viewport||
    typeof report.fiveMinuteWindow!=='boolean'||!Number.isSafeInteger(timing.activeMs)||timing.activeMs<0||
    !positiveInteger(workload.entities)||typeof workload.sha256!=='string'||!/^[a-f0-9]{64}$/.test(workload.sha256)||
    !positiveInteger(viewport.width)||!positiveInteger(viewport.height)||!validNumber(viewport.pixelRatio,Number.MIN_VALUE)||
    !positiveInteger(render.width)||!positiveInteger(render.height)||!validNumber(render.scale,Number.MIN_VALUE)||
    typeof render.shadows!=='boolean'||!positiveInteger(render.shadowSize))throw Error('Invalid version 2 device timing report');
 const {samples}=timing.frame??{};
 if(!positiveInteger(samples)||measurements.some(key=>{
  const summary=timing[key];
  return !summary||summary.samples!==samples||!validNumber(summary.p95Ms)||!validNumber(summary.maxMs)||summary.p95Ms>Math.ceil(summary.maxMs);
 })||timing.frame.maxMs===0||timing.activeMs>samples*timing.frame.maxMs||
    report.fiveMinuteWindow!==(timing.activeMs>=300000))throw Error('Inconsistent device timing window');
 const reasons=[];
 if(workload.source!=='reference-v1'||workload.sha256!==REFERENCE_SHA||workload.entities!==126||workload.mode!=='solo-playtest')
  reasons.push('not-the-pinned-reference-workload');
 if(render.scale!==scale||render.shadows||render.shadowSize!==1024)reasons.push('wrong-render-profile');
 if(!report.fiveMinuteWindow)reasons.push('under-five-active-minutes');
 const frame=timing.frame.p95Ms,simulation=timing.simulation.p95Ms;
 const complete=reasons.length===0;
 if(complete&&frame>frameMs)reasons.push('frame-p95-over-target');
 if(complete&&simulation>8)reasons.push('simulation-p95-over-target');
 return {
  profile,status:!complete?'not-comparable':reasons.length?'timing-target-not-met':'timing-target-met',
  reasons,activeMs:timing.activeMs,samples,frameP95Ms:frame,simulationP95Ms:simulation,frameTargetMs:frameMs,simulationTargetMs:8,
  scope:'Reported timing only. Exact source revision, hardware, browser, driver, memory, thermal and operator evidence are still required.'
 };
}

const validDigest=digest=>typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest);
async function reviewReport(profile,path,expectedDigest){
 const input=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);let report,reportSha256;
 try{
  if(!(await input.stat()).isFile())throw Error('Report must be a regular file');
  const bytes=Buffer.alloc(maxBytes+1);
  let length=0;
  while(length<bytes.length){
   const {bytesRead}=await input.read(bytes,length,bytes.length-length,length);
   if(!bytesRead)break;
   length+=bytesRead;
  }
  if(length>maxBytes)throw Error('Report exceeds 16 KiB');
  const body=bytes.subarray(0,length);
  reportSha256=createHash('sha256').update(body).digest('hex');
  if(expectedDigest!==undefined&&expectedDigest!==reportSha256)throw Error('Report SHA-256 mismatch');
  report=JSON.parse(body.toString('utf8'));
 }finally{await input.close();}
 return {...checkDeviceTiming(report,profile),reportSha256,expectedDigestMatched:expectedDigest!==undefined};
}
async function main(){
 const [profile,...args]=process.argv.slice(2);
 if(profile==='pair'){
  const [desktopPath,desktopDigest,compactPath,compactDigest,...extra]=args;
  if(!desktopPath||!compactPath||!validDigest(desktopDigest)||!validDigest(compactDigest)||extra.length)
   throw Error('Usage: node scripts/device-profile-preflight.mjs pair desktop.json desktop-sha256 compact.json compact-sha256');
  // Do not emit a partial receipt if either supplied input is invalid.
  const desktop=await reviewReport('desktop',desktopPath,desktopDigest);
  const compact=await reviewReport('compact',compactPath,compactDigest);
  const status=desktop.status==='timing-target-met'&&compact.status==='timing-target-met'?'both-timing-targets-met':'timing-pair-not-accepted';
  console.log(JSON.stringify({status,desktop,compact}));
  if(status!=='both-timing-targets-met')process.exitCode=1;
  return;
 }
 const [path,digestFlag,expectedDigest,...extra]=args;
 if(!Object.hasOwn(profiles,profile)||!path||extra.length||
    (digestFlag!==undefined&&(digestFlag!=='--expect-sha256'||!validDigest(expectedDigest))))
  throw Error('Usage: node scripts/device-profile-preflight.mjs desktop|compact report.json [--expect-sha256 lowercase-sha256]');
 const checked=await reviewReport(profile,path,expectedDigest);
 console.log(JSON.stringify(checked));
 if(checked.status!=='timing-target-met')process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{await main();}catch(error){console.error(error.message);process.exitCode=2;}
}
