import assert from 'node:assert/strict';
import test from 'node:test';
import {createCloudBackupStore,replicateCloudTenant,verifyCloudTenant} from '../server/cloud-backup-store.mjs';

function storage(fault){
 const values=new Map();let version=0,published=false,checks=0;
 const provider={
  async put(key,bytes,expected){
   if((values.get(key)?.version??null)!==expected)return false;
   values.set(key,{bytes:Buffer.from(bytes),version:String(++version)});
   if(key.endsWith('/index.json'))published=true;
   return true;
  },
  async get(key,max){
   const found=values.get(key);if(!found)return null;
   assert.ok(found.bytes.length<=max);
   if(published&&key.includes('/blobs/')){
    checks++;
    if(fault==='bad-payload')return {...found,bytes:Buffer.alloc(found.bytes.length,88)};
    if(fault==='index-changed'){
     const index='studio/tenant/index.json';
     const current=values.get(index);
     values.set(index,{...current,version:String(++version)});
    }
   }
   return {...found,bytes:Buffer.from(found.bytes)};
  }
 };
 return {provider,checks:()=>checks};
}

async function source(){
 const {provider}=storage();
 const cloud=createCloudBackupStore(provider);
 await cloud.append('tenant','road',0,Buffer.from('first'));
 await cloud.append('tenant','road',1,Buffer.from('second'));
 return provider;
}

test('replication certifies target bytes only after publishing and reading every revision',async()=>{
 const dest=storage();
 const result=await replicateCloudTenant(await source(),dest.provider,'tenant');
 assert.deepEqual([result.projects,result.revisions,result.bytes,dest.checks()],[1,2,11,2]);
 assert.match(result.indexSha,/^[a-f0-9]{64}$/);
 assert.equal((await createCloudBackupStore(dest.provider).read('tenant','road',2)).bytes.toString(),'second');
});

test('replication with correct preflight bytes denies certification when post-publish reads are damaged',async()=>{
 const dest=storage('bad-payload');
 await assert.rejects(replicateCloudTenant(await source(),dest.provider,'tenant'),{status:500,message:'Cloud backup integrity check failed'});
 assert.equal(dest.checks(),1);
});

test('replication denies certification if the index generation changes during post-publish verification',async()=>{
 const dest=storage('index-changed');
 await assert.rejects(replicateCloudTenant(await source(),dest.provider,'tenant'),{status:409,message:'Destination changed during replication verification'});
 assert.equal(dest.checks(),2);
});

test('the replica can be audited with a read-only adapter after the primary is unavailable',async()=>{
 const dest=storage();
 const receipt=await replicateCloudTenant(await source(),dest.provider,'tenant');
 const replica={get:dest.provider.get};
 assert.deepEqual(await verifyCloudTenant(replica,'tenant',{expectedIndexSha:receipt.indexSha}),receipt);
 await assert.rejects(verifyCloudTenant(replica,'tenant',{expectedIndexSha:'0'.repeat(64)}),{status:409});
 await assert.rejects(verifyCloudTenant(replica,'absent'),{status:404});
});

test('read-only audit rejects missing content even when the manifest digest matches',async()=>{
 const dest=storage();
 const receipt=await replicateCloudTenant(await source(),dest.provider,'tenant');
 const replica={get:(key,max)=>key.includes('/blobs/')?null:dest.provider.get(key,max)};
 await assert.rejects(verifyCloudTenant(replica,'tenant',{expectedIndexSha:receipt.indexSha}),{status:500,message:'Cloud backup integrity check failed'});
});

test('a pinned recovery restores the audited snapshot and refuses a changed source before using the destination',async()=>{
 const primary=await source(),copy=storage();
 const receipt=await verifyCloudTenant(primary,'tenant');
 assert.deepEqual(await replicateCloudTenant(primary,copy.provider,'tenant',{expectedSourceIndexSha:receipt.indexSha}),receipt);
 assert.equal((await createCloudBackupStore(copy.provider).read('tenant','road',2)).bytes.toString(),'second');
 await createCloudBackupStore(primary).append('tenant','road',2,Buffer.from('third'));
 let destinationAccess=0;
 const replacement={async get(){destinationAccess++;throw Error('unexpected get');},async put(){destinationAccess++;throw Error('unexpected put');}};
 await assert.rejects(replicateCloudTenant(primary,replacement,'tenant',{expectedSourceIndexSha:receipt.indexSha}),{status:409,message:'Source backup differs from the expected index digest'});
 await assert.rejects(replicateCloudTenant(primary,replacement,'tenant',{expectedSourceIndexSha:'incorrect'}),{status:400,message:'Invalid expected index digest'});
 assert.equal(destinationAccess,0);
});
