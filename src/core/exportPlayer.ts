const UNAVAILABLE='Could not load the game player. Check your connection and try exporting again.';

/** Read the same compiled player for either export, without executing it in the editor. */
export function createExportPlayerLoader(url:string,fetchAsset:typeof fetch=globalThis.fetch,timeoutMs=45_000){
 let shared:Promise<Uint8Array<ArrayBuffer>>|undefined,retry=false;
 return function loadPlayer(){
  if(shared)return shared;
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),timeoutMs);
  shared=(async()=>{
   const response=await fetchAsset(url,{mode:'same-origin',cache:retry?'reload':'default',signal:abort.signal});
   if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error(UNAVAILABLE);
   const bytes=new Uint8Array(await response.arrayBuffer());
   // A missing asset on a static host may return the app shell with a successful HTTP status.
   if(!bytes.length||new TextDecoder().decode(bytes.subarray(0,256)).trimStart().startsWith('<'))throw Error(UNAVAILABLE);
   return bytes;
  })().catch(()=>{
   retry=true;shared=undefined;
   throw Error(UNAVAILABLE);
  }).finally(()=>clearTimeout(timer));
  return shared;
 };
}
