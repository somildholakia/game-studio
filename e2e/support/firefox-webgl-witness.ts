import {test as base,type ConsoleMessage,type Page,type TestInfo} from '@playwright/test';

const maxEntries=24;
const bounded=(text:string)=>text.replace(/\s+/g,' ').slice(0,320);
type CreationEvent={ms:number;message:string};
type WitnessWindow=Window&{__gameStudioWebGLErrors?:CreationEvent[]};

/** Install listeners only. Never acquire a context or warm up the pass path. */
export async function observeWebGL(page:Page){
 const consoleEvents:{ms:number;message:string}[]=[];
 const started=Date.now();
 const receive=(message:ConsoleMessage)=>{
  const text=message.text();
  if(consoleEvents.length<maxEntries&&/FEATURE_FAILURE_WEBGL|Exhausted GL driver|WebGL context could not/i.test(text))
   consoleEvents.push({ms:Date.now()-started,message:bounded(text)});
 };
 page.on('console',receive);
 await page.addInitScript(limit=>{
  const target=window as WitnessWindow;
  const events:CreationEvent[]=[];
  target.__gameStudioWebGLErrors=events;
  window.addEventListener('webglcontextcreationerror',event=>{
   if(events.length>=limit)return;
   const message=(event as WebGLContextEvent).statusMessage;
   events.push({ms:Math.round(performance.now()),message:typeof message==='string'?message.replace(/\s+/g,' ').slice(0,320):''});
  },true);
 },maxEntries);
 return {
  async attachFailure(info:TestInfo){
   page.off('console',receive);
   let timer:ReturnType<typeof setTimeout>|undefined;
   let observation:unknown;
   try{
    observation=await Promise.race([
     page.evaluate(()=>{
      const target=window as WitnessWindow;
      const beforeProbe=target.__gameStudioWebGLErrors?.slice()??[];
      const editorCanvas=document.querySelector<HTMLCanvasElement>('canvas[aria-label="3D game viewport"]');
      const play=[...document.querySelectorAll<HTMLButtonElement>('header button')].find(b=>b.textContent?.trim()==='▶ Play');
      // This disposable native call runs after the original test has already failed, in the same still-open page.
      const canvas=document.createElement('canvas');
      canvas.width=32;canvas.height=32;
      let nativeError:string|null=null;
      canvas.addEventListener('webglcontextcreationerror',event=>{
       nativeError=(event as WebGLContextEvent).statusMessage.slice(0,320);
      });
      const gl=canvas.getContext('webgl2');
      const debug=gl?.getExtension('WEBGL_debug_renderer_info');
      return {beforeProbe,documentReady:document.readyState,visibility:document.visibilityState,
       editorCanvasPresent:!!editorCanvas,playDisabled:play?.disabled??null,
       native:{created:!!gl,message:nativeError,renderer:debug?String(gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL)).slice(0,320):null}};
     }),
     new Promise(resolve=>{timer=setTimeout(()=>resolve({unavailable:'same-page diagnostic deadline reached'}),4000);}),
    ]);
   }catch{
    observation={unavailable:'original browser page was no longer evaluable'};
   }finally{if(timer)clearTimeout(timer);}
   await info.attach('firefox-same-page-webgl.json',{contentType:'application/json',body:JSON.stringify({
    schema:1,stage:'same-page native sample after original test failure; console and creation events were observed passively before the probe',
    runner:{os:process.env.ImageOS??null,imageVersion:process.env.ImageVersion??null,revision:process.env.GITHUB_SHA??null},
    originalStatus:info.status,consoleEvents,observation
   },null,2)});
  },
  detach(){page.off('console',receive);},
 };
}

export const test=base.extend<{webGLWitness:void}>({
 webGLWitness:[async({page,browserName},use,info)=>{
  if(browserName!=='firefox'){await use();return;}
  let witness:Awaited<ReturnType<typeof observeWebGL>>;
  try{witness=await observeWebGL(page);}catch{
   console.log('Firefox passive WebGL observation could not be installed.');
   await use();return;
  }
  try{await use();}finally{
   if(info.status!==info.expectedStatus){
    // Never mask the original failure with an error in a diagnostic attachment.
    try{await witness.attachFailure(info);}catch{console.log('Firefox same-page WebGL diagnostic unavailable.');}
   }else witness.detach();
  }
 },{auto:true,timeout:9000}],
});
