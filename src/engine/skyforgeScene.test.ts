import {describe,it,expect} from 'vitest';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Scene} from '@babylonjs/core/scene';
import {defaultGraphics} from '../core/graphics';
import {skyforgeExpedition} from '../core/templates';
import {campaign} from '../core/scenes';
import {animateCharacterRig,syncCharacterRig} from './characterRig';
import {createEnvironment} from './environment';
import {createPrimitive} from './geometry';
import {createMaterial,updateMaterial} from './material';
import {createShadows} from './shadows';

describe('Skyforge Babylon scene construction',()=>{
 it('builds and renders every authored level with PBR materials, character parts and shadow casters',()=>{
  for(const level of campaign(skyforgeExpedition())){
   const engine=new NullEngine({renderWidth:320,renderHeight:180,textureSize:512,deterministicLockstep:false,lockstepMaxSteps:4}),scene=new Scene(engine);
   new ArcRotateCamera('campaign-camera',-Math.PI/2,Math.PI/3,16,Vector3.Zero(),scene);
   const environment=createEnvironment(scene),shadows=createShadows(environment.sun),roots=[];
   try{
    environment.sync(level.environment);
    for(const entity of level.entities){
     const mesh=createPrimitive(entity,scene);
     mesh.position.set(...entity.position);mesh.rotation.set(...entity.rotation);mesh.scaling.set(...entity.scale);
     if(entity.kind==='character')syncCharacterRig(mesh,entity);
     else {mesh.material=createMaterial(entity,scene);updateMaterial(mesh,entity);}
     roots.push(mesh);
    }
    const player=level.entities.find(entity=>entity.role==='player')!,root=roots.find(mesh=>mesh.id===player.id)!;
    animateCharacterRig(root,player.rig,1.25,true,true);
    shadows.sync({...defaultGraphics,shadows:true,shadowSize:512},roots);
    scene.render();
    expect(scene.meshes.length).toBeGreaterThan(level.entities.length);
    expect(scene.meshes.filter(mesh=>mesh.getTotalVertices()>0).every(mesh=>mesh.receiveShadows)).toBe(true);
    expect(scene.getMeshByName(player.id+'-torso')?.material).toBeInstanceOf(PBRMaterial);
    expect(scene.getMeshByName(level.entities.find(entity=>entity.kind==='torus')!.id)?.getTotalVertices()).toBeGreaterThan(0);
    expect(scene.fogMode).toBe(Scene.FOGMODE_LINEAR);
   }finally{
    shadows.dispose();scene.dispose();engine.dispose();
   }
  }
 });
});
