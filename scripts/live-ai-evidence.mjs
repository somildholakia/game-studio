import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const fullSha=/^[a-f0-9]{40}$/;
const repo=fileURLToPath(new URL('../',import.meta.url));

/** Record what Git observes before the live evaluation, not signed provenance. */
export function liveAiCheckout({cwd=repo,env=process.env}={}){
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:3000}).trim();
 let revision=null,trackedChanges=null;
 try{
  const sha=git('rev-parse','HEAD');
  if(fullSha.test(sha)){
   const dirty=git('status','--porcelain','--untracked-files=no')!=='';
   revision=sha;trackedChanges=dirty;
  }
 }catch{}
 if(env.GITHUB_ACTIONS==='true'){
  if(!fullSha.test(env.GITHUB_SHA??'')||env.GITHUB_SHA!==revision||trackedChanges!==false)
   throw Error('Live evaluation requires the clean GitHub Actions checkout revision.');
 }
 return {revision,trackedChanges};
}
