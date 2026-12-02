import {attachPrivateObservability,startPrivateMetrics,validateMetricsInterval} from './observability.mjs';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {createRefreshingJwtAuthenticator} from './backup-jwks.mjs';
import {loadCloudConfig} from './cloud-service.mjs';
import {createPrivateAiServer} from './ai-proxy.mjs';
export function buildAiService(config,{fetcher=(...args)=>fetch(...args)}={}){
 const identity=createRefreshingJwtAuthenticator({issuer:config.issuer,audience:config.audience,jwksUrl:config.jwksUrl,subjects:config.subjects,purpose:'ai',fetcher});
 const server=createPrivateAiServer({origin:config.origin,authenticate:identity.authenticate,fetcher});
 const metrics=attachPrivateObservability(server,'ai');
 return {identity,server,metrics};
}
async function main(){
 const config=await loadCloudConfig(process.argv[2]);
 if(!Number.isSafeInteger(config.port)||config.port<1024||config.port>65535)throw Error('Invalid private service port');
 const {server,identity,metrics}=buildAiService(config);
 const metricsInterval=validateMetricsInterval(config.metricsIntervalMs);
 if(!await identity.refresh())throw Error('Trusted signing keys unavailable');
 server.listen(config.port,'127.0.0.1');await once(server,'listening');startPrivateMetrics(server,metrics,metricsInterval);console.log('Game Studio authenticated BYOK listening on private loopback');
 const stop=()=>{server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),10000).unref();};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('Private AI startup failed; check trusted identity and origin configuration');process.exitCode=1;});
