import {createServer} from "node:http";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
const runFile=promisify(execFile),releaseCli=fileURLToPath(new URL("./static-release.mjs",import.meta.url));
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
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
 let bad='';
 const html='<script src="/assets/app.js"></script>';
 const server=createServer((req,res)=>{
  requests.push(req.url);
  if(req.url==='/'&&bad==='redirect'){res.writeHead(302,{location:'/other.html'}).end();return;}
  if(req.url==='/assets/app.js')res.writeHead(200,{'content-type':bad==='mime'?'text/html':'text/javascript; charset=utf-8'}).end(bad==='bytes'?'console.log(9)':'console.log(1)');
  else if(req.url==='/'||req.url==='/index.html')res.writeHead(200,{'content-type':'text/html'}).end(html);
  else res.writeHead(404).end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const run=(host=origin,rev=revision)=>runFile(process.execPath,[releaseCli,'verify-http',root,rev,host],{timeout:10000});
 assert.match((await run()).stdout,/verify-http: 3 verified responses/);
 assert.deepEqual(requests,['/','/assets/app.js','/index.html']);
 requests.length=0;
 await assert.rejects(run(origin,'b'.repeat(40)),{stderr:/Release revision mismatch/});
 await assert.rejects(run('http://192.0.2.1'),{stderr:/loopback HTTP origin/});
 assert.deepEqual(requests,[]);
 bad='mime';await assert.rejects(run(),{stderr:/wrong content type.*assets\/app\.js/i});
 bad='bytes';await assert.rejects(run(),{stderr:/content mismatch.*assets\/app\.js/i});
 requests.length=0;bad='redirect';await assert.rejects(run(),{stderr:/HTTP 302.*editor entry/i});
 assert.deepEqual(requests,['/']);
});
