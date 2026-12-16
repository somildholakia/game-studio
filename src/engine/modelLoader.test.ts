import {describe,it,expect} from 'vitest';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {entity} from '../core/project';
import {meshToGlb} from '../core/glbExport';
import type {ModelAsset} from '../core/assets';
import {loadModel} from './modelLoader';

describe('on-demand GLB model loading',()=>{
 it('registers the glTF plugin, loads the imported mesh, and parents it to the editor object',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('model-root',scene);
  try{
   const bytes=meshToGlb(entity('mesh'));
   const binary=String.fromCharCode(...bytes);
   const asset:ModelAsset={id:'sha256:'+'a'.repeat(64),name:'fixture.glb',format:'glb',data:btoa(binary)};
   const container=await loadModel(asset,scene,root,()=>true);
   expect(container).not.toBeNull();
   expect(container!.meshes.some(mesh=>mesh!==root&&mesh.parent===root)).toBe(true);
   container!.dispose();
  }finally{
   scene.dispose();engine.dispose();
  }
 });

 it('skips decoding an asset that is already stale',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('model-root',scene);
  try{
   const asset:ModelAsset={id:'sha256:'+'c'.repeat(64),name:'stale.glb',format:'glb',data:'!'.repeat(128)};
   await expect(loadModel(asset,scene,root,()=>false)).resolves.toBeNull();
  }finally{
   scene.dispose();engine.dispose();
  }
 });

 it('skips GLB parsing if the model becomes stale while the decoder loads',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('model-root',scene);
  try{
   const bytes=meshToGlb(entity('mesh'));
   const binary=String.fromCharCode(...bytes);
   const asset:ModelAsset={id:'sha256:'+'d'.repeat(64),name:'removed-during-load.glb',format:'glb',data:btoa(binary)};
   let checks=0;
   const container=await loadModel(asset,scene,root,()=>++checks===1);
   expect(container).toBeNull();
   expect(checks).toBe(2);
   expect(scene.meshes.some(mesh=>mesh!==root&&mesh.name==='mesh')).toBe(false);
  }finally{
   scene.dispose();engine.dispose();
  }
 });

 it('disposes a loaded model when its scene object becomes stale',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new Mesh('model-root',scene);
  try{
   const bytes=meshToGlb(entity('mesh'));
   const binary=String.fromCharCode(...bytes);
   const asset:ModelAsset={id:'sha256:'+'b'.repeat(64),name:'stale.glb',format:'glb',data:btoa(binary)};
   let checks=0;
   const container=await loadModel(asset,scene,root,()=>++checks<3);
   expect(container).toBeNull();
   expect(scene.meshes.some(mesh=>mesh!==root&&mesh.name==='mesh')).toBe(false);
  }finally{
   scene.dispose();engine.dispose();
  }
 });
});
