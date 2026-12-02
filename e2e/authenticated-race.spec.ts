import {test,expect} from '@playwright/test';
import {preview} from 'vite';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {createRaceMatch} from '../src/runtime/raceMatch';
import {createMatchmaker,createMatchmakingServer} from '../server/matchmaking.mjs';
import {createJwtBackupAuthenticator} from '../server/backup-jwt.mjs';
test('authenticated editor clients join a shared course with verified identity and restore authored scenes on leave',async({browser})=>{
 test.setTimeout(120000);
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),key={...publicKey.export({format:'jwk'}),kid:'race',alg:'RS256',use:'sig'};
 const issuer='https://identity.example.test/',audience='studio-race';
 const encode=(v:object)=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const token=(sub:string)=>{const now=Math.floor(Date.now()/1000),raw=encode({alg:'RS256',typ:'at+jwt',kid:'race'})+'.'+encode({iss:issuer,aud:audience,sub,iat:now,exp:now+600,scope:'race:play'});return raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');};
 const object=(id:string,role:string,position:number[])=>({id,name:id,kind:'box',role,position,rotation:[0,0,0],scale:[1,1,1],color:'#55aacc'});
 const project=JSON.stringify({version:1,name:'Authenticated course',entities:[object('spawn','player',[0,.75,0]),object('gem','collectible',[2,.75,0]),object('exit','goal',[4,.75,0])]});
 const matchmaker=createMatchmaker({createMatch:createRaceMatch,courses:[{id:'public-track',project},{id:'training',project,tenants:['red']},{id:'other-tenant',project,tenants:['blue']}]});
 const authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[key]},subjects:[{sub:'a',tenant:'red',name:'Alice'},{sub:'b',tenant:'red',name:'Bob'}],purpose:'race'});
 const api=createMatchmakingServer({matchmaker,authenticate});api.listen(0,'127.0.0.1');await once(api,'listening');
 const address=api.address();if(!address||typeof address==='string')throw Error('Missing matchmaking address');
 const vite=await preview({configFile:false,logLevel:'silent',preview:{host:'127.0.0.1',port:0,proxy:{'/v1/matchmaking':'http://127.0.0.1:'+address.port}}});
 const va=vite.httpServer.address();if(!va||typeof va==='string')throw Error('Missing editor address');
 const origin='http://127.0.0.1:'+va.port;
 const ca=await browser.newContext(),cb=await browser.newContext(),a=await ca.newPage(),b=await cb.newPage();
 try{
  for(const page of [a,b]){
   await page.goto(origin);await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'▶ Play',exact:true}).click();
   await page.getByRole('button',{name:'Use shared race tools'}).click();await page.getByRole('button',{name:'Use authenticated matchmaking'}).click();
  }
  const pa=a.getByRole('group',{name:'Authenticated matchmaking'}),pb=b.getByRole('group',{name:'Authenticated matchmaking'});
  await pa.getByLabel('Matchmaking access token').fill(token('a'));
  await a.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  await expect(pa.getByLabel('Matchmaking access token')).toHaveValue('');
  for(const [panel,sub] of [[pa,'a'],[pb,'b']] as const){
   await panel.getByLabel('Matchmaking access token').fill(token(sub));
   await panel.getByRole('button',{name:'Find race courses'}).click();
   const catalog=panel.getByLabel('Available race courses');
   await expect(catalog.getByRole('option',{name:'public-track'})).toHaveCount(1);
   await expect(catalog.getByRole('option',{name:'training'})).toHaveCount(1);
   await expect(catalog.getByRole('option',{name:'other-tenant'})).toHaveCount(0);
   await catalog.selectOption('training');
   await panel.getByRole('button',{name:'Join authenticated race'}).click();
   if(sub==='a')await expect(pa.getByRole('status')).toHaveText('Waiting for an authenticated opponent');
  }
  await expect(pa.getByRole('status')).toHaveText('Authenticated race running');await expect(pb.getByRole('status')).toHaveText('Authenticated race running');
  await a.bringToFront();await pa.getByRole('button',{name:'Focus race viewport'}).click();await a.keyboard.down('d');
  try{await expect(pa.getByRole('status')).toHaveText('Race finished: You won',{timeout:15000});}finally{await a.keyboard.up('d');}
  await expect(pb.getByRole('status')).toHaveText('Race finished: Alice',{timeout:15000});
  await pb.getByRole('button',{name:'Leave authenticated race'}).click();await expect(b.locator('.game-hud')).toContainText('Collectibles 0 / 2');
  await pb.getByRole('button',{name:'Clear matchmaking credentials'}).click();await expect(pb.getByLabel('Matchmaking access token')).toHaveValue('');
  await b.getByRole('button',{name:'■ Stop',exact:true}).click();await expect(b.locator('header')).toContainText('Treasure Run');
  // Simulate a persisted page transition; the actual browser cache and physical
  // device lifecycle still require separate acceptance testing.
  await a.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  await expect(pa.getByLabel('Matchmaking access token')).toHaveValue('');
  await expect(pa.getByRole('button',{name:'Join authenticated race'})).toBeDisabled();
  await expect(pa.getByLabel('Available race courses')).toHaveCount(0);
  await expect(a.locator('.game-hud')).toContainText('Collectibles 0 / 2');
 }finally{try{await Promise.allSettled([ca.close(),cb.close()]);}finally{try{await vite.close();}finally{api.closeAllConnections();await new Promise<void>(resolve=>api.close(()=>resolve()));}}}
});
