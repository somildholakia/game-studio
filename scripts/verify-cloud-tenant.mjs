import {loadCloudConfig,tokenFileSupplier} from '../server/cloud-service.mjs';
import {createGcsObjectStore} from '../server/gcs-objects.mjs';
import {verifyCloudTenant} from '../server/cloud-backup-store.mjs';

try{
 if(process.argv.length<4||process.argv.length>5)throw Error('Expected configuration, tenant and optional index digest');
 const cfg=await loadCloudConfig(process.argv[2]);
 const {get}=createGcsObjectStore({bucket:cfg.bucket,accessToken:tokenFileSupplier(cfg.tokenFile)});
 const result=await verifyCloudTenant({get},process.argv[3],{expectedIndexSha:process.argv[4]});
 console.log(JSON.stringify({status:'verified-existing-copy',...result}));
}catch{
 console.error('Backup audit could not verify an existing copy. No storage writes were attempted.');
 process.exitCode=1;
}
