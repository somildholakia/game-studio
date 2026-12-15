import {expect,it} from 'vitest';
import {defaultEnvironment,readEnvironment} from './environment';
import {parseProject} from './project';

it('round-trips explicit linear fog while preserving the legacy environment shape',()=>{
 expect(readEnvironment(defaultEnvironment)).toEqual(defaultEnvironment);
 expect(readEnvironment(defaultEnvironment)).not.toHaveProperty('fogRange');
 const environment={...defaultEnvironment,fogEnabled:true,fogRange:{start:0,end:500}};
 expect(parseProject(JSON.stringify({version:1,name:'Distance fog',entities:[],environment})).environment).toEqual(environment);
});
it('rejects non-finite, reversed, degenerate and out-of-bounds fog ranges',()=>{
 for(const fogRange of [{start:-1,end:10},{start:10,end:10},{start:11,end:10},{start:0,end:501},{start:NaN,end:10},{start:0,end:Infinity},{start:'0',end:10},{start:0},null])
  expect(()=>readEnvironment({...defaultEnvironment,fogRange})).toThrow('Invalid linear fog range');
});
