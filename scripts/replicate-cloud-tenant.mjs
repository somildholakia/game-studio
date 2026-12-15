import {loadCloudConfig,replicateConfiguredTenant} from '../server/cloud-service.mjs';
try{
 if(process.argv.length<4||process.argv.length>5)throw Error('Expected configuration, tenant and optional source index digest');
 const cfg=await loadCloudConfig(process.argv[2]);const result=await replicateConfiguredTenant(cfg,process.argv[3],process.argv[4]);console.log(JSON.stringify({status:'verified-copy',...result}));
}catch{console.error('Replication could not verify the copy. Check the expected source digest and inspect destination history before retrying.');process.exitCode=1;}
