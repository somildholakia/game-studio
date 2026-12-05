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
