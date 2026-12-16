import source from '../generated/flow-player.txt?url&no-inline'
import css from './run.css?inline'
import {createExportPlayerLoader} from '../core/exportPlayer'
import type {Flow} from './model'
const load=createExportPlayerLoader(source)
export async function downloadFlowGame(flow:Flow){
 const bytes=await load()
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 const data=JSON.stringify(flow).replace(/</g,'\\u003c')
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src data:; base-uri 'none'; form-action 'none'"><title>Game Studio</title><style>*{box-sizing:border-box}body{margin:0}${css}</style><div id="app"></div><script type="application/json" id="flow">${data}</script><script src="data:text/javascript;base64,${btoa(raw)}"></script></html>`
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
 a.download='my-game.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
