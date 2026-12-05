import type {Project} from './project';
import {activeScene} from './scenes';

/** Package just the playing state, not the rest of the author's project library. */
export function currentLevelDemo(project:Project):Project{
 const scene=activeScene(project);
 const entities=scene.entities.map(entity=>{const copy={...entity};delete copy.prefabId;return copy;});
 const needed=new Set(entities.filter(entity=>entity.kind==='model').map(entity=>entity.assetId));
 return {
  version:1,name:scene.name,sceneId:scene.id,sceneName:scene.name,entities,
  physics:scene.physics,logic:scene.logic,audio:scene.audio,environment:scene.environment,
  presentation:project.presentation,graphics:project.graphics,
  assets:project.assets?.filter(asset=>needed.has(asset.id)),
 };
}
