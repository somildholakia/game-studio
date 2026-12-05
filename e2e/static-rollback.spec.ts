import {expect,test} from '@playwright/test';
import {spawnSync} from 'node:child_process';
import {copyFile,cp,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,join} from 'node:path';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import type {Project} from '../src/core/project';
import {treasureTemplate} from '../src/core/templates';

test('rehearse a pinned static release and rollback while retaining the actual workspace',async({page},testInfo)=>{
 const stage={root:testInfo.outputPath('incoming'),revision:'a'.repeat(40)};
 const previous={root:testInfo.outputPath('previous'),revision:'b'.repeat(40)};
 const cli=(...args:string[])=>spawnSync(process.execPath,['scripts/static-release.mjs',...args],{encoding:'utf8'});
 async function fixture(label:typeof stage){
  await cp('dist',label.root,{recursive:true});
  await writeFile(join(label.root,'rehearsal-release.txt'),label.revision);
  const write=spawnSync(process.execPath,['scripts/static-release.mjs','write',label.root],{env:{...process.env,GITHUB_SHA:label.revision},encoding:'utf8'});
  expect(write.status,write.stderr).toBe(0);
  const manifest=JSON.parse(await readFile(join(label.root,'release-manifest.json'),'utf8')) as {files:{path:string}[]};
  return {...label,paths:new Set(manifest.files.map(f=>f.path))};
 }
 const [candidate,rollback]=await Promise.all([fixture(stage),fixture(previous)]);
 const checked=cli('verify-pair',candidate.root,candidate.revision,rollback.root,rollback.revision);
 expect(checked.status,checked.stderr).toBe(0);
 expect(checked.stdout).toContain(candidate.revision);expect(checked.stdout).toContain(rollback.revision);
 const wrong=cli('verify-pair',rollback.root,candidate.revision,candidate.root,rollback.revision);
 expect(wrong.status).not.toBe(0);expect(wrong.stderr).toContain('Release revision mismatch');
 let active=rollback;
 const types:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
 const server=createServer(async(req,res)=>{
  const release=active;
  const path=req.url==='/'?'index.html':req.url?.slice(1)??'';
  if(!release.paths.has(path)){res.writeHead(404).end('Not in release');return;}
  try{const bytes=await readFile(join(release.root,path));res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);}
  catch{res.writeHead(500).end('Cannot read release file');}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();if(!address||typeof address==='string')throw Error('No rehearsal port');
 const origin='http://127.0.0.1:'+address.port;
 const revision=()=>page.evaluate(()=>fetch('/rehearsal-release.txt').then(res=>res.text()));
 try{
  await page.goto(origin);expect(await revision()).toBe(previous.revision);
  const project={...treasureTemplate(),name:'Rollback rehearsal workspace'};
  await page.locator('header input[type=file]').setInputFiles({name:'rollback.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(page.locator('header')).toContainText(project.name);
  await expect(page.locator('footer')).toContainText('Saved on this device');
  active=candidate;await page.reload();expect(await revision()).toBe(stage.revision);
  const crate=page.getByRole('button',{name:'Wall solid',exact:true});
  await crate.click();await page.getByRole('textbox',{name:'Name',exact:true}).fill('Stage edit retained');
  await expect(page.getByRole('button',{name:'Stage edit retained solid',exact:true})).toBeVisible();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  active=rollback;await page.reload();expect(await revision()).toBe(previous.revision);
  await expect(page.getByRole('button',{name:'Stage edit retained solid',exact:true})).toBeVisible();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
  expect(saved.name).toBe(project.name);
  expect(saved.entities.find(e=>e.id===project.entities[5].id)?.name).toBe('Stage edit retained');
  const html=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
  const offline=testInfo.outputPath('after-rollback.html');
  await copyFile((await (await html).path())!,offline);
  await page.context().setOffline(true);await page.goto(pathToFileURL(offline).href);
  await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
 }finally{
  server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
 }
});
