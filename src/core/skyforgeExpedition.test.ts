import {describe,it,expect} from 'vitest';
import {skyforgeExpedition} from './templates';
import {parseProject} from './project';
import {campaign} from './scenes';
import {diagnose} from './diagnostics';
import {advance,begin,compileWorld} from '../runtime/simulation';
import {triggerBounds,triggerSpec} from '../runtime/patrol';

describe('Skyforge Expedition 3D campaign',()=>{
 it('round-trips three authored levels with character art, PBR props and distinct environments',()=>{
  const project=parseProject(JSON.stringify(skyforgeExpedition())),levels=campaign(project);
  expect(project.name).toBe('Skyforge Expedition');
  expect(levels.map(level=>level.sceneName)).toEqual(['Sunken Ruins','Cloud Bridges','Ember Core']);
  expect(levels.every(level=>level.entities.length>=50)).toBe(true);
  expect(levels.every(level=>level.entities.some(e=>e.role==='player'&&e.kind==='character'&&e.rig?.hairStyle==='cap'))).toBe(true);
  expect(levels.every(level=>level.entities.some(e=>e.kind==='torus')&&level.entities.some(e=>e.material?.metallic!==undefined))).toBe(true);
  expect(new Set(levels.map(level=>level.environment?.sky)).size).toBe(3);
  expect(diagnose(project).filter(item=>item.severity==='error')).toEqual([]);
 });

 it('opens each relic gate and completes every campaign level through the actual runtime',()=>{
  const levels=campaign(parseProject(JSON.stringify(skyforgeExpedition())));
  for(const level of levels){
   const world=compileWorld(level),gate=level.entities.find(e=>e.name==='Sealed arch')!,required=level.entities.filter(e=>e.role==='collectible').length;
   let state=begin(level),boardedCloudlift=false,attemptedCloudlift=false,jumpingForCloudlift=false,launchedForExit=false,finalJump=false;
   expect(state.openGates.has(gate.id)).toBe(false);
   const lift=level.entities.find(e=>e.name==='Cloudlift');let nextJump=-4.7;
   for(let frame=0;frame<720&&!state.won&&!state.logic.lost;frame++){
    let input={x:0,z:1,jump:false};
    if(lift&&state.platformId===lift.id){
     boardedCloudlift=true;
     if(state.position[2]<4.2)input.z=0;
     else {input.jump=true;launchedForExit=true;}
    }else if(lift&&jumpingForCloudlift&&!state.grounded){
     input.z=1;
    }else if(lift&&jumpingForCloudlift&&state.grounded){
     jumpingForCloudlift=false;attemptedCloudlift=false;input.z=0;
    }else if(lift&&state.position[2]>.55&&state.position[2]<1.5&&!boardedCloudlift){
     input.z=0;
     const distance=triggerBounds(triggerSpec(lift),state.elapsed).center[2]-state.position[2];
     if(!attemptedCloudlift&&state.grounded&&distance>.4&&distance<2.8){input={x:0,z:1,jump:true};attemptedCloudlift=true;jumpingForCloudlift=true;}
    }else if(state.grounded&&state.position[2]>=nextJump&&state.position[2]<.55){
     input.jump=true;nextJump+=3;
    }else if(launchedForExit&&state.grounded&&state.position[2]>=7.3&&!finalJump){
     input.jump=true;finalJump=true;
    }
    state=advance(world,state,input,.05);
   }
   expect(state.logic.lost).not.toBe(true);
   expect(state.logic.counters?.shards).toBe(required);
   expect(state.checkpointId).not.toBeNull();
   expect(state.openGates.has(gate.id)).toBe(true);
   expect(state.won).toBe(true);
   if(lift){expect(boardedCloudlift).toBe(true);expect(state.jumps).toBeGreaterThanOrEqual(4);}
  }
 });

 it('includes the campaign mechanics that distinguish the later levels',()=>{
  const levels=campaign(skyforgeExpedition());
  expect(levels[1].entities.some(e=>e.role==='platform'&&e.patrol)).toBe(true);
  expect(levels[1].entities.some(e=>e.role==='hazard'&&e.patrol)).toBe(true);
  expect(levels[1].entities.filter(e=>e.role==='platform'&&e.name==='Cloud bridge').map(e=>e.position[2])).toEqual([-5,-2,1,7,10]);
  expect(levels[1].entities.find(e=>e.kind==='ground')?.scale[2]).toBeLessThan(1);
  expect(levels[2].entities.some(e=>e.role==='dynamic'&&e.body)).toBe(true);
  expect(levels[2].logic?.rules.find(rule=>rule.event==='start')?.action).toMatchObject({kind:'message',text:'Claim 3 ember shards and reach the portal. Push the core crate to test its physics.'});
  expect(levels[2].logic?.preserveCheckpointProgress).toBe(true);
 });
});
