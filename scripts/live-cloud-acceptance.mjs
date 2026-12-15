import {randomBytes} from 'node:crypto';
import {loadCloudConfig,tokenFileSupplier} from '../server/cloud-service.mjs';
import {createGcsObjectStore} from '../server/gcs-objects.mjs';
import {runCloudRecoveryDrill} from './cloud-recovery-drill.mjs';
if(process.env.GAME_STUDIO_LIVE_CLOUD!=='1'){console.error('Explicit live cloud acceptance opt-in required');process.exit(2);}
try{
 const cfg=await loadCloudConfig(process.argv[2]);
 if(!Array.isArray(cfg.buckets)||cfg.buckets.length!==3||new Set(cfg.buckets.map(x=>x.bucket)).size!==3)throw Error('Three separate provisioned buckets required');
 const [primary,secondary,replacement]=cfg.buckets.map(x=>createGcsObjectStore({bucket:x.bucket,accessToken:tokenFileSupplier(x.tokenFile)}));
 const tenant='acceptance-'+randomBytes(12).toString('hex');
 const evidence=await runCloudRecoveryDrill({primary,secondary,replacement,tenant});
 console.log(JSON.stringify({scope:'live-google-cloud-storage',status:'passed',...evidence}));
}catch{console.error('Live cloud acceptance failed; no success evidence claimed');process.exitCode=1;}
