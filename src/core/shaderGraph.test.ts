import {pruneShaderGraph} from './shaderGraph';
import {describe,it,expect} from 'vitest';
import {compileShaderGraph,readShaderGraph,defaultShaderGraph} from './shaderGraph';
import {entity,parseProject} from './project';
describe('bounded shader graph',()=>{
 it('compiles only validated color expressions and round trips project data',()=>{
 const g=readShaderGraph(defaultShaderGraph);expect(compileShaderGraph(g)).toContain('clamp(vLocal.y*1.000000+0.5');
 const p={version:1,name:'shader',entities:[{...entity('box'),shader:g}]};expect(parseProject(JSON.stringify(p)).entities[0].shader).toEqual(g);
 expect(compileShaderGraph({version:1,nodes:[{kind:'base'},{kind:'color',color:'#ffffff'},{kind:'mix',a:0,b:1,factor:.3},{kind:'multiply',a:1,b:2}]})).toContain('n1*n2');
 });
 it('rejects forward references, raw GLSL, invalid values and unsupported objects',()=>{
 for(const nodes of [[],[{kind:'raw',source:'discard;'}],[{kind:'mix',a:0,b:0,factor:1}],[{kind:'color',color:'#bad);'}],[{kind:'base'},{kind:'bands',a:0,b:0,axis:'y;discard;',scale:1}],Array.from({length:17},()=>({kind:'base'}))])expect(()=>readShaderGraph({version:1,nodes})).toThrow();
 expect(()=>parseProject(JSON.stringify({version:1,name:'x',entities:[{...entity('character'),shader:defaultShaderGraph}]}))).toThrow();
 });
});

it('rejects excessive shader graph references across scene and prefab snapshots',()=>{const entities=Array.from({length:65},()=>({...entity('box'),shader:defaultShaderGraph}));expect(()=>parseProject(JSON.stringify({version:1,name:'x',entities}))).toThrow(/reference limit/);});

it('prunes disconnected branches, preserves shared inputs and keeps output last',()=>{
 const graph=readShaderGraph({version:1,nodes:[
  {kind:'color',color:'#ff00ff'},{kind:'base'},{kind:'color',color:'#ffffff'},
  {kind:'multiply',a:0,b:2},{kind:'mix',a:1,b:2,factor:.5},
  {kind:'mix',a:3,b:3,factor:.25},
 ]});
 const expected=readShaderGraph({version:1,nodes:[
  graph.nodes[0],graph.nodes[2],{kind:'multiply',a:0,b:1},{kind:'mix',a:2,b:2,factor:.25},
 ]});
 expect(pruneShaderGraph(graph)).toEqual(expected);
 expect(graph.nodes).toHaveLength(6);
 expect(pruneShaderGraph(expected)).toBe(expected);
});

it('isolates an earlier output and renumbers only its reachable inputs',()=>{
 const graph=readShaderGraph({version:1,nodes:[
  {kind:'base'},{kind:'color',color:'#00ff00'},{kind:'color',color:'#ffffff'},
  {kind:'multiply',a:1,b:2},{kind:'mix',a:0,b:3,factor:.5},
 ]});
 const branch=pruneShaderGraph(graph,3);
 expect(branch.nodes).toEqual([graph.nodes[1],graph.nodes[2],{kind:'multiply',a:0,b:1}]);
 expect(compileShaderGraph(branch)).toContain('gl_FragColor=vec4(clamp(n2');
 expect(graph.nodes).toHaveLength(5);
 for(const index of [-1,5,1.5])expect(()=>pruneShaderGraph(graph,index)).toThrow('Select an existing shader node');
});
