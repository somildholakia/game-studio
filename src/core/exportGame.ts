import {touchMarkup} from '../runtime/controls';
import {campaign} from './scenes';
import {currentLevelDemo} from './levelDemo';
import type {Project} from './project';
import playerUrl from '../generated/player-source.txt?url&no-inline';
import {createExportPlayerLoader} from './exportPlayer';
import {createHostedCampaign} from './hostedCampaign';
import {zipHostedFiles} from './hostedZip';
const loadPlayer=createExportPlayerLoader(playerUrl);

function base64(bytes:Uint8Array):string {
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
export async function buildGameHtml(project:Project):Promise<string> {
 campaign(project);
 const playable={...project};delete playable.materialPresets;
 return htmlShell(project.name,playable,'data:text/javascript;base64,'+base64(await loadPlayer()),false,project.presentation?.hudPosition);
}
function htmlShell(name:string,data:unknown,source:string,hosted:boolean,hudPosition?:string):string {
 const json=JSON.stringify(data).replace(/</g,'\\u003c');
 // Text-only title; the project JSON is separately escaped against script termination.
 const title=(name.trim()||'Game Studio Game').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 // Published games are self-contained. Allow their embedded runtime and local asset blobs,
 // but deny external network connections, remote scripts and plugin objects.
 const policy=hosted?"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'self' data: blob:; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'":"default-src 'none'; script-src data:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src data: blob:; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}"><title>${title}</title><style>body{margin:0;background:#101620;color:white;font:16px system-ui}canvas{display:block;width:100vw;height:100dvh;touch-action:none}aside{position:fixed;top:12px;left:12px;box-sizing:border-box;max-width:calc(100% - 24px);overflow-wrap:anywhere;background:#1c2330;padding:12px;border-radius:8px}aside[data-hud-position=top-right]{left:auto;right:12px}button{margin-top:8px;padding:8px}button:focus-visible,canvas:focus-visible{outline:2px solid #9bc3ff;outline-offset:-2px}.touch-controls{position:fixed;bottom:16px;left:16px;right:16px;display:flex;gap:8px;justify-content:center;touch-action:none}[hidden]{display:none!important}.touch-controls button{min-width:42px;min-height:44px;background:#263b54;color:#fff;border:1px solid #7994b3;border-radius:8px;touch-action:none;user-select:none}.touch-controls button:active,.touch-controls button[data-control-active]{background:#426d9a}</style></head><body><canvas id="game" tabindex="0" aria-label="3D game viewport"></canvas><aside${hudPosition==='top-right'?' data-hud-position="top-right"':''}><div id="hud" role="status">Loading…</div><div id="timer" role="timer" aria-live="off" hidden></div><div>WASD / Arrow keys<span id="jump-hint"> · Space to jump</span> · P to pause/resume</div><div id="pause-notice" role="status" hidden>Paused</div><div id="graphics-notice" role="alert" hidden>Graphics context lost. Simulation suspended while the browser restores it.</div><button id="retry-renderer" type="button" hidden>Retry graphics</button><button id="pause" aria-keyshortcuts="P">Pause</button><button id="restart">Restart</button><button id="next-level" hidden>Next level</button><div id="progress-controls" hidden><button id="save-progress">Save progress</button><label>Load progress <input id="load-progress" type="file" accept=".json,application/json"></label><p id="progress-notice" aria-live="polite"></p></div></aside><div id="touch-controls" class="touch-controls" role="group" aria-label="Game movement controls">${touchMarkup}</div><script id="project" type="application/json">${json}</script><script src="${source}"></script></body></html>`;
}
export type PlayableExportScope='campaign'|'current-level';
export async function downloadGame(project:Project,scope:PlayableExportScope='campaign'):Promise<void> {
 const standalone=scope==='current-level';
 const html=await buildGameHtml(standalone?currentLevelDemo(project):project);
 const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));
 const a=document.createElement('a');a.href=url;a.download=standalone?'game-studio-level.html':'game-studio-game.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export async function buildHostedGameZip(project:Project):Promise<Blob>{
 const {manifest,files}=await createHostedCampaign(project),encoder=new TextEncoder();
 return zipHostedFiles([{path:'index.html',bytes:encoder.encode(htmlShell(project.name,manifest,'player.js',true,project.presentation?.hudPosition))},{path:'player.js',bytes:await loadPlayer()},...files]);
}
