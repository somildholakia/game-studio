export const providers=['openai','openrouter','anthropic'] as const;
export type Provider=typeof providers[number];
export type RequestPlan={provider:Provider;model:string;apiKey?:string;context:string;task:string};
export async function requestPlan(request:RequestPlan,signal?:AbortSignal,accessToken?:string):Promise<string>{
 if(accessToken!==undefined&&(!/^[A-Za-z0-9._~-]{1,8000}$/.test(accessToken)||!request.apiKey?.trim()))throw Error('A valid access token and your own provider API key are required.');
 const response=await fetch(accessToken?'/v1/ai/plan':'/api/ai/plan',{method:'POST',headers:{'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:JSON.stringify(request),signal,cache:'no-store',credentials:accessToken?'omit':'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
 if(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!response.body){await response.body?.cancel();throw Error(accessToken?'Authenticated BYOK requires a configured private service.':'AI endpoint unavailable. Run the local development server to use BYOK.');}
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>650000){await reader.cancel();throw Error('AI response exceeds limit.');}parts.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
 const payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('Invalid provider response.');if(!response.ok)throw Error(typeof payload.error==='string'?payload.error:'Provider request failed.');
 if(typeof payload.plan!=='string'||payload.plan.length>100000)throw Error('Invalid provider response.');
 return payload.plan;
}
