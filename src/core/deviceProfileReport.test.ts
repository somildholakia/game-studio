import {describe,it,expect} from 'vitest';
import {deviceProfileFixture} from './performanceFixtures';
import {makeDeviceProfileReport,type DeviceProfileCapture} from './deviceProfileReport';

const context={capturedAt:'2026-12-02T00:00:00.000Z',browser:'Test browser',viewport:{width:1280,height:800,pixelRatio:1,maxTouchPoints:0}};
function input():DeviceProfileCapture{
 const timing={samples:18000,p95Ms:16,maxMs:25};
 return {project:deviceProfileFixture(),graphics:{renderScale:1,shadows:false,shadowSize:1024},render:{width:640,height:400,meshes:126,vertices:3000},timing:{activeMs:300000,frame:timing,simulation:timing,renderSubmit:timing}};
}
describe('device timing provenance',()=>{
 it('keeps the reference workload digest stable across rendering profiles',async()=>{
  const full=input(),compact=input();compact.project.graphics={renderScale:.5,shadows:true,shadowSize:512};compact.graphics={...compact.project.graphics};
  const a=await makeDeviceProfileReport(full,context),b=await makeDeviceProfileReport(compact,context);
  expect(a.workload).toEqual(b.workload);expect(a.workload).toMatchObject({source:'reference-v1',entities:126,mode:'solo-playtest'});
  expect(a.workload.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(b.render).toMatchObject({scale:.5,shadows:true,shadowSize:512});expect(compact.project.graphics.shadows).toBe(true);
  expect(a.fiveMinuteWindow).toBe(true);expect(b.scope).toContain('not attested');
 });
 it('recognizes altered workloads and never puts scene content in the report',async()=>{
  const reference=await makeDeviceProfileReport(input(),context),edited=input();edited.project.entities[3].position[0]+=1;edited.project.name='Do not include this title';edited.timing.activeMs=299999;
  const custom=await makeDeviceProfileReport(edited,context);
  expect(custom.workload.source).toBe('custom');expect(custom.workload.sha256).not.toEqual(reference.workload.sha256);
  expect(custom.fiveMinuteWindow).toBe(false);expect(JSON.stringify(custom)).not.toContain(edited.project.name);
  expect(JSON.stringify(custom)).not.toContain('device-fixture-');
 });
});
