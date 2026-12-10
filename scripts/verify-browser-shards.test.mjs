import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyShards} from './verify-browser-shards.mjs';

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
