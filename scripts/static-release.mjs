import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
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
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,root='dist',expected,rollbackRoot,rollbackRevision]=process.argv.slice(2);
 if(mode==='verify-pair'){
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
