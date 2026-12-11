import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function cases(report, label, executed) {
 if (!Array.isArray(report?.suites) || !Array.isArray(report.errors) || report.errors.length) throw Error(label+': invalid report or reporter errors');
 const found=new Map();
 function visit(suite) {
  for (const spec of suite.specs??[]) {
   for (const test of spec.tests??[]) {
    if (typeof spec.id!=='string'||typeof test.projectId!=='string'||test.expectedStatus!=='passed') throw Error(label+': unexpected test definition for '+spec.title);
    const id=JSON.stringify([spec.id,test.projectId]);
    if (found.has(id)) throw Error(label+': duplicate test '+spec.title);
    if (executed&&(test.status!=='expected'||test.results?.length!==1||test.results[0].status!=='passed')) throw Error(label+': test did not pass exactly once: '+spec.title);
    found.set(id,spec.file+' › '+spec.title);
   }
  }
  for (const nested of suite.suites??[]) visit(nested);
 }
 report.suites.forEach(visit);
 if (!found.size) throw Error(label+': no tests');
 return found;
}

export function verifyShards(full, discoveries, executed, browser = 'WebKit') {
 const expected=cases(full,'unsharded discovery',false), actual=new Map(), counts=[];
 if(discoveries.length!==2||executed.length!==2)throw Error('Expected exactly two '+browser+' shards');
 for (let i=0;i<2;i++) {
  const label=browser+' shard '+(i+1);
  const discovered=cases(discoveries[i],label+' discovery',false);
  const passed=cases(executed[i],label+' execution',true);
  if(passed.size!==discovered.size||[...discovered.keys()].some(id=>!passed.has(id)))throw Error(label+': executed tests differ from discovery');
  for(const [id,name] of passed){
   if(actual.has(id))throw Error('Test present in both shards: '+name);
   if(!expected.has(id))throw Error('Unexpected test: '+name);
   actual.set(id,name);
  }
  counts.push(passed.size);
 }
 if(actual.size!==expected.size)throw Error('Missing test(s): '+[...expected].filter(([id])=>!actual.has(id)).map(([,name])=>name).join(', '));
 return {total:expected.size,counts};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const paths=process.argv.slice(2);
 if(paths.length!==5)throw Error('Usage: verify-browser-shards.mjs full-list shard1-list shard2-list shard1-results shard2-results');
 const reports=paths.map(file=>JSON.parse(readFileSync(file,'utf8')));
 const requested=process.env.GAME_STUDIO_BROWSER??'webkit';
 const browser=new Map([['chromium','Chromium'],['firefox','Firefox'],['webkit','WebKit']]).get(requested);
 if(!browser)throw Error('Unknown browser: '+requested);
 const {total,counts}=verifyShards(reports[0],reports.slice(1,3),reports.slice(3),browser);
 console.log(`${browser} coverage verified: ${total} unique tests passed across required file shards (${counts.join(' + ')}), no skips or duplicates.`);
}
