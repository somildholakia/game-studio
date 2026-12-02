import {it,expect} from 'vitest';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {once} from 'node:events';
import {entity} from '../core/project';
import {createRaceMatch} from './raceMatch';
import {createMatchmaker,createMatchmakingServer,createPrincipalAdmission} from '../../server/matchmaking.mjs';
import {createJwtBackupAuthenticator} from '../../server/backup-jwt.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key={...publicKey.export({format:'jwk'}),kid:'race-key',alg:'RS256',use:'sig'};
const issuer='https://identity.example.test/',audience='studio-race';
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(sub,patch={}){const raw=encode({alg:'RS256',typ:'at+jwt',kid:key.kid})+'.'+encode({iss:issuer,aud:audience,sub,iat:100,exp:400,scope:'race:play',...patch});return 'Bearer '+raw+'.'+sign('RSA-SHA256',Buffer.from(raw),privateKey).toString('base64url');}
const subjects=[{sub:'alice',tenant:'red',name:'Alice'},{sub:'bob',tenant:'red',name:'Bob'},{sub:'eve',tenant:'blue',name:'Eve'},{sub:'dan',tenant:'red',name:'Dan'}];
const project=JSON.stringify({version:1,name:'Test course',entities:[{...entity('box'),role:'player',position:[0,.75,0]},{...entity('sphere'),role:'collectible',position:[2,.75,0]},{...entity('box'),role:'goal',position:[4,.75,0]}]});
const input={x:1,z:0,jump:false};
it('pairs only authenticated tenant/course peers and rejects stolen tickets, forged claims, and replay',async()=>{
 let time=0;
 const matchmaker=createMatchmaker({createMatch:createRaceMatch,courses:[{id:'course',project},{id:'other',project}],now:()=>time});
 const authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[key]},subjects,purpose:'race',now:()=>200});
 const server=createMatchmakingServer({matchmaker,authenticate,autoTick:false});server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/v1/matchmaking';
 const request=async (auth,body)=>{const r=await fetch(base,{method:'POST',headers:{...(auth?{Authorization:auth}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
 const join={action:'join',course:'course'};
 try{
  expect((await request(null,join)).status).toBe(401);
  expect((await request(token('alice',{scope:'backup:read'}),join)).status).toBe(401);
  expect((await request(token('alice',{aud:'wrong'}),join)).status).toBe(401);
  expect((await request(token('unknown'),join)).status).toBe(401);
  const a=(await request(token('alice',{tenant:'blue',name:'Fake'}),join)).body;expect(a.phase).toBe('queued');
  expect((await request(token('alice'),join)).body.ticket).toBe(a.ticket);
  const e=(await request(token('eve',{tenant:'red'}),join)).body;expect(e.phase).toBe('queued');
  const d=(await request(token('dan'),{action:'join',course:'other'})).body;expect(d.phase).toBe('queued');
  const b=(await request(token('bob'),join)).body;expect(b.phase).toBe('matched');
  const getA=()=>request(token('alice'),{action:'poll',ticket:a.ticket});
  const first=(await getA()).body;expect(first.snapshot).toEqual(b.snapshot);expect(first.snapshot.racers.map(r=>r.name)).toEqual(['Alice','Bob']);
  expect(first.projectSha).toBe(createHash('sha256').update(first.project).digest('hex'));
  const compact=await request(token('alice'),{action:'poll',ticket:a.ticket,knownProjectSha:first.projectSha});expect(compact.status).toBe(200);expect(compact.body.project).toBeUndefined();expect(compact.body.snapshot).toEqual(first.snapshot);
  const stale=await request(token('alice'),{action:'poll',ticket:a.ticket,knownProjectSha:'0'.repeat(64)});expect(stale.body.project).toBe(first.project);
  expect((await request(token('alice'),{action:'poll',ticket:a.ticket,knownProjectSha:'bad'})).status).toBe(400);
  for(const who of ['bob','eve','dan'])expect((await request(token(who),{action:'poll',ticket:a.ticket})).status).toBe(404);
  expect((await request(token('alice'),{action:'input',ticket:a.ticket,sequence:0,input,position:[999,0,0]})).status).toBe(400);
  expect((await request(token('alice'),{action:'input',ticket:a.ticket,sequence:0,input})).status).toBe(200);
  expect((await request(token('alice'),{action:'input',ticket:a.ticket,sequence:0,input})).status).toBe(400);
  for(let i=0;i<60;i++){if(i===30)expect((await request(token('alice'),{action:'input',ticket:a.ticket,sequence:1,input})).status).toBe(200);time+=1000/60;matchmaker.pump();}
  const final=(await getA()).body;expect(final.snapshot.phase).toBe('finished');expect(final.snapshot.winnerId).toBe(first.id);
  expect((await request(token('bob'),{action:'poll',ticket:b.ticket})).body.snapshot).toEqual(final.snapshot);
  expect((await request(token('eve'),{action:'poll',ticket:e.ticket})).body.phase).toBe('queued');
  expect((await request(token('alice'),{action:'leave',ticket:a.ticket})).body.phase).toBe('left');
  expect((await getA()).status).toBe(404);
  time+=31000;matchmaker.pump();expect(matchmaker.counts()).toEqual({tickets:0,matches:0,queues:0});
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
it('enforces tenant and global capacity, rejects switching queue without leaving',()=>{
 let time=0;const m=createMatchmaker({createMatch:createRaceMatch,courses:[{id:'course',project},{id:'other',project}],now:()=>time,maxTickets:2,maxPerTenant:1});
 const a={tenant:'red',subject:'a',name:'A'},b={tenant:'red',subject:'b',name:'B'},c={tenant:'blue',subject:'c',name:'C'};
 const j={action:'join',course:'course'},first=m.handle(a,j);
 expect(first.status).toBe(200);expect(m.handle(a,{action:'join',course:'other'}).status).toBe(409);expect(m.handle(b,j).status).toBe(429);expect(m.handle(c,j).status).toBe(200);
 time+=31000;m.pump();expect(m.counts().tickets).toBe(0);expect(m.handle(b,j).status).toBe(200);
});

it('bounds authenticated admission independently by tenant and subject without quota-reset eviction',()=>{
 let time=0;const admit=createPrincipalAdmission({now:()=>time,limit:2,windowMs:100,maxPrincipals:2});
 const a={tenant:'red',subject:'a'},b={tenant:'blue',subject:'a'},c={tenant:'red',subject:'c'};
 expect(admit(a)).toBe(true);expect(admit(a)).toBe(true);expect(admit(a)).toBe(false);
 expect(admit(b)).toBe(true);expect(admit(c)).toBe(false);expect(admit(a)).toBe(false);
 time=100;expect(admit(c)).toBe(true);expect(admit(a)).toBe(true);expect(admit(b)).toBe(false);
});
it('enforces admission over actual authenticated HTTP before calling the matchmaker',async()=>{
 const authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[key]},subjects,purpose:'race',now:()=>200});
 const matchmaker=createMatchmaker({createMatch:createRaceMatch,courses:[{id:'course',project}],now:()=>0});
 const server=createMatchmakingServer({matchmaker,authenticate,autoTick:false,admit:createPrincipalAdmission({now:()=>0,limit:1})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url='http://127.0.0.1:'+server.address().port+'/v1/matchmaking';
  const join=who=>fetch(url,{method:'POST',headers:{Authorization:token(who),'Content-Type':'application/json'},body:JSON.stringify({action:'join',course:'course'})});
  for(const [who,status] of [['alice',200],['alice',429],['eve',200]]){const response=await join(who);expect(response.status).toBe(status);await response.json();}
  expect(matchmaker.counts().tickets).toBe(2);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

it('bounds aggregate tenant admission across identities without starving another tenant or allocating rejected principals',()=>{
 let time=0;const admit=createPrincipalAdmission({now:()=>time,limit:3,tenantLimit:4,windowMs:100,maxPrincipals:4,maxTenants:2});
 const p=(tenant,subject)=>({tenant,subject});
 for(let i=0;i<3;i++)expect(admit(p('red','a'))).toBe(true);
 expect(admit(p('red','a'))).toBe(false);expect(admit(p('red','b'))).toBe(true);
 for(let i=0;i<20;i++)expect(admit(p('red','extra'+i))).toBe(false);
 expect(admit(p('blue','a'))).toBe(true);expect(admit(p('green','a'))).toBe(false);
 time=100;expect(admit(p('green','a'))).toBe(true);expect(admit(p('red','c'))).toBe(true);
});
it('applies aggregate tenant quota over signed HTTP before queue allocation',async()=>{
 const authenticate=createJwtBackupAuthenticator({issuer,audience,jwks:{keys:[key]},subjects,purpose:'race',now:()=>200});
 const matchmaker=createMatchmaker({createMatch:createRaceMatch,courses:[{id:'course',project}],now:()=>0});
 const server=createMatchmakingServer({matchmaker,authenticate,autoTick:false,admit:createPrincipalAdmission({now:()=>0,limit:10,tenantLimit:1})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url='http://127.0.0.1:'+server.address().port+'/v1/matchmaking';
  for(const [who,status] of [['alice',200],['bob',429],['eve',200]]){
   const response=await fetch(url,{method:'POST',headers:{Authorization:token(who),'Content-Type':'application/json'},body:JSON.stringify({action:'join',course:'course'})});
   expect(response.status).toBe(status);await response.json();
  }
  expect(matchmaker.counts()).toEqual({tickets:2,matches:0,queues:2});
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

it('validates tenant-scoped course configuration and supports a tenant with no entitled courses',()=>{
 for(const tenants of [[],null,'red',['red','red'],['../red'],[undefined],Array(1),Array.from({length:129},(_,i)=>'t'+i)]){
  expect(()=>createMatchmaker({createMatch:createRaceMatch,courses:[{id:'private-track',project,tenants}]})).toThrow('Invalid course tenants');
 }
 const config={id:'private-track',project,tenants:['red']};
 const match=createMatchmaker({createMatch:createRaceMatch,courses:[config]});
 config.tenants.push('blue');
 const red={tenant:'red',subject:'alice',name:'Alice'},blue={tenant:'blue',subject:'eve',name:'Eve'};
 expect(match.handle(red,{action:'courses'}).body).toEqual({courses:['private-track']});
 expect(match.handle(blue,{action:'courses'}).body).toEqual({courses:[]});
 expect(match.handle(blue,{action:'join',course:'private-track'}).status).toBe(404);
 expect(match.counts()).toEqual({tickets:0,matches:0,queues:0});
});
