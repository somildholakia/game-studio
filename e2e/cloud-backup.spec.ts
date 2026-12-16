import {test,expect,type Request} from '@playwright/test';
import {preview} from 'vite';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createBackupServer} from '../server/backup-api.mjs';
import {BackupError} from '../server/backup-store.mjs';
import {createCloudBackupStore} from '../server/cloud-backup-store.mjs';
import {createJwtBackupAuthenticator} from '../server/backup-jwt.mjs';
test('editor saves, verifies, restores and isolates private backup history over real HTTP',async({browser})=>{
 test.setTimeout(120000);
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'current',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='studio-backup';
 let fault:'pretend-success'|'lose-receipt'|'fail-verification'|null=null,writeAttempts=0,generation=0,failIndexRead=false;
 const data=new Map<string,{bytes:Buffer;version:string}>();
 const store=createCloudBackupStore({
  async get(key:string,max:number){
   if(key.endsWith('/index.json')&&failIndexRead){failIndexRead=false;throw new BackupError(503,'Fixture index temporarily unreadable');}
   const value=data.get(key);if(!value)return null;
   if(value.bytes.length>max)throw Error('Fixture read exceeds limit');
   return {bytes:Buffer.from(value.bytes),version:value.version};
  },
  async put(key:string,bytes:Buffer,expected:string|null){
   if((data.get(key)?.version??null)!==expected)return false;
   const mode=key.endsWith('/index.json')?fault:null;
   if(key.endsWith('/index.json')){fault=null;writeAttempts++;}
   if(mode==='pretend-success')return true;
   data.set(key,{bytes:Buffer.from(bytes),version:String(++generation)});
   if(mode==='fail-verification')failIndexRead=true;
   if(mode==='lose-receipt')throw new BackupError(503,'Fixture lost a cloud write acknowledgement');
   return true;
  }
 }),authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[jwk]},subjects:[{sub:'a',tenant:'a',write:true},{sub:'b',tenant:'b',write:true},{sub:'reader',tenant:'a',write:false}]});
 const encode=(x:object)=>Buffer.from(JSON.stringify(x)).toString('base64url');
 function token(sub:string){const now=Math.floor(Date.now()/1000),raw=encode({alg:'RS256',typ:'at+jwt',kid:'current'})+'.'+encode({iss:issuer,aud:audience,sub,iat:now,exp:now+600,scope:'backup:read backup:write'});return raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');}
 const a=token('a'),b=token('b'),reader=token('reader');
 const api=createBackupServer({store,authenticate});api.listen(0,'127.0.0.1');await once(api,'listening');
 const address=api.address();if(!address||typeof address==='string')throw Error('Missing backup service address');
 const origin='http://127.0.0.1:'+address.port;
 // Use the production build rather than compiling a second dev editor during the browser suite.
 const vite=await preview({configFile:false,logLevel:'silent',preview:{host:'127.0.0.1',port:0,strictPort:false,proxy:{'/v1/projects':origin}}});
 const va=vite.httpServer.address();if(!va||typeof va==='string')throw Error('Missing editor server address');const editor='http://127.0.0.1:'+va.port;
 const hostContext=await browser.newContext();const page=await hostContext.newPage();
 const guestContext=await browser.newContext();const guest=await guestContext.newPage();
 for(const p of [page,guest]){p.setDefaultTimeout(15000);p.setDefaultNavigationTimeout(30000);}
 let dismissNextHostDialog=false;const hostPrompts:string[]=[];
 const dialogs=(p:typeof page)=>p.on('dialog',d=>{if(p===page){hostPrompts.push(d.message());if(dismissNextHostDialog){dismissNextHostDialog=false;void d.dismiss();return;}}void d.accept();});dialogs(page);dialogs(guest);
 try{
  await page.goto(editor+'/?advanced');await page.getByRole('button',{name:'Load Treasure Run'}).click();
  const panel=page.getByRole('group',{name:'Cloud backups',exact:true});await panel.getByText('Connect private backup service').click();
  await panel.getByLabel('Backup access token').fill(a);await panel.getByRole('button',{name:'Refresh backup history'}).click();
  await expect(panel.getByRole('status')).toHaveText('No backup revisions yet.');
  await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('status')).toHaveText('Saved backup revision 1.');
  await page.getByRole('button',{name:'Load Sky Steps'}).click();
  await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('status')).toHaveText('Saved backup revision 2.');
  await expect(panel.getByRole('combobox',{name:'Backup revision',exact:true})).toHaveValue('2');await panel.getByLabel('Backup revision',{exact:true}).selectOption('1');await panel.getByRole('button',{name:'Inspect backup revision'}).click();
  await expect(panel.getByRole('status')).toHaveText('Verified revision 1: Treasure Run');
  const library=page.getByRole('group',{name:'Project library',exact:true});
  const libraryLabel='Treasure Run (backup r1)';
  const row=library.locator('.asset-item').filter({hasText:libraryLabel});
  const saveLocal=panel.getByRole('button',{name:'Save verified backup in Project library',exact:true});
  // A workspace edit should block replacing the inspected project but must
  // never be overwritten or prevent archiving the already verified revision.
  await page.getByRole('button',{name:'Load Meadow Explorer'}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await expect(panel.getByRole('button',{name:'Open verified backup'})).toBeDisabled();
  const activeRevision=()=>page.evaluate(()=>new Promise<string>((resolve,reject)=>{
   const open=indexedDB.open('game-studio',1);
   open.onerror=()=>reject(open.error);open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('projects','readonly'),stamp=tx.objectStore('projects').get('active:revision');
    tx.oncomplete=()=>{db.close();if(typeof stamp.result==='string')resolve(stamp.result);else reject(Error('Missing workspace revision'));};
    tx.onerror=()=>{db.close();reject(tx.error);};
   };
  }));
  const prior=await activeRevision(),remoteBefore=await store.list('a','game'),calls:string[]=[];
  const observe=(request:Request)=>{if(new URL(request.url()).pathname.startsWith('/v1/projects/'))calls.push(request.method());};
  page.on('request',observe);
  try{
   await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(value,key){
     if(typeof key==='string'&&key.startsWith('library:')){
      IDBObjectStore.prototype.add=original;
      throw new DOMException('Fixture library storage full','QuotaExceededError');
     }
     return original.call(this,value,key);
    };
   });
   await saveLocal.click();
   await expect(panel.getByRole('alert')).toContainText('Could not save this verified backup locally');
   await expect(row).toHaveCount(0);
   await expect(page.locator('header')).toContainText('Meadow Explorer');
   expect(await activeRevision()).toBe(prior);
   const downloadAction=panel.getByRole('button',{name:'Download verified backup JSON',exact:true});
   const pending=page.waitForEvent('download');
   await downloadAction.focus();await page.keyboard.press('Enter');
   const downloaded=await pending;
   expect(downloaded.suggestedFilename()).toBe('game-backup-r1.game-studio.json');
   const bytes=await readFile((await downloaded.path())!);
   expect(JSON.parse(bytes.toString()).name).toBe('Treasure Run');
   await expect(downloadAction).toBeFocused();
   await expect(row).toHaveCount(0);
   expect(await activeRevision()).toBe(prior);
   // The exact downloaded file opens in a separate workspace without cloud credentials.
   await guest.goto(editor+'/?advanced');
   await guest.locator('header input[type=file]').setInputFiles({name:downloaded.suggestedFilename(),mimeType:'application/json',buffer:bytes});
   await expect(guest.locator('header')).toContainText('Treasure Run');
   await expect(guest.getByRole('button',{name:'Gem A collectible',exact:true})).toBeVisible();
   await saveLocal.click();
   await expect(panel.getByRole('status')).toContainText('Saved backup revision 1 in Project library');
   await expect(row).toHaveCount(1);
   await expect(panel.getByRole('alert')).toHaveCount(0);
   await expect(page.locator('header')).toContainText('Meadow Explorer');
   expect(await activeRevision()).toBe(prior);
   expect(calls).toEqual([]);
   expect(await store.list('a','game')).toEqual(remoteBefore);
  }finally{page.off('request',observe);}
  await page.getByRole('button',{name:'Load Sky Steps'}).click();
  fault='pretend-success';const initialWrites=writeAttempts;
  await panel.getByRole('button',{name:'Restore as new backup'}).click();
  await expect(panel.getByRole('alert')).toContainText('Backup write could not be verified. Refresh history before retrying.');
  await expect(panel.getByRole('button',{name:'Save current backup'})).toHaveCount(0);
  expect(writeAttempts).toBe(initialWrites+1);expect(await store.list('a','game')).toHaveLength(2);
  await panel.getByRole('button',{name:'Refresh backup history'}).click();
  await expect(panel.getByRole('status')).toContainText('Your previous write is not visible yet');
  await panel.getByLabel('Backup revision',{exact:true}).selectOption('1');await panel.getByRole('button',{name:'Inspect backup revision'}).click();
  await expect(panel.getByRole('status')).toHaveText('Verified revision 1: Treasure Run');
  const uncertainNote=panel.getByText('A previous backup write is still unverified.',{exact:false});
  await expect(uncertainNote).toBeVisible();
  const restore=panel.getByRole('button',{name:'Restore as new backup'});
  dismissNextHostDialog=true;
  await restore.click();
  expect(hostPrompts.at(-1)).toMatch(/previous backup write may still be processing.+Attempt another write anyway/);
  expect(writeAttempts).toBe(initialWrites+1);
  expect(await store.list('a','game')).toHaveLength(2);
  await expect(uncertainNote).toBeVisible();
  fault='lose-receipt';await restore.click();
  await expect(panel.getByRole('status')).toHaveText('Restored as backup revision 3.');
  await expect(uncertainNote).toHaveCount(0);
  expect(writeAttempts).toBe(initialWrites+2);
  expect((await store.read('a','game',3)).sha).toBe((await store.read('a','game',1)).sha);await expect(page.locator('header')).toContainText('Sky Steps');
  await panel.getByRole('button',{name:'Inspect backup revision'}).click();await expect(panel.getByRole('status')).toHaveText('Verified revision 3: Treasure Run');
  await panel.getByRole('button',{name:'Open verified backup'}).click();await expect(page.locator('header')).toContainText('Treasure Run');
  // The write commits, but verification cannot see the index on its first read.
  // The editor verifies the exact previous payload on refresh without a second PUT.
  const beforeRetry=writeAttempts;fault='fail-verification';
  await panel.getByRole('button',{name:'Save current backup'}).click();
  await expect(panel.getByRole('alert')).toContainText('Backup write could not be verified');
  await panel.getByRole('button',{name:'Refresh backup history'}).click();
  await expect(panel.getByRole('status')).toHaveText('Verified the contents of your previous write at backup revision 4.');
  await expect(panel.getByLabel('Backup revision',{exact:true})).toHaveValue('4');
  await expect(uncertainNote).toHaveCount(0);
  expect(writeAttempts).toBe(beforeRetry+1);
  // Concurrent write bypasses this browser's cached head; the UI must reject it and require refresh.
  await store.restore('a','game',1,4);await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('alert')).toContainText('Remote history changed');
  await expect(panel.getByRole('button',{name:'Save current backup'})).toHaveCount(0);
  await guest.goto(editor+'/?advanced');const other=guest.getByRole('group',{name:'Cloud backups',exact:true});await other.getByText('Connect private backup service').click();
  await other.getByLabel('Backup access token').fill(b);await other.getByRole('button',{name:'Refresh backup history'}).click();await expect(other.getByRole('status')).toHaveText('No backup revisions yet.');
  await other.getByLabel('Backup access token').fill(reader);await other.getByRole('button',{name:'Refresh backup history'}).click();await expect(other.getByRole('status')).toHaveText('Loaded 5 backup revisions.');
  await other.getByRole('button',{name:'Save current backup'}).click();await expect(other.getByRole('alert')).toContainText('Backup write permission denied');
  await panel.getByRole('button',{name:'Clear backup credentials'}).click();await expect(panel.getByLabel('Backup access token')).toHaveValue('');
  const local=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));expect(local).not.toContain(a);expect(local).not.toContain(b);
  // The archive deliberately survives disconnect and reload, preserves the
  // original title, and only opens after the user chooses the library copy.
  await page.getByRole('button',{name:'Load Sky Steps'}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await page.reload();
  await expect(page.locator('header')).toContainText('Sky Steps');
  await expect(row.getByText(libraryLabel,{exact:true})).toBeVisible();
  await row.getByRole('button',{name:'Open',exact:true}).click();
  await expect(page.locator('header')).toContainText('Treasure Run');
  await expect(page.locator('header')).not.toContainText('(backup r1)');
 }finally{
  // A timed-out or closed browser must not prevent closing either HTTP server.
  try{await Promise.allSettled([guestContext.close(),hostContext.close()]);}finally{
   try{await vite.close();}finally{api.closeAllConnections();await new Promise<void>((resolve,reject)=>api.close(error=>error?reject(error):resolve()));}
  }
 }
});

test('stalled backup operations can be cancelled or cleared without applying late history',async({page})=>{
 await page.goto('/?advanced');
 const panel=page.getByRole('group',{name:'Cloud backups',exact:true});
 await panel.getByText('Connect private backup service').click();
 const token=panel.getByLabel('Backup access token'),refresh=panel.getByRole('button',{name:'Refresh backup history'});
 const url='**/v1/projects/game/revisions';
 const stall=async()=>{
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  let started!:()=>void;const hit=new Promise<void>(resolve=>{started=resolve;});
  await page.route(url,async route=>{started();await gate;await route.fulfill({json:{revisions:[{revision:1,sha:'a'.repeat(64)}]}}).catch(()=>{});},{times:1});
  return {hit,release};
 };
 await token.fill('test-token');
 const first=await stall();try{
  await refresh.click();await first.hit;
  await expect(refresh).toBeDisabled();
  await panel.getByRole('button',{name:'Cancel backup request'}).click();
  await expect(panel.getByRole('alert')).toContainText('Backup request cancelled');
  await expect(refresh).toBeEnabled();
 }finally{first.release();}
 const second=await stall();try{
  await refresh.click();await second.hit;
  await panel.getByRole('button',{name:'Clear backup credentials'}).click();
  await expect(token).toHaveValue('');
  await expect(panel.getByRole('button',{name:'Save current backup'})).toHaveCount(0);
 }finally{second.release();}
 await page.route(url,route=>route.fulfill({json:{revisions:[]}}),{times:1});
 await token.fill('replacement-token');await refresh.click();
 await expect(panel.getByRole('status')).toHaveText('No backup revisions yet.');
 await expect(panel.getByRole('combobox',{name:'Backup revision'})).toHaveCount(0);
});

test('refresh detects a different committed revision and changing credentials forgets an uncertain receipt',async({page})=>{
 const base='**/v1/projects/game/revisions';
 let showCompeting=false,writes=0,reads=0;
 await page.route(base,async route=>{
  if(route.request().method()==='PUT'){writes++;await route.fulfill({status:503,json:{error:'Fixture write unavailable'}});return;}
  reads++;await route.fulfill({json:{revisions:showCompeting?[{revision:1,sha:'f'.repeat(64)}]:[]}});
 });
 await page.goto('/?advanced');
 const panel=page.getByRole('group',{name:'Cloud backups',exact:true});
 await panel.getByText('Connect private backup service').click();
 const token=panel.getByLabel('Backup access token'),refresh=panel.getByRole('button',{name:'Refresh backup history'});
 page.on('dialog',dialog=>void dialog.accept());
 await token.fill('fixture-one');await refresh.click();await expect(panel.getByRole('status')).toHaveText('No backup revisions yet.');
 await panel.getByRole('button',{name:'Save current backup'}).click();
 await expect(panel.getByRole('alert')).toContainText('Backup write could not be verified');
 showCompeting=true;await refresh.click();await expect(panel.getByRole('status')).toHaveText('Revision 1 contains different content. Inspect it before retrying.');
 showCompeting=false;await refresh.click();await expect(panel.getByRole('status')).toHaveText('No backup revisions yet.');
 await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('alert')).toContainText('Backup write could not be verified');
 await token.fill('fixture-two');showCompeting=true;await refresh.click();await expect(panel.getByRole('status')).toHaveText('Loaded 1 backup revision.');
 expect(writes).toBe(2);expect(reads).toBe(4);
});
