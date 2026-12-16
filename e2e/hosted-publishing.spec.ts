import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import type {AddressInfo} from 'node:net';
import {createHash} from 'node:crypto';
import {entity} from '../src/core/project';
import {defaultPresentation} from '../src/core/presentation';
import {meshToGlb} from '../src/core/glbExport';
function unzipStored(bytes:Buffer):Map<string,Buffer>{
 const files=new Map<string,Buffer>();let offset=0;
 while(offset+30<=bytes.length&&bytes.readUInt32LE(offset)===0x04034b50){
  const size=bytes.readUInt32LE(offset+18),nameLength=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28);
  expect(bytes.readUInt16LE(offset+8)).toBe(0);
  const name=bytes.toString('utf8',offset+30,offset+30+nameLength),start=offset+30+nameLength+extra;
  files.set(name,bytes.subarray(start,start+size));offset=start+size;
 }
 return files;
}
test('download and host a generated campaign, then recover corrupt cached level and model chunks',async({page})=>{
 const player=(id:string)=>({id,name:'Player',kind:'box',position:[0,1,0],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'});
 const logic={autoWin:false,rules:[{id:'win',event:'start',minScore:0,action:{kind:'win'}}]};
 const asset=(name:string,color:string)=>{const bytes=meshToGlb({...entity('mesh'),color});const hash=createHash('sha256').update(bytes).digest('hex');return {id:'sha256:'+hash,name,format:'glb',data:Buffer.from(bytes).toString('base64')};};
 const a=asset('first.glb','#ff8844'),b=asset('second.glb','#44aaff');const model=(id:string,assetId:string)=>({...entity('model'),id,assetId,position:[3,1,3]});
 const fixture={version:1,name:'Hosted campaign test',sceneId:'a',sceneName:'First stage',presentation:{...defaultPresentation,hudPosition:'top-right'},sceneOrder:['a','b'],assets:[a,b],entities:[player('p1'),model('m1',a.id)],logic,levels:[{id:'b',name:'Second stage',entities:[player('p2'),model('m2',b.id)],logic}]};
 await page.goto('/?advanced');await page.locator('header input[type=file]').setInputFiles({name:'campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText('Hosted campaign test');
 const publish=page.getByRole('group',{name:'Hosted game publishing',exact:true});
 const exportZip=publish.getByRole('button',{name:'Export hosted website ZIP',exact:true});
 let resume!:()=>void,requestsForPlayer=0;
 const gate=new Promise<void>(resolve=>{resume=resolve;});
 await page.route('**/assets/player-source-*.txt',async route=>{requestsForPlayer++;await gate;await route.continue();});
 const download=page.waitForEvent('download');let downloads=0;page.on('download',()=>downloads++);
 try{
  await exportZip.focus();await page.keyboard.press('Enter');
  await expect(publish.locator('[aria-live="polite"]')).toHaveText('Preparing hosted package…');
  await expect(exportZip).toBeFocused();await expect(exportZip).toBeDisabled();
  await page.keyboard.press('Enter');await page.keyboard.press('Space');
  await expect.poll(()=>requestsForPlayer).toBe(1);expect(downloads).toBe(0);
 }finally{resume();}
 const archive=await download;
 await expect(publish.locator('[aria-live="polite"]')).toHaveText('Hosted website ZIP download started.');
 await expect(exportZip).toBeFocused();await expect(exportZip).toBeEnabled();
 expect(downloads).toBe(1);expect(archive.suggestedFilename()).toBe('game-studio-hosted.zip');
 const files=unzipStored(await readFile((await archive.path())!));
 const assetA='assets/'+a.id.slice(7)+'.gstudio',assetB='assets/'+b.id.slice(7)+'.gstudio';
 expect([...files.keys()]).toEqual(['index.html','player.js',assetA,assetB,'levels/00.gstudio','levels/01.gstudio']);
 const requests:string[]=[];let corruptLevel=true,corruptAsset=false;
 const server=createServer((req,res)=>{
  const name=(req.url??'').replace(/^\/game\//,'');const bytes=files.get(name);
  if(!bytes){res.writeHead(404);res.end();return;}
  requests.push(name);const bad=corruptLevel&&name==='levels/01.gstudio'||corruptAsset&&name===assetB;
  const body=bad?Buffer.from(bytes.map((b,i)=>i===20?b^1:b)):bytes;
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html':name.endsWith('.js')?'application/javascript':'application/octet-stream','Cache-Control':name.endsWith('.gstudio')?'public, max-age=600, immutable':'no-store'});res.end(body);
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
  await page.goto('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/game/index.html');
  await expect(page.locator('#hud')).toContainText('First stage');
  await expect(page.locator('aside')).toHaveCSS('right','12px');
  expect(await page.locator('aside').evaluate(el=>innerWidth-el.getBoundingClientRect().right)).toBe(12);
  const next=page.getByRole('button',{name:'Next level'});
  await expect(next).toBeVisible();expect(requests.filter(x=>x.endsWith('.gstudio'))).toEqual(['levels/00.gstudio',assetA]);
  await next.focus();await page.keyboard.press('Enter');
  const notice=page.locator('#progress-notice'),second='levels/01.gstudio';
  await expect(notice).toContainText('integrity mismatch');await expect(page.locator('#hud')).toContainText('First stage');
  await expect(next).toBeFocused();
  corruptLevel=false;corruptAsset=true;await page.keyboard.press('Enter');
  await expect.poll(()=>requests.filter(x=>x===second).length).toBe(2);
  await expect.poll(()=>requests.filter(x=>x===assetB).length).toBe(1);
  await expect(notice).toContainText('integrity mismatch');await expect(page.locator('#hud')).toContainText('First stage');
  await expect(next).toBeFocused();
  corruptAsset=false;await page.keyboard.press('Enter');await expect(page.locator('#hud')).toContainText('Game complete!');
  expect(requests.filter(x=>x.endsWith('.gstudio'))).toEqual(['levels/00.gstudio',assetA,second,second,assetB,second,assetB]);
  expect(requests.filter(x=>x==='index.html')).toHaveLength(1);
  const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Save progress',exact:true}).click();
  const progress=await readFile((await (await saved).path())!);
  expect(JSON.parse(progress.toString())).toMatchObject({version:2,levelId:'b',completed:true});
  // This independent save-import check should not reuse the successful immutable cache above.
  await page.route('**/*.gstudio',route=>route.continue());
  await page.reload();await expect(page.locator('#hud')).toContainText('First stage');
  const progressFile={name:'campaign-progress.json',mimeType:'application/json',buffer:progress};
  corruptLevel=true;await page.getByLabel('Load progress').setInputFiles(progressFile);
  await expect(page.locator('#progress-notice')).toContainText('integrity mismatch');
  await expect(page.locator('#hud')).toContainText('First stage');
  const afterFailure=page.waitForEvent('download');await page.getByRole('button',{name:'Save progress',exact:true}).click();
  expect(JSON.parse(await readFile((await (await afterFailure).path())!,'utf8'))).toMatchObject({completed:false});
  corruptLevel=false;await page.getByLabel('Load progress').setInputFiles(progressFile);
  await expect(page.locator('#progress-notice')).toHaveText('Loaded completed campaign. Replay: Second stage');
  await expect(page.locator('#hud')).toContainText('Second stage');

  // Preserve real file-input, validation, download and game code; control only read order.
  await page.evaluate(()=>{
   const text=File.prototype.text;
   File.prototype.text=function(this:File){
    const name=this.name;if(!name.startsWith('delayed-'))return text.call(this);
    return new Promise<void>(resolve=>{
     document.addEventListener('release:'+name,()=>resolve(),{once:true});
     document.documentElement.setAttribute('data-reading-'+name,'true');
    }).then(()=>text.call(this)).finally(()=>setTimeout(()=>{
     document.documentElement.setAttribute('data-read-'+name,'true');
    },0));
   };
  });
  const load=page.getByLabel('Load progress'),root=page.locator('html');
  const opening={name:'delayed-older',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...JSON.parse(progress.toString()),levelId:'a',completed:false}))};
  await load.setInputFiles(opening);
  await expect(root).toHaveAttribute('data-reading-delayed-older','true');
  await load.setInputFiles({...progressFile,name:'delayed-newer'});
  await expect(root).toHaveAttribute('data-reading-delayed-newer','true');
  await page.evaluate(()=>document.dispatchEvent(new Event('release:delayed-older')));
  await expect(root).toHaveAttribute('data-read-delayed-older','true');
  await expect(page.locator('#hud')).toContainText('Second stage');
  await expect(notice).toHaveText('Loaded completed campaign. Replay: Second stage');
  await page.evaluate(()=>document.dispatchEvent(new Event('release:delayed-newer')));
  await expect(root).toHaveAttribute('data-read-delayed-newer','true');
  await expect(notice).toHaveText('Loaded completed campaign. Replay: Second stage');
  const retained=page.waitForEvent('download');
  await page.getByRole('button',{name:'Save progress',exact:true}).click();
  expect(JSON.parse(await readFile((await (await retained).path())!,'utf8'))).toEqual(JSON.parse(progress.toString()));

  // Intentional older replay moves to its level but does not discard the later milestone.
  await load.setInputFiles({...opening,name:'opening-save.json'});
  await expect(notice).toHaveText('Loaded level: First stage. Kept completed campaign.');
  await expect(page.locator('#hud')).toContainText('First stage');
  const afterOlder=page.waitForEvent('download');
  await page.getByRole('button',{name:'Save progress',exact:true}).click();
  expect(JSON.parse(await readFile((await (await afterOlder).path())!,'utf8'))).toEqual(JSON.parse(progress.toString()));

 }finally{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});}
});

test('retry a corrupt opening level in an actual generated hosted game without reloading the page',async({page})=>{
 const player={...entity('box'),role:'player'};
 const goal={...entity('box'),role:'goal',position:[5,.75,0]};
 const fixture={version:1,name:'Opening retry fixture',entities:[player,goal]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'opening-retry.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export hosted website ZIP',exact:true}).click();
 const files=unzipStored(await readFile((await (await download).path())!));
 let corrupt=true,requests=0,pages=0;
 const server=createServer((req,res)=>{
  const name=(req.url??'').replace(/^\/opening\//,'');
  const data=files.get(name);if(!data){res.writeHead(404).end();return;}
  if(name==='index.html')pages++;
  const chunk=name==='levels/00.gstudio';
  if(chunk)requests++;
  const body=chunk&&corrupt?Buffer.from(data.map((b,i)=>i===20?b^1:b)):data;
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':'application/octet-stream',
   'Cache-Control':chunk?'public, max-age=600, immutable':'no-store'}).end(body);
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
  await page.goto('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/opening/index.html');
  const hud=page.locator('#hud'),retry=page.getByRole('button',{name:'Retry opening level',exact:true});
  await expect(hud).toContainText('integrity mismatch');
  await expect(retry).toBeFocused();
  await expect(page.locator('#restart')).toBeDisabled();await expect(page.locator('#save-progress')).toBeDisabled();
  expect(requests).toBe(1);
  await page.keyboard.press('Enter');
  await expect.poll(()=>requests).toBe(2);
  await expect(retry).toBeFocused();await expect(hud).toContainText('integrity mismatch');
  await expect(page.locator('#restart')).toBeDisabled();await expect(page.locator('#load-progress')).toBeDisabled();
  corrupt=false;await page.keyboard.press('Enter');
  await expect(hud).toContainText('Collectibles 0 / 0');
  await expect(retry).toHaveCount(0);await expect(page.getByRole('button',{name:'Restart',exact:true})).toBeEnabled();
  await expect(page.locator('#game')).toBeFocused();
  expect(requests).toBe(3);expect(pages).toBe(1);
 }finally{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});}
});

test('restore the current hosted level after its replacement fails during real WebGL loss',async({page,browserName})=>{
 const player={...entity('box'),id:'p1',role:'player',position:[0,1,0]};
 const ground={...entity('box'),id:'ground',role:'solid',position:[0,-.5,0],scale:[20,1,20]};
 const goal={...entity('box'),id:'goal',role:'goal',position:[5,1,0]};
 const fixture={version:1,name:'Interrupted transfer fixture',sceneId:'a',sceneName:'Current stage',sceneOrder:['a','b'],
  presentation:{...defaultPresentation,showTimer:true},entities:[player,ground,goal],
  levels:[{id:'b',name:'Replacement stage',entities:[{...player,id:'p2'},ground,goal]}]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'transfer.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export hosted website ZIP',exact:true}).click();
 const files=unzipStored(await readFile((await (await download).path())!));
 const server=createServer((req,res)=>{
  const name=(req.url??'').slice(1),body=files.get(name);
  if(!body){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':'application/octet-stream','Cache-Control':'no-store'}).end(body);
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
  await page.goto('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/index.html');
  const canvas=page.locator('#game'),hud=page.locator('#hud'),timer=page.getByRole('timer');
  const pause=page.locator('#pause'),load=page.getByLabel('Load progress'),save=page.getByRole('button',{name:'Save progress'});
  const notice=page.locator('#progress-notice'),graphics=page.locator('#graphics-notice');
  await expect(hud).toContainText('Current stage');await expect(timer).toBeVisible();
  const supported=await canvas.evaluate(c=>{
   const gl=(c as HTMLCanvasElement).getContext('webgl2')??(c as HTMLCanvasElement).getContext('webgl');
   const ext=gl?.getExtension('WEBGL_lose_context');if(!ext)return false;Reflect.set(c,'testContextLoss',ext);return true;
  });
  if(browserName==='chromium')expect(supported,'Chromium software graphics must support hosted recovery test').toBe(true);
  test.skip(!supported,'WEBGL_lose_context is unavailable in this browser configuration');

  async function saveProgress(){
   const pending=page.waitForEvent('download');await save.click();return JSON.parse(await readFile((await (await pending).path())!,'utf8'));
  }
  const original=await saveProgress();expect(original).toMatchObject({levelId:'a',completed:false});
  const replacement={name:'replacement.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...original,levelId:'b'}))};
  let release:(()=>void)|undefined;
  await page.route('**/levels/01.gstudio',async route=>{await new Promise<void>(resolve=>{release=resolve;});await route.continue();});
  for(const startPaused of [false,true]){
   release=undefined;if(startPaused)await pause.click();
   await load.setInputFiles(replacement);await expect(hud).toContainText('Loading level: Replacement stage');
   await expect.poll(()=>typeof release).toBe('function');
   await canvas.evaluate(c=>(Reflect.get(c,'testContextLoss') as WEBGL_lose_context).loseContext());
   await expect(graphics).toBeVisible({timeout:15000});release!();
   await expect(notice).toContainText('Graphics unavailable; retry after recovery');await expect(hud).toContainText('Current stage');
   const frozen=(await timer.textContent())!;await save.focus();
   await canvas.evaluate(c=>(Reflect.get(c,'testContextLoss') as WEBGL_lose_context).restoreContext());
   await expect(graphics).toBeHidden({timeout:30000});await expect(save).toBeFocused();
   if(startPaused){
    await expect(pause).toHaveText('Resume');await page.waitForTimeout(1300);await expect(timer).toHaveText(frozen);await pause.click();
   }
   await expect(timer).not.toHaveText(frozen,{timeout:6000});
   await expect(pause).toHaveText('Pause');expect(await saveProgress()).toEqual(original);
  }
  await page.unroute('**/levels/01.gstudio');
  await load.setInputFiles(replacement);await expect(hud).toContainText('Replacement stage');
 }finally{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});}
});

test('stalled hosted chunks release controls and allow a clean retry',async({page})=>{
 const player={...entity('box'),id:'p',role:'player',position:[0,1,0]};
 const ground={...entity('box'),id:'g',role:'solid',position:[0,-.5,0],scale:[20,1,20]};
 const goal={...entity('box'),id:'goal',role:'goal',position:[5,1,0]};
 const fixture={version:1,name:'Stalled download campaign',sceneId:'a',sceneName:'Opening stage',sceneOrder:['a','b'],
  entities:[player,ground,goal],levels:[{id:'b',name:'Follow-up stage',entities:[player,ground,goal]}]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'stall-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export hosted website ZIP',exact:true}).click();
 const files=unzipStored(await readFile((await (await downloaded).path())!));
 let stall='levels/00.gstudio',stallsClosed=0,indexLoads=0;
 const requests:string[]=[];
 const server=createServer((req,res)=>{
  const name=(req.url??'').replace(/^\/stall\//,''),body=files.get(name);
  if(!body){res.writeHead(404).end();return;}
  if(name==='index.html')indexLoads++;
  if(name.endsWith('.gstudio'))requests.push(name);
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html':name.endsWith('.js')?'application/javascript':'application/octet-stream','Cache-Control':'no-store','Content-Length':body.length});
  if(name===stall){res.on('close',()=>{stallsClosed++;});res.write(body.subarray(0,17));}
  else res.end(body);
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
  // Accelerate only the inactivity deadline. Keep real fetch, streams, aborts and WebGL.
  await page.addInitScript(()=>{
   const schedule=window.setTimeout.bind(window);
   window.setTimeout=((handler:TimerHandler,delay?:number,...args:unknown[])=>schedule(handler,delay===45_000?1000:delay,...args)) as typeof window.setTimeout;
  });
  await page.goto('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/stall/index.html');
  const hud=page.locator('#hud'),retry=page.getByRole('button',{name:'Retry opening level',exact:true});
  await expect(hud).toContainText('Hosted transfer stalled; retry loading this level.');
  await expect.poll(()=>stallsClosed).toBe(1);
  await expect(retry).toBeFocused();
  stall='levels/01.gstudio';await retry.press('Enter');
  await expect(hud).toContainText('Opening stage');
  const pause=page.getByRole('button',{name:'Pause',exact:true}),save=page.getByRole('button',{name:'Save progress',exact:true}),load=page.getByLabel('Load progress');
  await pause.click();
  const saved=page.waitForEvent('download');await save.click();
  const original=JSON.parse(await readFile((await (await saved).path())!,'utf8'));
  expect(original).toMatchObject({levelId:'a',completed:false});
  const replacement={name:'follow-up.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...original,levelId:'b'}))};
  await load.focus();await load.setInputFiles(replacement);
  await expect(hud).toContainText('Loading level: Follow-up stage');
  await expect(save).toBeDisabled();
  await expect(page.locator('#progress-notice')).toContainText('Hosted transfer stalled; retry loading this level.');
  await expect.poll(()=>stallsClosed).toBe(2);
  await expect(hud).toContainText('Opening stage');
  await expect(page.getByRole('button',{name:'Resume',exact:true})).toBeEnabled();
  await expect(load).toBeFocused();
  const afterFailure=page.waitForEvent('download');await save.click();
  expect(JSON.parse(await readFile((await (await afterFailure).path())!,'utf8'))).toEqual(original);
  stall='';await load.setInputFiles(replacement);
  await expect(hud).toContainText('Follow-up stage');
  await expect(page.locator('#progress-notice')).toHaveText('Loaded level: Follow-up stage');
  expect(requests).toEqual(['levels/00.gstudio','levels/00.gstudio','levels/01.gstudio','levels/01.gstudio']);
  expect(indexLoads).toBe(1);
 }finally{await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});}
});
