import {test,expect} from '@playwright/test';
import {preview} from 'vite';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createBackupServer} from '../server/backup-api.mjs';
import {createBackupStore} from '../server/backup-store.mjs';
import {createJwtBackupAuthenticator} from '../server/backup-jwt.mjs';
test('editor saves, verifies, restores and isolates private backup history over real HTTP',async({browser})=>{
 test.setTimeout(120000);
 const root=await mkdtemp(join(tmpdir(),'studio-cloud-e2e-'));
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'current',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='studio-backup';
 const store=createBackupStore(root),authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[jwk]},subjects:[{sub:'a',tenant:'a',write:true},{sub:'b',tenant:'b',write:true},{sub:'reader',tenant:'a',write:false}]});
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
 const dialogs=(p:typeof page)=>p.on('dialog',d=>void d.accept());dialogs(page);dialogs(guest);
 try{
  await page.goto(editor);await page.getByRole('button',{name:'Load Treasure Run'}).click();
  const panel=page.getByRole('group',{name:'Cloud backups',exact:true});await panel.getByText('Connect private backup service').click();
  await panel.getByLabel('Backup access token').fill(a);await panel.getByRole('button',{name:'Refresh backup history'}).click();
  await expect(panel.getByRole('status')).toHaveText('No backup revisions yet.');
  await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('status')).toHaveText('Saved backup revision 1.');
  await page.getByRole('button',{name:'Load Sky Steps'}).click();
  await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('status')).toHaveText('Saved backup revision 2.');
  await expect(panel.getByRole('combobox',{name:'Backup revision',exact:true})).toHaveValue('2');await panel.getByLabel('Backup revision',{exact:true}).selectOption('1');await panel.getByRole('button',{name:'Inspect backup revision'}).click();
  await expect(panel.getByRole('status')).toHaveText('Verified revision 1: Treasure Run');
  await panel.getByRole('button',{name:'Restore as new backup'}).click();await expect(panel.getByRole('status')).toHaveText('Restored as backup revision 3.');
  expect(store.read('a','game',3).sha).toBe(store.read('a','game',1).sha);await expect(page.locator('header')).toContainText('Sky Steps');
  await panel.getByRole('button',{name:'Inspect backup revision'}).click();await expect(panel.getByRole('status')).toHaveText('Verified revision 3: Treasure Run');
  await panel.getByRole('button',{name:'Open verified backup'}).click();await expect(page.locator('header')).toContainText('Treasure Run');
  // Concurrent write bypasses this browser's cached head; the UI must reject it and require refresh.
  store.restore('a','game',1,3);await panel.getByRole('button',{name:'Save current backup'}).click();await expect(panel.getByRole('alert')).toContainText('Remote history changed');
  await expect(panel.getByRole('button',{name:'Save current backup'})).toHaveCount(0);
  await guest.goto(editor);const other=guest.getByRole('group',{name:'Cloud backups',exact:true});await other.getByText('Connect private backup service').click();
  await other.getByLabel('Backup access token').fill(b);await other.getByRole('button',{name:'Refresh backup history'}).click();await expect(other.getByRole('status')).toHaveText('No backup revisions yet.');
  await other.getByLabel('Backup access token').fill(reader);await other.getByRole('button',{name:'Refresh backup history'}).click();await expect(other.getByRole('status')).toHaveText('Loaded 4 backup revisions.');
  await other.getByRole('button',{name:'Save current backup'}).click();await expect(other.getByRole('alert')).toContainText('Backup write permission denied');
  await panel.getByRole('button',{name:'Clear backup credentials'}).click();await expect(panel.getByLabel('Backup access token')).toHaveValue('');
  const local=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));expect(local).not.toContain(a);expect(local).not.toContain(b);
 }finally{
  // A timed-out or closed browser must not prevent closing either HTTP server or removing the fixture.
  try{await Promise.allSettled([guestContext.close(),hostContext.close()]);}finally{
   try{await vite.close();}finally{api.closeAllConnections();await new Promise<void>((resolve,reject)=>api.close(error=>error?reject(error):resolve()));await rm(root,{recursive:true,force:true});}
  }
 }
});

test('stalled backup operations can be cancelled or cleared without applying late history',async({page})=>{
 await page.goto('/');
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
