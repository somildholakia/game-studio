export type TimingSummary={samples:number;p95Ms:number;maxMs:number};
export type RuntimeProfile={frame:TimingSummary;simulation:TimingSummary;renderSubmit:TimingSummary};
/** A fixed-size frame window. No unbounded performance marks or samples. */
export function createRuntimeProfiler(capacity=180){
 if(!Number.isSafeInteger(capacity)||capacity<1||capacity>1024)throw Error('Invalid profiling capacity');
 const frame=new Float64Array(capacity),simulation=new Float64Array(capacity),render=new Float64Array(capacity);let size=0,next=0;
 function summary(values:Float64Array):TimingSummary{
  const sorted=Array.from(values.subarray(0,size)).sort((a,b)=>a-b);
  return {samples:size,p95Ms:size?Math.round(sorted[Math.ceil(size*.95)-1]*100)/100:0,maxMs:size?Math.round(sorted[size-1]*100)/100:0};
 }
 return {record(frameMs:number,simulationMs:number,renderSubmitMs:number){
  if(![frameMs,simulationMs,renderSubmitMs].every(n=>Number.isFinite(n)&&n>=0)||frameMs===0)return;
  frame[next]=frameMs;simulation[next]=simulationMs;render[next]=renderSubmitMs;next=(next+1)%capacity;size=Math.min(size+1,capacity);
 },snapshot():RuntimeProfile{return {frame:summary(frame),simulation:summary(simulation),renderSubmit:summary(render)};},reset(){size=next=0;}};
}

export type SustainedRuntimeProfile={activeMs:number;frame:TimingSummary;simulation:TimingSummary;renderSubmit:TimingSummary};
/** Bounded whole-window histograms, independent of the recent-frame ring.
 * The p95 is a conservative upper bound (1 ms bins, maximum for overflow). */
export function createSustainedRuntimeProfiler(){
 const limit=2000,histograms=Array.from({length:3},()=>new Float64Array(limit+2)),max=[0,0,0];let samples=0,activeMs=0;
 const summary=(index:number):TimingSummary=>{
  if(!samples)return {samples:0,p95Ms:0,maxMs:0};
  const threshold=Math.ceil(samples*.95);let count=0,p95=max[index];
  for(let i=0;i<=limit+1;i++){count+=histograms[index][i];if(count>=threshold){p95=i<=limit?i:max[index];break;}}
  return {samples,p95Ms:p95,maxMs:Math.ceil(max[index]*100)/100};
 };
 return {record(frameMs:number,simulationMs:number,renderSubmitMs:number){
  const values=[frameMs,simulationMs,renderSubmitMs];
  if(frameMs<=0||!values.every(v=>Number.isFinite(v)&&v>=0))return;
  samples++;activeMs+=frameMs;values.forEach((v,i)=>{histograms[i][Math.min(limit+1,Math.ceil(v))]++;max[i]=Math.max(max[i],v);});
 },snapshot():SustainedRuntimeProfile{return {activeMs:Math.floor(activeMs),frame:summary(0),simulation:summary(1),renderSubmit:summary(2)};},reset(){if(!samples)return;for(const h of histograms)h.fill(0);max.fill(0);samples=activeMs=0;}};
}
