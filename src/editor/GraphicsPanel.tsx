import {defaultGraphics,type GraphicsSettings,type RenderMetrics} from '../core/graphics';
import {deviceProfileFixture} from '../core/performanceFixtures';
function downloadJson(value:unknown,filename:string){
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportProfile(metrics:RenderMetrics){
 if(!metrics.sustained||!metrics.sustained.frame.samples)return;
 const report={version:1,scope:'browser-measured timing; physical hardware and operator review not attested',capturedAt:new Date().toISOString(),browser:navigator.userAgent,viewport:{width:window.innerWidth,height:window.innerHeight,pixelRatio:window.devicePixelRatio,maxTouchPoints:navigator.maxTouchPoints},render:{width:metrics.width,height:metrics.height,scale:metrics.renderScale,meshes:metrics.meshes,vertices:metrics.vertices},timing:metrics.sustained,fiveMinuteWindow:metrics.sustained.activeMs>=300000};
 downloadJson(report,'game-studio-device-profile.json');
}
export function GraphicsPanel({value,onChange,disabled,metrics}:{value?:GraphicsSettings;onChange:(g:GraphicsSettings)=>void;disabled:boolean;metrics:RenderMetrics|null}){
 const g=value??defaultGraphics;
 return <fieldset><legend>Graphics and performance</legend><p className="hint">Controls apply to the editor and exported games. Lower settings may help on low-power devices.</p>
 <label>Render resolution · {Math.round(g.renderScale*100)}%<input disabled={disabled} type="range" min=".5" max="1" step=".05" value={g.renderScale} onChange={e=>onChange({...g,renderScale:e.target.valueAsNumber})}/></label>
 <label><input disabled={disabled} type="checkbox" checked={g.shadows} onChange={e=>onChange({...g,shadows:e.target.checked})}/> Enable directional shadows</label>
 <label>Shadow resolution<select disabled={disabled||!g.shadows} value={g.shadowSize} onChange={e=>onChange({...g,shadowSize:Number(e.target.value) as GraphicsSettings['shadowSize']})}>{[512,1024,2048].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
 <button disabled={disabled} onClick={()=>onChange({...defaultGraphics})}>Reset graphics</button>
 <button disabled={disabled} onClick={()=>downloadJson(deviceProfileFixture(),'game-studio-device-fixture.json')}>Download device benchmark scene</button><p className="hint">Downloads the 126-object reference workload without replacing your project. Export your current work before importing the benchmark.</p>
 {metrics&&<dl className="render-metrics"><dt>Frame rate</dt><dd>{metrics.fps} FPS</dd><dt>Meshes</dt><dd>{metrics.meshes}</dd><dt>Total vertices</dt><dd>{metrics.vertices}</dd><dt>Render buffer</dt><dd>{metrics.width} × {metrics.height}</dd></dl>}
 {metrics?.runtime&&<div><p className="hint">Recent active gameplay frames (up to 180); render-submit time is CPU, not GPU timing.</p><dl className="runtime-profile"><dt>Samples</dt><dd data-testid="runtime-samples">{metrics.runtime.frame.samples}</dd><dt>Frame p95 (ms)</dt><dd data-testid="runtime-frame-p95">{metrics.runtime.frame.p95Ms}</dd><dt>Simulation p95 (ms)</dt><dd data-testid="runtime-sim-p95">{metrics.runtime.simulation.p95Ms}</dd><dt>Render submit p95 (ms)</dt><dd data-testid="runtime-render-p95">{metrics.runtime.renderSubmit.p95Ms}</dd></dl></div>}
 {disabled&&metrics?.sustained&&<div><p className="hint">Continuous active gameplay: {Math.floor(metrics.sustained.activeMs/1000)} / 300 seconds for the five-minute evidence window. Pause, resize, backgrounding or context loss resets this window. Timing is not proof of physical hardware.</p><button disabled={!metrics.sustained.frame.samples} onClick={()=>exportProfile(metrics)}>Export device timing report</button></div>}
 </fieldset>;
}
