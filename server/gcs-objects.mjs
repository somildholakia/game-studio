import {BackupError} from './backup-store.mjs';
const generation=v=>typeof v==='string'&&/^[1-9][0-9]{0,19}$/.test(v);
function unavailable(){throw new BackupError(503,'Object storage unavailable');}
function invalid(){throw new BackupError(500,'Object storage metadata is invalid');}
async function discard(response){try{await response.body?.cancel();}catch{}}
async function bounded(response,limit){
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit)){await discard(response);invalid();}
 if(!response.body)invalid();
 const reader=response.body.getReader(),parts=[];let count=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();invalid();}parts.push(Buffer.from(value));}}
 catch(e){if(e instanceof BackupError)throw e;unavailable();}
 finally{reader.releaseLock();}
 return Buffer.concat(parts,count);
}
/** Google Cloud Storage JSON API. Credentials come exclusively from a trusted server token supplier.
 * get returns an immutable generation snapshot; put is a compare-and-swap against that generation. */
export function createGcsObjectStore({bucket,accessToken,fetcher=fetch,timeoutMs=15000}){
 if(typeof bucket!=='string'||!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket)||typeof accessToken!=='function'||typeof fetcher!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('Invalid object storage configuration');
 const base='https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(bucket)+'/o/';
 const upload='https://storage.googleapis.com/upload/storage/v1/b/'+encodeURIComponent(bucket)+'/o';
 const keyPath=key=>{if(typeof key!=='string'||!key.length||key.length>1024||!/^studio\/[a-zA-Z0-9/_-]+(?:\.json)?$/.test(key)||key.includes('//'))throw Error('Invalid object key');return encodeURIComponent(key);};
 async function request(url,options={},outerSignal){
  // Include the credential supplier in the same per-request deadline. A stalled
  // workload-identity agent must not permanently occupy an HTTP admission slot.
  const deadline=AbortSignal.timeout(timeoutMs);
  const signal=outerSignal?AbortSignal.any([outerSignal,deadline]):deadline;
  if(signal.aborted)unavailable();
  let abort;
  try{const token=await Promise.race([Promise.resolve().then(()=>accessToken(signal)),new Promise((_,reject)=>{abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});})]);if(typeof token!=='string'||!token.length||token.length>8192||/[\x00-\x20\x7f]/.test(token))unavailable();
   if(signal.aborted)unavailable();
   return await fetcher(url,{...options,redirect:'error',signal,headers:{Authorization:'Bearer '+token,...options.headers}});
  }catch{unavailable();}finally{if(abort)signal.removeEventListener('abort',abort);}
 }
 return {
  async get(key,maxBytes,signal){
   if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('Invalid object limit');
   const path=base+keyPath(key);
   for(let attempt=0;attempt<3;attempt++){
    const meta=await request(path,{},signal);
    if(meta.status===404){await discard(meta);return null;}
    if(!meta.ok){await discard(meta);unavailable();}
    let m;try{m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(meta,32768)));}catch(e){if(e instanceof BackupError)throw e;invalid();}
    if(!generation(m?.generation)||typeof m.size!=='string'||!/^(?:0|[1-9][0-9]*)$/.test(m.size)||!Number.isSafeInteger(Number(m.size))||Number(m.size)>maxBytes)invalid();
    const response=await request(path+'?alt=media&generation='+m.generation,{},signal);
    if(response.status===404||response.status===412){await discard(response);continue;}
    if(!response.ok){await discard(response);unavailable();}
    const bytes=await bounded(response,maxBytes);
    if(bytes.length!==Number(m.size))invalid();
    return {bytes,version:m.generation};
   }unavailable();
  },
  async put(key,bytes,expectedVersion,signal){
   if(!Buffer.isBuffer(bytes)||!(expectedVersion===null||generation(expectedVersion)))throw Error('Invalid object update');
   const url=upload+'?uploadType=media&name='+keyPath(key)+'&ifGenerationMatch='+(expectedVersion??'0');
   const response=await request(url,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:bytes},signal);
   if(response.status===412){await discard(response);return false;}
   if(!response.ok){await discard(response);unavailable();}
   await discard(response);return true;
  }
 };
}
