import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,lstatSync,realpathSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const manifestName='release-manifest.json';
const exactRevision=revision=>typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision);
function hash(bytes){return createHash('sha256').update(bytes).digest('hex');}
export function buildManifest(root,revision){
 if(!exactRevision(revision)&&revision!=='local')throw Error('Invalid release revision');
 const files=[];
 function walk(relative=''){
  for(const entry of readdirSync(join(root,relative),{withFileTypes:true})){
   const path=relative?relative+'/'+entry.name:entry.name;
   if(path===manifestName){if(!entry.isFile())throw Error('Invalid manifest file');continue;}
   if(entry.isDirectory())walk(path);
   else if(entry.isFile()){const bytes=readFileSync(join(root,path));files.push({path,bytes:bytes.length,sha256:hash(bytes)});}
   else throw Error('Unexpected non-regular release path: '+path);
  }
 }
 walk();files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 if(!files.some(f=>f.path==='index.html')||!files.some(f=>f.path.endsWith('.js')))throw Error('Missing editor HTML or JavaScript');
 return {format:'game-studio-static-release',version:1,revision,files};
}
export function writeManifest(root,revision){const manifest=buildManifest(root,revision);writeFileSync(join(root,manifestName),JSON.stringify(manifest,null,2)+'\n');return manifest;}
export function verifyManifest(root,expectedRevision){
 if(expectedRevision!==undefined&&!exactRevision(expectedRevision))throw Error('Expected a full release commit SHA');
 const path=join(root,manifestName);if(!lstatSync(path).isFile())throw Error('Invalid release manifest path');
 const manifest=JSON.parse(readFileSync(path,'utf8'));
 if(expectedRevision!==undefined&&manifest.revision!==expectedRevision)throw Error('Release revision mismatch: expected '+expectedRevision+', found '+manifest.revision);
 const actual=buildManifest(root,manifest.revision);
 if(JSON.stringify(manifest)!==JSON.stringify(actual))throw Error('Release contents do not match manifest');
 return actual;
}
export function verifyReleasePair(candidateRoot,candidateRevision,rollbackRoot,rollbackRevision){
 if(!candidateRoot||!rollbackRoot||!exactRevision(candidateRevision)||!exactRevision(rollbackRevision))throw Error('Provide candidate and rollback directories and a full commit SHA for each');
 if(candidateRevision===rollbackRevision)throw Error('Candidate and rollback must be different revisions');
 return {candidate:verifyManifest(candidateRoot,candidateRevision),rollback:verifyManifest(rollbackRoot,rollbackRevision)};
}
export function verifyEditorRebuild(firstRoot,rebuildRoot,revision){
 if(!firstRoot||!rebuildRoot||!exactRevision(revision))throw Error('Provide two build directories and a full commit SHA');
 if(realpathSync(firstRoot)===realpathSync(rebuildRoot))throw Error('Expected two independent build directories');
 const first=verifyManifest(firstRoot,revision),rebuild=verifyManifest(rebuildRoot,revision);
 const expected=new Map(first.files.map(file=>[file.path,file]));
 const actual=new Map(rebuild.files.map(file=>[file.path,file]));
 for(const [path,file] of expected){
  const other=actual.get(path);
  if(!other)throw Error('Rebuild is missing '+path);
  if(file.bytes!==other.bytes||file.sha256!==other.sha256)throw Error('Rebuild bytes differ for '+path);
 }
 for(const path of actual.keys())if(!expected.has(path))throw Error('Rebuild contains unexpected '+path);
 return {revision,files:first.files.length};
}
const servedTypes=new Map([
 ['.html',['text/html']],['.js',['text/javascript','application/javascript']],
 ['.css',['text/css']],['.txt',['text/plain']],['.json',['application/json']]
]);
function loopbackOrigin(value){
 let url;
 try{url=new URL(value);}catch{}
 if(!url||url.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/'||url.search||url.hash||url.username||url.password)throw Error('Expected a root loopback HTTP origin such as http://127.0.0.1:4173');
 return url.origin;
}
export async function verifyStaticDelivery(root,revision,origin){
 if(!exactRevision(revision))throw Error('Expected a full release commit SHA');
 const local=loopbackOrigin(origin),manifest=verifyManifest(root,revision);
 const entry=manifest.files.find(file=>file.path==='index.html');
 const manifestBytes=readFileSync(join(root,manifestName));
 const manifestFile={path:manifestName,bytes:manifestBytes.length,sha256:hash(manifestBytes)};
 async function verifyFile(file,path,label){
  const res=await fetch(local+path,{redirect:'manual',signal:AbortSignal.timeout(10000),headers:{'accept-encoding':'identity'}});
  if(res.status!==200){
   await res.body?.cancel();
   throw Error('HTTP '+res.status+' for '+label);
  }
  const allowed=servedTypes.get(extname(file.path).toLowerCase());
  const actual=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if(allowed&&!allowed.includes(actual)){
   await res.body?.cancel();
   throw Error('Wrong content type for '+label+': expected '+allowed.join(' or '));
  }
  const reader=res.body?.getReader(),sha=createHash('sha256');
  let total=0;
  if(reader)try{
   for(;;){
    const chunk=await reader.read();
    if(chunk.done)break;
    total+=chunk.value.length;
    if(total>file.bytes){await reader.cancel();throw Error('Content mismatch for '+label);}
    sha.update(chunk.value);
   }
  }finally{reader.releaseLock();}
  if(total!==file.bytes||sha.digest('hex')!==file.sha256)throw Error('Content mismatch for '+label);
 }
 await verifyFile(entry,'/','editor entry /');
 for(const file of manifest.files)await verifyFile(file,'/'+file.path.split('/').map(encodeURIComponent).join('/'),file.path);
 await verifyFile(manifestFile,'/'+manifestName,manifestName);
 return {revision,verifiedResponses:manifest.files.length+2};
}
export async function verifyArtifactPreview(root,revision){
 verifyManifest(root,revision);
 const {preview}=await import('vite');
 const {httpServer}=await preview({build:{outDir:resolve(root)},preview:{host:'127.0.0.1',port:0,strictPort:true,open:false}});
 try{
  const address=httpServer.address();
  if(!address||typeof address==='string'||address.address!=='127.0.0.1')throw Error('Preview did not start on loopback');
  return await verifyStaticDelivery(root,revision,'http://127.0.0.1:'+address.port);
 }finally{
  await new Promise((resolve,reject)=>httpServer.close(error=>error?reject(error):resolve()));
 }
}
export async function verifyReleasePairPreview(candidateRoot,candidateRevision,rollbackRoot,rollbackRevision){
 verifyReleasePair(candidateRoot,candidateRevision,rollbackRoot,rollbackRevision);
 const verify=async(label,root,revision)=>{
  try{return await verifyArtifactPreview(root,revision);}
  catch(error){throw Error(label+' preview failed: '+error.message,{cause:error});}
 };
 const candidate=await verify('Candidate',candidateRoot,candidateRevision);
 const rollback=await verify('Rollback',rollbackRoot,rollbackRevision);
 return {candidate,rollback};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,root='dist',expected,rollbackRoot,rollbackRevision]=process.argv.slice(2);
 if(mode==='verify-rebuild'){
  if(process.argv.length!==6)throw Error('Usage: node scripts/static-release.mjs verify-rebuild first-dir rebuild-dir expected-sha');
  const result=verifyEditorRebuild(root,expected,rollbackRoot);
  console.log('verify-rebuild: '+result.files+' identical files for '+result.revision);
 }else if(mode==='verify-http'){
  if(process.argv.length!==6)throw Error('Usage: node scripts/static-release.mjs verify-http directory expected-sha loopback-origin');
  const {revision,verifiedResponses}=await verifyStaticDelivery(root,expected,rollbackRoot);
  console.log('verify-http: '+verifiedResponses+' verified responses for '+revision);
 }else if(mode==='verify-preview'){
  if(process.argv.length!==5||!exactRevision(expected))throw Error('Usage: node scripts/static-release.mjs verify-preview directory expected-sha');
  const {revision,verifiedResponses}=await verifyArtifactPreview(root,expected);
  console.log('verify-preview: '+verifiedResponses+' verified responses for '+revision);
 }else if(mode==='verify-preview-pair'){
  if(process.argv.length!==7)throw Error('Usage: node scripts/static-release.mjs verify-preview-pair candidate-dir candidate-sha rollback-dir rollback-sha');
  const {candidate,rollback}=await verifyReleasePairPreview(root,expected,rollbackRoot,rollbackRevision);
  console.log('verify-preview-pair: candidate '+candidate.revision+' ('+candidate.verifiedResponses+' HTTP responses); rollback '+rollback.revision+' ('+rollback.verifiedResponses+' HTTP responses)');
 }else if(mode==='verify-pair'){
  if(process.argv.length!==7)throw Error('Usage: node scripts/static-release.mjs verify-pair candidate-dir candidate-sha rollback-dir rollback-sha');
  const {candidate,rollback}=verifyReleasePair(root,expected,rollbackRoot,rollbackRevision);
  console.log('verify-pair: '+candidate.revision+' ('+candidate.files.length+' files); rollback '+rollback.revision+' ('+rollback.files.length+' files)');
 }else{
  if(mode!=='write'&&mode!=='verify')throw Error('Usage: node scripts/static-release.mjs write|verify [directory] [expected SHA for verify]');
  if(process.argv.length>(mode==='write'?4:5))throw Error('Unexpected release arguments');
  const result=mode==='write'?writeManifest(root,process.env.GITHUB_SHA??'local'):verifyManifest(root,expected);
  console.log(mode+': '+result.files.length+' release files at '+result.revision);
 }
}
