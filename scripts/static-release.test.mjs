import {createServer} from "node:http";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
const runFile=promisify(execFile),releaseCli=fileURLToPath(new URL("./static-release.mjs",import.meta.url));
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {writeManifest,verifyManifest,buildManifest,verifyReleasePair} from './static-release.mjs';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'studio-release-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'assets'));writeFileSync(join(root,'index.html'),'<script src="/assets/app.js"></script>');writeFileSync(join(root,'assets/app.js'),'console.log(1)');
 return root;
}
test('manifest is deterministic, sorted and checks exact bytes',t=>{
 const root=fixture(t),first=writeManifest(root,'a'.repeat(40));assert.deepEqual(verifyManifest(root),first);assert.deepEqual(buildManifest(root,first.revision),first);
 assert.deepEqual(first.files.map(f=>f.path),['assets/app.js','index.html']);
 writeFileSync(join(root,'assets/app.js'),'console.log(2)');assert.throws(()=>verifyManifest(root),/do not match/);
});
test('rejects unexpected files, missing files, symlinks and invalid revisions',t=>{
 const root=fixture(t);assert.throws(()=>buildManifest(root,'bad'),/revision/);writeManifest(root,'local');
 writeFileSync(join(root,'extra.txt'),'x');assert.throws(()=>verifyManifest(root),/do not match/);rmSync(join(root,'extra.txt'));
 symlinkSync('index.html',join(root,'link'));assert.throws(()=>verifyManifest(root),/non-regular/);rmSync(join(root,'link'));rmSync(join(root,'assets/app.js'));assert.throws(()=>verifyManifest(root),/Missing/);
});

test('pins both release artifacts and rejects a wrong intact candidate or invalid rollback',t=>{
 const candidate=fixture(t),rollback=fixture(t),first='a'.repeat(40),second='b'.repeat(40);
 const candidateManifest=writeManifest(candidate,first),rollbackManifest=writeManifest(rollback,second);
 assert.deepEqual(verifyReleasePair(candidate,first,rollback,second),{candidate:candidateManifest,rollback:rollbackManifest});
 assert.throws(()=>verifyReleasePair(rollback,first,candidate,second),/revision mismatch/);
 assert.throws(()=>verifyReleasePair(candidate,first,rollback,first),/different revisions/);
 assert.throws(()=>verifyManifest(candidate,'local'),/full release commit SHA/);
 assert.throws(()=>verifyReleasePair(candidate,'abc1234',rollback,second),/full commit SHA/);
 writeFileSync(join(rollback,'assets/app.js'),'console.log(3)');
 assert.throws(()=>verifyReleasePair(candidate,first,rollback,second),/do not match/);
});

test('verify-http checks the real loopback editor entry and hosted asset bytes and MIME',async t=>{
 const root=fixture(t),revision='a'.repeat(40),requests=[];
 writeManifest(root,revision);
 const manifestBytes=readFileSync(join(root,'release-manifest.json'));
 let bad='';
 const html='<script src="/assets/app.js"></script>';
 const server=createServer((req,res)=>{
  requests.push(req.url);
  if(req.url==='/'&&bad==='redirect'){res.writeHead(302,{location:'/other.html'}).end();return;}
  if(req.url==='/assets/app.js')res.writeHead(200,{'content-type':bad==='mime'?'text/html':'text/javascript; charset=utf-8'}).end(bad==='bytes'?'console.log(9)':'console.log(1)');
  else if(req.url==='/'||req.url==='/index.html')res.writeHead(200,{'content-type':'text/html'}).end(html);
  else if(req.url==='/release-manifest.json'&&bad!=='missing-manifest')res.writeHead(200,{'content-type':bad==='manifest-mime'?'text/html':'application/json'}).end(bad==='stale-manifest'?Buffer.from(manifestBytes.toString().replace(revision,'b'.repeat(40))):manifestBytes);
  else res.writeHead(404).end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const run=(host=origin,rev=revision)=>runFile(process.execPath,[releaseCli,'verify-http',root,rev,host],{timeout:10000});
 assert.match((await run()).stdout,/verify-http: 4 verified responses/);
 assert.deepEqual(requests,['/','/assets/app.js','/index.html','/release-manifest.json']);
 requests.length=0;
 await assert.rejects(run(origin,'b'.repeat(40)),{stderr:/Release revision mismatch/});
 await assert.rejects(run('http://192.0.2.1'),{stderr:/loopback HTTP origin/});
 assert.deepEqual(requests,[]);
 bad='mime';await assert.rejects(run(),{stderr:/wrong content type.*assets\/app\.js/i});
 bad='bytes';await assert.rejects(run(),{stderr:/content mismatch.*assets\/app\.js/i});
 bad='missing-manifest';await assert.rejects(run(),{stderr:/HTTP 404.*release-manifest\.json/i});
 bad='stale-manifest';await assert.rejects(run(),{stderr:/content mismatch.*release-manifest\.json/i});
 bad='manifest-mime';await assert.rejects(run(),{stderr:/wrong content type.*release-manifest\.json/i});
 requests.length=0;bad='redirect';await assert.rejects(run(),{stderr:/HTTP 302.*editor entry/i});
 assert.deepEqual(requests,['/']);
});

test('verify-rebuild rejects valid but divergent builds and aliases of the same directory',async t=>{
 const first=fixture(t),rebuild=fixture(t),rev='a'.repeat(40);
 writeManifest(first,rev);writeManifest(rebuild,rev);
 const run=(other=rebuild,sha=rev)=>runFile(process.execPath,[releaseCli,'verify-rebuild',first,other,sha],{timeout:10000});
 assert.match((await run()).stdout,/2 identical files/);
 await assert.rejects(run(join(first,'.')),{stderr:/independent build directories/});
 writeManifest(rebuild,'b'.repeat(40));
 await assert.rejects(run(),{stderr:/revision mismatch/});
 writeFileSync(join(rebuild,'assets/app.js'),'console.log(2)');writeManifest(rebuild,rev);
 await assert.rejects(run(),{stderr:/bytes differ for assets\/app\.js/});
 writeFileSync(join(rebuild,'assets/app.js'),'console.log(1)');
 writeFileSync(join(rebuild,'extra.txt'),'x');writeManifest(rebuild,rev);
 await assert.rejects(run(),{stderr:/unexpected extra\.txt/});
 rmSync(join(rebuild,'extra.txt'));writeManifest(rebuild,rev);
 rmSync(join(rebuild,'assets/app.js'));writeFileSync(join(rebuild,'assets/another.js'),'console.log(1)');writeManifest(rebuild,rev);
 await assert.rejects(run(),{stderr:/missing assets\/app\.js/});
});

test('verify-preview serves an extracted package through real Vite and exits',async t=>{
 const root=fixture(t),revision='a'.repeat(40);
 writeManifest(root,revision);
 const run=(rev=revision)=>runFile(process.execPath,[releaseCli,'verify-preview',root,rev],{timeout:10000});
 assert.match((await run()).stdout,/verify-preview: 4 verified responses/);
 await assert.rejects(run('b'.repeat(40)),{stderr:/Release revision mismatch/});
 writeFileSync(join(root,'assets/app.js'),'console.log(2)');
 await assert.rejects(run(),{stderr:/do not match manifest/});
});

test('verify-preview-pair pins and serves both different archives before reporting success',async t=>{
 const candidate=fixture(t),rollback=fixture(t),first='a'.repeat(40),second='b'.repeat(40);
 writeFileSync(join(rollback,'assets/app.js'),'console.log(0)');
 writeFileSync(join(rollback,'README.txt'),'previous release');
 writeManifest(candidate,first);writeManifest(rollback,second);
 const run=(a=candidate,b=rollback,rev=second)=>runFile(process.execPath,[releaseCli,'verify-preview-pair',a,first,b,rev],{timeout:10000});
 assert.match((await run()).stdout,new RegExp('candidate '+first+' \\(4 HTTP responses\\); rollback '+second+' \\(5 HTTP responses\\)'));
 await assert.rejects(run(rollback,candidate),{stderr:/Release revision mismatch/});
 await assert.rejects(run(candidate,rollback,first),{stderr:/must be different revisions/});
 writeFileSync(join(rollback,'assets/app.js'),'console.log(9)');
 await assert.rejects(run(),error=>!error.stdout&&/do not match manifest/.test(error.stderr));
});
