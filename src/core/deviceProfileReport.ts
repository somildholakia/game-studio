import {parseProject,type Project} from './project';
import {activeScene,sceneProject} from './scenes';
import {deviceProfileFixture} from './performanceFixtures';
import type {GraphicsSettings} from './graphics';
import type {SustainedRuntimeProfile} from './runtimeProfile';

export type DeviceProfileCapture={
 project:Project;graphics:GraphicsSettings;
 render:{width:number;height:number;meshes:number;vertices:number};timing:SustainedRuntimeProfile;
};
export type DeviceProfileContext={capturedAt:string;browser:string;viewport:{width:number;height:number;pixelRatio:number;maxTouchPoints:number}};

function normalizedWorkload(project:Project){
 const active=parseProject(JSON.stringify(sceneProject(project,activeScene(project))));
 // Graphics are recorded separately so the same workload can be compared across profiles.
 delete active.graphics;
 delete active.materialPresets;
 return JSON.stringify(active);
}

export async function makeDeviceProfileReport(capture:DeviceProfileCapture,context:DeviceProfileContext){
 const canonical=normalizedWorkload(capture.project);
 const source=canonical===normalizedWorkload(deviceProfileFixture())?'reference-v1':'custom';
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
 const sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 return {
  version:2,scope:'browser-measured timing; physical hardware and operator review not attested',
  ...context,
  workload:{source,sha256,entities:capture.project.entities.length,mode:'solo-playtest'},
  render:{...capture.render,scale:capture.graphics.renderScale,shadows:capture.graphics.shadows,shadowSize:capture.graphics.shadowSize},
  timing:capture.timing,fiveMinuteWindow:capture.timing.activeMs>=300000
 };
}
