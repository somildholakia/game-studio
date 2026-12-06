import {describe,it,expect} from 'vitest';
import {createRuntimeProfiler,createSustainedRuntimeProfiler} from './runtimeProfile';
describe('bounded runtime profiler',()=>{
 it('keeps the most recent finite samples and computes p95 and max independently',()=>{
  const p=createRuntimeProfiler(20);for(let i=1;i<=25;i++)p.record(i,i/2,i*2);
  const s=p.snapshot();expect(s.frame).toEqual({samples:20,p95Ms:24,maxMs:25});
  expect(s.simulation.p95Ms).toBe(12);expect(s.renderSubmit.p95Ms).toBe(48);
  p.record(Infinity,1,1);p.record(1,-1,1);p.record(0,0,0);expect(p.snapshot()).toEqual(s);
  p.reset();expect(p.snapshot().frame).toEqual({samples:0,p95Ms:0,maxMs:0});p.record(1,2,3);expect(p.snapshot().simulation.maxMs).toBe(2);
 });
 it('rejects excessive capacity',()=>expect(()=>createRuntimeProfiler(100000)).toThrow());
});

describe('bounded sustained profiler',()=>{
 it('retains whole-session timing independently of the recent ring and resets on interruption',()=>{
  const p=createSustainedRuntimeProfiler();for(let i=0;i<18000;i++)p.record(17,3.2,4.1);
  const r=p.snapshot();expect(r.activeMs).toBe(306000);expect(r.frame.samples).toBe(18000);expect(r.frame.p95Ms).toBe(17);expect(r.simulation.p95Ms).toBe(4);expect(r.renderSubmit.p95Ms).toBe(5);
  p.record(Infinity,1,1);expect(p.snapshot()).toEqual(r);
  p.reset();expect(p.snapshot().activeMs).toBe(0);expect(p.snapshot().frame.samples).toBe(0);
 });
 it('does not understate outliers beyond the histogram range',()=>{
  const p=createSustainedRuntimeProfiler();p.record(2500,1,2);expect(p.snapshot().frame.p95Ms).toBe(2500);
 });
});
