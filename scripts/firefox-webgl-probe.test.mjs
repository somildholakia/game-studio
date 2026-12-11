import assert from 'node:assert/strict';
import test from 'node:test';
import {probeFirefox} from './firefox-webgl-probe.mjs';

test('observes separate browser modes and preserves native failure evidence without turning it into a gate',async()=>{
 const launches=[],closed=[];
 const result=await probeFirefox({launch:async options=>{
  const i=launches.push(options);
  if(i===2)throw Error('independent browser launch failure');
  return {version:()=> '159.0',newPage:async()=>({
   on:(name,report)=>{assert.equal(name,'console');report({text:()=>i===1?'WebGL creation failed: FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS':'unrelated message'});},
   evaluate:async()=>i===1?{created:false,adapter:null,messages:['Exhausted GL driver options.']}:{created:true,adapter:'Software rasterizer',messages:[]},
  }),close:async()=>closed.push(i)};
 }},{ImageOS:'ubuntu24',ImageVersion:'20261201.1',RUNNER_ARCH:'X64',GITHUB_SHA:'a'.repeat(40),LIBGL_ALWAYS_SOFTWARE:'1'});
 assert.deepEqual(result.runner,{imageOS:'ubuntu24',imageVersion:'20261201.1',architecture:'X64',revision:'a'.repeat(40)});
 assert.equal(result.softwareGL,true);
 assert.deepEqual(launches.map(o=>o.headless),[true,true,false]);
 assert.deepEqual(closed,[1,3]);
 assert.equal(result.samples[0].created,false);
 assert.match(result.samples[0].warnings.join(' '),/FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS/);
 assert.deepEqual(result.samples[0].messages,['Exhausted GL driver options.']);
 assert.match(result.samples[1].error,/independent browser launch failure/);
 assert.equal(result.samples[2].adapter,'Software rasterizer');assert.deepEqual(result.samples[2].warnings,[]);
});
