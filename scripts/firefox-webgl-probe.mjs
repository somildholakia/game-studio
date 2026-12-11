import {writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

const conditions=[{name:'headless-1',headless:true},{name:'headless-2',headless:true},{name:'xvfb-headed',headless:false}];
const bounded=text=>String(text).replace(/\s+/g,' ').slice(0,512);

/** Start separate native browser processes. Do not import app or renderer code. */
export async function probeFirefox(firefox,env=process.env){
 const samples=[];
 for(const condition of conditions){
  let browser;
  const warnings=[];
  try{
   browser=await firefox.launch({headless:condition.headless,timeout:8000});
   const version=browser.version(),page=await browser.newPage();
   page.on('console',entry=>{
    const text=entry.text();
    if(warnings.length<8&&/webgl|exhausted.driver/i.test(text))warnings.push(bounded(text));
   });
   const canvas=await page.evaluate(async()=>{
    const node=document.createElement('canvas'),messages=[];
    node.width=32;node.height=32;document.body.append(node);
    node.addEventListener('webglcontextcreationerror',event=>messages.push(event.statusMessage));
    const gl=node.getContext('webgl2');
    await new Promise(resolve=>setTimeout(resolve,100));
    const ext=gl?.getExtension('WEBGL_debug_renderer_info');
    return {created:!!gl,adapter:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,messages};
   });
   samples.push({...condition,version,created:canvas.created,adapter:canvas.adapter?bounded(canvas.adapter):null,messages:canvas.messages.slice(0,8).map(bounded),warnings});
  }catch(error){samples.push({...condition,error:bounded(error),warnings});}
  finally{if(browser)await browser.close();}
 }
 const label=key=>env[key]?bounded(env[key]):null;
 return {schema:1,softwareGL:env.LIBGL_ALWAYS_SOFTWARE==='1',runner:{imageOS:label('ImageOS'),imageVersion:label('ImageVersion'),architecture:label('RUNNER_ARCH'),revision:label('GITHUB_SHA')},samples};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const path=process.argv[2];
 if(!path)throw Error('Usage: firefox-webgl-probe.mjs output.json');
 const {firefox}=await import('@playwright/test');
 const result=await probeFirefox(firefox);
 await mkdir(dirname(path),{recursive:true});
 await writeFile(path,JSON.stringify(result,null,2)+'\n');
 console.log('Firefox blank-canvas runner image: '+JSON.stringify(result.runner));
 for(const sample of result.samples){
  console.log(`Firefox blank canvas ${sample.name}: ${sample.error?'probe error':sample.created?'WebGL2 available':'WebGL2 unavailable'}`);
 }
}
