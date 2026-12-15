import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {liveAiCheckout} from './live-ai-evidence.mjs';

function checkout(t){
 const cwd=mkdtempSync(join(tmpdir(),'studio-ai-evidence-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:3000}).trim();
 git('init','-q','-b','main');
 const tracked=join(cwd,'fixture.txt');
 writeFileSync(tracked,'first');
 git('add','fixture.txt');
 git('-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgSign=false','commit','-qm','Fixture');
 return {cwd,tracked,revision:git('rev-parse','HEAD')};
}
test('reports the exact clean or dirty local revision without leaking changed content',t=>{
 const {cwd,tracked,revision}=checkout(t);
 assert.deepEqual(liveAiCheckout({cwd,env:{}}),{revision,trackedChanges:false});
 writeFileSync(join(cwd,'untracked.txt'),'synthetic input excluded');
 assert.deepEqual(liveAiCheckout({cwd,env:{}}),{revision,trackedChanges:false});
 writeFileSync(tracked,'synthetic tracked change');
 assert.deepEqual(liveAiCheckout({cwd,env:{}}),{revision,trackedChanges:true});
});
test('hosted preflight accepts only a clean checkout at the full expected revision',t=>{
 const {cwd,tracked,revision}=checkout(t);
 const env={GITHUB_ACTIONS:'true',GITHUB_SHA:revision};
 assert.deepEqual(liveAiCheckout({cwd,env}),{revision,trackedChanges:false});
 for(const wrong of [undefined,revision.slice(0,12),'f'.repeat(40)])
  assert.throws(()=>liveAiCheckout({cwd,env:{...env,GITHUB_SHA:wrong}}),/clean GitHub Actions checkout revision/);
 writeFileSync(tracked,'changed');
 assert.throws(()=>liveAiCheckout({cwd,env}),/clean GitHub Actions checkout revision/);
});
test('unavailable Git evidence is explicit locally and refused in the hosted gate',t=>{
 const {cwd}=checkout(t),missing=join(cwd,'absent');
 assert.deepEqual(liveAiCheckout({cwd:missing,env:{}}),{revision:null,trackedChanges:null});
 assert.throws(()=>liveAiCheckout({cwd:missing,env:{GITHUB_ACTIONS:'true',GITHUB_SHA:'a'.repeat(40)}}),/clean GitHub Actions checkout revision/);
});
