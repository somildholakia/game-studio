import type {Flow} from './model'

export type Result={score:number;seconds:number}
export function progressKey(flow:Flow){
 // Separate independent edits and exports, even when games share the same title.
 const raw=JSON.stringify(flow)
 let hash=2166136261
 for(let i=0;i<raw.length;i++)hash=Math.imul(hash^raw.charCodeAt(i),16777619)
 return 'studio:run:1:'+raw.length+':'+(hash>>>0).toString(36)
}
export function readProgress(raw:string|null,count:number):Result[]{
 if(!raw||raw.length>4096)return []
 try{
  const list=JSON.parse(raw)
  if(Array.isArray(list)&&list.length<count&&list.every(r=>r&&Number.isSafeInteger(r.score)&&Math.abs(r.score)<=1e6&&Number.isSafeInteger(r.seconds)&&r.seconds>=0)){
   return list.map(({score,seconds})=>({score,seconds}))
  }
 }catch{}
 return []
}
export function total(results:Result[]){
 return results.reduce((sum,r)=>({score:sum.score+r.score,seconds:sum.seconds+r.seconds}),{score:0,seconds:0})
}
