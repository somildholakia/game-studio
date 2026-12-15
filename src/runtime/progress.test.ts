import {describe,it,expect} from 'vitest';
import {initialProject,parseProject} from '../core/project';
import {addScene} from '../core/scenes';
import {makeProgress,readProgress,projectFingerprint,keepBestProgress} from './progress';

describe('portable campaign saves',()=>{
 it('round-trips an unlocked level and completed history without mutating authored data',()=>{
  const p=addScene(initialProject(),'Stage 2'),before=JSON.stringify(p);
  for(const completed of [false,true]){
   const progress={levelIndex:1,completed},save=makeProgress(p,progress);
   expect(save).toMatchObject({format:'game-studio-progress',version:2,completed});
   expect(readProgress(JSON.stringify(save),p)).toEqual(progress);
   expect(projectFingerprint(structuredClone(p))).toBe(save.fingerprint);
  }
  expect(JSON.stringify(p)).toBe(before);
 });
 it('loads a matching v1 save as unfinished, preserving its level',()=>{
  const p=addScene(initialProject(),'Stage 2'),{fingerprint,levelId}=makeProgress(p,{levelIndex:1,completed:false});
  const legacy={format:'game-studio-progress',version:1,fingerprint,levelId};
  expect(readProgress(JSON.stringify(legacy),p)).toEqual({levelIndex:1,completed:false});
 });
 it('rejects a completed save for anything but the final level of a multi-level campaign',()=>{
  const p=addScene(initialProject(),'Stage 2'),s=makeProgress(p,{levelIndex:0,completed:false});
  expect(()=>readProgress(JSON.stringify({...s,completed:true}),p)).toThrow('Invalid campaign completion');
  expect(()=>makeProgress(p,{levelIndex:0,completed:true})).toThrow('Invalid campaign completion');
  expect(()=>makeProgress(initialProject(),{levelIndex:0,completed:true})).toThrow('Invalid campaign completion');
 });
 it('rejects unrelated, edited, malformed or oversized saves',()=>{
  const p=initialProject(),s=makeProgress(p,{levelIndex:0,completed:false});
  expect(()=>readProgress(JSON.stringify(s),{...p,name:'Other game'})).toThrow('different game');
  expect(()=>readProgress(JSON.stringify({...s,levelId:'missing'}),p)).toThrow('no longer exists');
  expect(()=>readProgress(JSON.stringify({...s,version:3}),p)).toThrow('Invalid game progress file');
  expect(()=>readProgress(JSON.stringify({...s,completed:'yes'}),p)).toThrow('Invalid game progress file');
  expect(()=>readProgress(JSON.stringify({...s,completed:undefined}),p)).toThrow('Invalid game progress file');
  expect(()=>readProgress(' '.repeat(4097),p)).toThrow('size limit');
  expect(()=>makeProgress(p,{levelIndex:1,completed:false})).toThrow('Invalid level to save');
 });
});

it('normalizes legacy optional defaults before fingerprinting so reopened levels match',()=>{
 const p=initialProject();expect(projectFingerprint(p)).toBe(projectFingerprint(parseProject(JSON.stringify(p))));
});
it('ignores changes to unused authoring material presets when fingerprinting',()=>{
 const p=initialProject(),start={levelIndex:0,completed:false},saved=makeProgress(p,start);
 const withPresets={...p,materialPresets:[{name:'Unused',color:'#112233',material:{metallic:0,roughness:.5,emissive:'#000000'}}]};
 expect(readProgress(JSON.stringify(saved),withPresets)).toEqual(start);
 expect(projectFingerprint({...withPresets,entities:p.entities.map(e=>({...e,color:'#ff0000'}))})).not.toBe(saved.fingerprint);
});

it('preserves furthest unlocked level and completion when opening earlier milestones',()=>{
 const opening={levelIndex:0,completed:false},midway={levelIndex:1,completed:false},final={levelIndex:2,completed:false},won={...final,completed:true};
 expect(keepBestProgress(midway,opening)).toEqual(midway);
 expect(keepBestProgress(midway,final)).toEqual(final);
 expect(keepBestProgress(won,final)).toEqual(won);
 expect(keepBestProgress(won,opening)).toEqual(won);
 expect(keepBestProgress(opening,won)).toEqual(won);
});
