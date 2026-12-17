import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {Scene} from '@babylonjs/core/scene';
import {decodeAsset,type ModelAsset} from '../core/assets';
export async function loadModel(asset:ModelAsset,scene:Scene,root:Mesh,isCurrent:()=>boolean):Promise<AssetContainer|null>{
 if(!isCurrent())return null;
 const bytes=decodeAsset(asset.data);
 let container:AssetContainer|undefined;
 try{
 const [{LoadAssetContainerAsync}]=await Promise.all([
  import('@babylonjs/core/Loading/sceneLoader'),
  import('@babylonjs/loaders/glTF'),
 ]);
 if(!isCurrent())return null;
 container=await LoadAssetContainerAsync(bytes,scene,{pluginExtension:'.glb'});
 if(!isCurrent()){container.dispose();return null;}
 container.addAllToScene();for(const animation of container.animationGroups)animation.stop();
 for(const node of [...container.meshes,...container.transformNodes])if(!node.parent)node.parent=root;
 return container;
 }catch(e){container?.dispose();throw e;}
}
