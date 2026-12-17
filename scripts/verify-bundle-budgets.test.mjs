import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyBundleBudgets} from './verify-bundle-budgets.mjs';

function fixture(){
 const root=mkdtempSync(join(tmpdir(),'game-studio-bundle-budget-'));
 const assets=join(root,'assets');mkdirSync(assets);
 const entry=join(assets,'editor-a1.js');
 const viewport=join(assets,'viewport-b2.js');
 const player=join(root,'player-source.txt');
 writeFileSync(join(root,'index.html'),'<html><script type="module" crossorigin src="/assets/editor-a1.js"></script></html>');
 writeFileSync(entry,'editor entry');writeFileSync(viewport,'viewport runtime');writeFileSync(player,'standalone player');
 return {root,entry,viewport,player};
}

test('measures the editor entry and standalone player within their separate budgets',()=>{
 const data=fixture();
 try{
  const result=verifyBundleBudgets(data.root,data.player,{
   editor:{bytes:100,gzipBytes:100},viewport:{bytes:100,gzipBytes:100},player:{bytes:100,gzipBytes:100},
  });
  assert.equal(result.editor.file,'editor-a1.js');
  assert.equal(result.editor.bytes,12);
  assert.equal(result.viewport.file,'viewport-b2.js');
  assert.equal(result.viewport.bytes,16);
  assert.equal(result.player.file,'player-source.txt');
  assert.equal(result.player.bytes,17);
  assert.ok(result.editor.gzipBytes>0&&result.player.gzipBytes>0);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects an editor module that exceeds its uncompressed budget',()=>{
 const data=fixture();
 try{
  writeFileSync(data.entry,Buffer.alloc(129));
  assert.throws(()=>verifyBundleBudgets(data.root,data.player,{
   editor:{bytes:128,gzipBytes:256},viewport:{bytes:256,gzipBytes:256},player:{bytes:128,gzipBytes:256},
  }),/Editor bundle exceeds its uncompressed budget/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects a standalone player that exceeds its gzip budget',()=>{
 const data=fixture();
 try{
  writeFileSync(data.player,Buffer.from(Array.from({length:256},(_,index)=>(index*47)%256)));
  assert.throws(()=>verifyBundleBudgets(data.root,data.player,{
   editor:{bytes:512,gzipBytes:512},viewport:{bytes:512,gzipBytes:512},player:{bytes:512,gzipBytes:80},
  }),/Standalone player bundle exceeds its gzip budget/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects a deferred viewport chunk that exceeds its gzip budget',()=>{
 const data=fixture();
 try{
  writeFileSync(data.viewport,Buffer.from(Array.from({length:256},(_,index)=>(index*47)%256)));
  assert.throws(()=>verifyBundleBudgets(data.root,data.player,{
   editor:{bytes:512,gzipBytes:512},viewport:{bytes:512,gzipBytes:80},player:{bytes:512,gzipBytes:512},
  }),/Editor viewport bundle exceeds its gzip budget/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects an HTML preload that defeats deferred viewport loading',()=>{
 const data=fixture();
 try{
  writeFileSync(join(data.root,'index.html'),'<script type="module" src="/assets/editor-a1.js"></script><link rel="modulepreload" href="/assets/viewport-b2.js">');
  assert.throws(()=>verifyBundleBudgets(data.root,data.player),/must not be statically referenced/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects a module entry outside the editor build asset directory',()=>{
 const data=fixture();
 try{
  writeFileSync(join(data.root,'index.html'),'<script type="module" src="https://example.com/editor.js"></script>');
  assert.throws(()=>verifyBundleBudgets(data.root,data.player),/must be a local asset/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});

test('rejects ambiguous module entry markup',()=>{
 const data=fixture();
 try{
  writeFileSync(join(data.root,'index.html'),'<script type="module" src="/assets/a.js"></script><script type="module" src="/assets/b.js"></script>');
  assert.throws(()=>verifyBundleBudgets(data.root,data.player),/exactly one editor module entry/);
 }finally{rmSync(data.root,{recursive:true,force:true});}
});
