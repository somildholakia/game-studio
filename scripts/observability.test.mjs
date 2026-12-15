import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createServer} from 'node:http';
import {createObservability} from '../server/observability.mjs';
test('bounds samples, records status and aborts exactly once, never retains arbitrary request data',()=>{
 let time=0;const o=createObservability({now:()=>time});
 function start(path='/api/ai/plan?apiKey=private-secret'){
 const res=new EventEmitter();res.statusCode=200;res.writableFinished=false;o.middleware({url:path,headers:{authorization:'private-secret'}},res,()=>{});return res;
 }
 const a=start();assert.equal(o.snapshot().routes['/api/ai/plan'].active,1);time=10;a.writableFinished=true;a.emit('finish');a.emit('close');
 const b=start();b.statusCode=429;time=20;b.emit('finish');b.emit('close');
 const c=start();c.statusCode=502;time=30;c.emit('finish');const d=start();d.emit('close');
 for(let i=0;i<300;i++){const res=start();time++;res.emit('finish');}
 start('/other?private-secret');const s=o.snapshot(),row=s.routes['/api/ai/plan'];
 assert.equal(row.requests,304);assert.equal(row.ok,301);assert.equal(row.clientErrors,1);assert.equal(row.rateLimited,1);assert.equal(row.serverErrors,1);assert.equal(row.aborted,1);assert.equal(row.active,0);assert.equal(row.samples,256);assert.equal(row.p95Ms,1);assert.ok(!JSON.stringify(s).includes('private-secret'));
});
test('loopback metrics endpoint rejects cross-origin access and reports aggregates',async t=>{
 const o=createObservability(),server=createServer((req,res)=>o.middleware(req,res,()=>{res.writeHead(429);res.end('limited');}));
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const origin='http://127.0.0.1:'+server.address().port;
 async function post(path,header=origin){return fetch(origin+path,{method:'POST',headers:{Origin:header,'Content-Type':'application/json'},body:'{}'});}
 await (await post('/api/rooms?private-secret')).text();
 assert.equal((await post('/api/local/metrics','https://bad.example')).status,403);
 const response=await post('/api/local/metrics');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');const s=await response.json();assert.equal(s.routes['/api/rooms'].rateLimited,1);assert.equal(s.routes['/api/rooms'].active,0);assert.ok(!JSON.stringify(s).includes('private-secret'));
});

import {attachPrivateObservability,startPrivateMetrics,validateMetricsInterval} from '../server/observability.mjs';
test('private service aggregate observes real HTTP without exposing paths or credentials',async t=>{
 const server=createServer((req,res)=>{res.writeHead(req.method==='GET'?429:201);res.end('{}');});
 const metrics=attachPrivateObservability(server,'backup');server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const url='http://127.0.0.1:'+server.address().port+'/v1/projects/private-project/revisions?secret=private-secret';
 for(const method of ['GET','PUT']){const response=await fetch(url,{method,headers:{Authorization:'Bearer private-token'},...(method==='PUT'?{body:'private-body'}:{})});await response.text();}
 const row=metrics.snapshot();assert.equal(row.service,'backup');assert.equal(row.requests,2);assert.equal(row.active,0);assert.equal(row.ok,1);assert.equal(row.rateLimited,1);assert.equal(row.samples,2);assert.ok(row.p95Ms>=0);for(const secret of ['private-project','private-secret','private-token','private-body'])assert.ok(!JSON.stringify(row).includes(secret));
 assert.equal(validateMetricsInterval(),0);assert.equal(validateMetricsInterval(10000),10000);assert.throws(()=>validateMetricsInterval(1));assert.throws(()=>validateMetricsInterval(3600001));assert.equal(startPrivateMetrics(server,metrics,0),undefined);
});

test('private telemetry releases an interrupted HTTP stream exactly once and continues serving requests',async t=>{
 let closed;const streamClosed=new Promise(resolve=>{closed=resolve;});
 const server=createServer((req,res)=>{
  if(req.url==='/stream'){res.once('close',closed);res.writeHead(200);res.write('partial');return;}
  res.writeHead(204);res.end();
 });
 const metrics=attachPrivateObservability(server,'ai');
 server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const base='http://127.0.0.1:'+server.address().port;
 const cancel=new AbortController();
 const response=await fetch(base+'/stream',{signal:cancel.signal});
 const reader=response.body.getReader();await reader.read();assert.equal(metrics.snapshot().active,1);
 cancel.abort();await streamClosed;await reader.cancel().catch(()=>{});
 const after=metrics.snapshot();assert.equal(after.active,0);assert.equal(after.aborted,1);assert.equal(after.ok,0);assert.equal(after.samples,1);
 await (await fetch(base+'/healthy')).arrayBuffer();
 assert.equal(metrics.snapshot().ok,1);assert.equal(metrics.snapshot().aborted,1);assert.equal(metrics.snapshot().requests,2);
});

test('opt-in operator reports sample actual process resources and stop when the service closes',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const server=createServer((_req,res)=>{res.writeHead(204);res.end();});
 const metrics=attachPrivateObservability(server,'matchmaking'),reports=[];
 server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const close=()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
 t.after(async()=>{if(server.listening)await close();});
 startPrivateMetrics(server,metrics,0,row=>reports.push(row));
 t.mock.timers.tick(10000);assert.equal(reports.length,0);
 startPrivateMetrics(server,metrics,10000,row=>reports.push(row));
 await (await fetch('http://127.0.0.1:'+server.address().port+'/example?private-identifier')).arrayBuffer();
 for(let tick=0;tick<4;tick++)await new Promise(resolve=>setTimeout(resolve,25));
 t.mock.timers.tick(10000);assert.equal(reports.length,1);
 const row=reports[0],sample=row.process;
 assert.equal(row.service,'matchmaking');assert.equal(row.ok,1);assert.equal(row.requests,1);
 assert.ok(sample.rssBytes>0);assert.ok(sample.windowMs>0);
 assert.ok(Number.isFinite(sample.cpuPercentOfOneCore)&&sample.cpuPercentOfOneCore>=0);
 assert.ok(sample.eventLoopUtilization>=0&&sample.eventLoopUtilization<=1);
 assert.ok(Number.isFinite(sample.eventLoopDelayP95Ms)&&sample.eventLoopDelayP95Ms>0);
 assert.ok(!JSON.stringify(row).includes('private-identifier'));
 await close();t.mock.timers.tick(30000);assert.equal(reports.length,1);
});
