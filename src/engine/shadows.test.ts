import {expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Scene} from '@babylonjs/core/scene';
import {SceneComponentConstants} from '@babylonjs/core/sceneComponent';
import {createShadows} from './shadows';

it('registers the Babylon scene component when dynamic shadows are enabled',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),sun=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadows=createShadows(sun);
 try{
  shadows.sync({renderScale:1,shadows:true,shadowSize:512},[]);
  expect(scene._getComponent(SceneComponentConstants.NAME_SHADOWGENERATOR)).toBeDefined();
 }finally{
  shadows.dispose();scene.dispose();engine.dispose();
 }
});
