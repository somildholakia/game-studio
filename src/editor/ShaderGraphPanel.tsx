import {useEffect,useRef,useState} from 'react';
import {downloadJson} from './projectDownload';
import {defaultShaderGraph,pruneShaderGraph,readShaderGraph,type ShaderGraph,type ShaderNode} from '../core/shaderGraph';
export function ShaderGraphPanel({value,sources,onChange}:{value?:ShaderGraph;sources:{id:string;name:string;shader:ShaderGraph}[];onChange:(v:ShaderGraph|undefined)=>void}){
 const [sourceId,setSourceId]=useState(''),[branch,setBranch]=useState('');
 const source=sources.find(s=>s.id===sourceId);
 const names=new Map<string,number>();for(const item of sources)names.set(item.name,(names.get(item.name)??0)+1);
 const [draft,setDraft]=useState(JSON.stringify(value??defaultShaderGraph,null,2)),[error,setError]=useState('');
 let graph:ShaderGraph|undefined;try{graph=readShaderGraph(JSON.parse(draft));}catch{/* Advanced JSON may be incomplete during typing. */}
 const draftField=useRef<HTMLTextAreaElement>(null);
 const reduced=graph&&pruneShaderGraph(graph),unused=graph&&reduced?graph.nodes.length-reduced.nodes.length:0;
 const replaceDraft=(next:string)=>{setDraft(next);setBranch('');};
 const setNodes=(nodes:ShaderNode[])=>replaceDraft(JSON.stringify({version:1,nodes},null,2));
 const branchIndex=Number(branch);
 const selectedBranch=graph&&branch!==''&&Number.isInteger(branchIndex)&&branchIndex>=0&&branchIndex<graph.nodes.length-1;
 function isolateBranch(){
  if(!graph||!selectedBranch)return;
  const next=pruneShaderGraph(graph,branchIndex);
  setNodes(next.nodes);setError('');draftField.current?.focus({preventScroll:true});
 }

 const add=(kind:ShaderNode['kind'])=>{if(!graph||graph.nodes.length>=16)return;const i=graph.nodes.length,a=Math.max(0,i-2),b=i-1;const node:ShaderNode=kind==='base'?{kind}:kind==='color'?{kind,color:'#ffffff'}:kind==='mix'?{kind,a,b,factor:.5}:kind==='multiply'?{kind,a,b}:{kind,a,b,axis:'y',scale:1};setNodes([...graph.nodes,node]);};
 const update=(index:number,node:ShaderNode)=>{if(graph)setNodes(graph.nodes.map((n,i)=>i===index?node:n));};
 useEffect(()=>{setDraft(JSON.stringify(value??defaultShaderGraph,null,2));setBranch('');setError('');},[value]);
 return <fieldset><legend>Shader Studio · GPU surface graph</legend><p className="hint">An unlit surface shader replaces PBR while enabled. Edit a bounded color graph. The final node is the output; inputs refer only to earlier node indices. Supports base, color, gradient, bands, mix and multiply. No arbitrary shader code.</p>
 {sources.length>0&&<><label>Load graph from<select value={source?sourceId:''} onChange={e=>setSourceId(e.target.value)}><option value="">Choose another object's applied graph</option>{sources.map((item,i)=><option key={item.id} value={item.id}>{(names.get(item.name)??0)>1?item.name+' (object '+(i+1)+')':item.name}</option>)}</select></label>
 <button type="button" disabled={!source} onClick={()=>{if(!source)return;replaceDraft(JSON.stringify(source.shader,null,2));setError('');draftField.current?.focus();}}>Load graph into draft</button>
 <p className="hint">Replaces only this draft. Use Apply shader graph to change this object; the PBR material and source are not copied or edited.</p></>}
 {graph&&<fieldset><legend>Visual graph controls</legend>
 {graph.nodes.map((n,i)=><fieldset key={i}><legend>Node {i} · {n.kind}{i===graph!.nodes.length-1?' · output':''}</legend>
 {n.kind==='color'&&<label>Node {i} color<input type="color" value={n.color} onChange={e=>update(i,{...n,color:e.target.value})}/></label>}
 {'a' in n&&<>{(['a','b'] as const).map(k=><label key={k}>Node {i} input {k.toUpperCase()}<select value={n[k]} onChange={e=>update(i,{...n,[k]:Number(e.target.value)})}>{graph!.nodes.slice(0,i).map((p,j)=><option value={j} key={j}>{j}: {p.kind}</option>)}</select></label>)}</>}
 {n.kind==='mix'&&<label>Node {i} blend<input type="range" min="0" max="1" step=".01" value={n.factor} onChange={e=>update(i,{...n,factor:e.target.valueAsNumber})}/></label>}
 {(n.kind==='gradient'||n.kind==='bands')&&<><label>Node {i} axis<select value={n.axis} onChange={e=>update(i,{...n,axis:e.target.value as 'x'|'y'|'z'})}>{['x','y','z'].map(a=><option key={a}>{a}</option>)}</select></label><label>Node {i} scale<input type="number" min=".01" max="32" step=".1" value={n.scale} onChange={e=>{const v=e.target.valueAsNumber;if(v>=.01&&v<=32)update(i,{...n,scale:v});}}/></label></>}
 </fieldset>)}
 <div className="tools">{(['base','color','gradient','bands','mix','multiply'] as const).map(kind=><button key={kind} disabled={graph!.nodes.length>=16} onClick={()=>add(kind)}>Add {kind} node</button>)}<button disabled={graph.nodes.length<=1} onClick={()=>setNodes(graph!.nodes.slice(0,-1))}>Remove output node</button></div></fieldset>}
 <label>Shader graph JSON<textarea ref={draftField} rows={9} maxLength={10000} value={draft} onChange={e=>replaceDraft(e.target.value)}/></label>
 {graph&&graph.nodes.length>1&&<details><summary>Isolate a shader branch</summary>
  <label>Branch output node<select value={branch} onChange={e=>setBranch(e.target.value)}>
   <option value="">Choose an earlier node</option>{graph.nodes.slice(0,-1).map((node,index)=><option key={index} value={index}>Node {index} · {node.kind}</option>)}
  </select></label>
  <button type="button" disabled={!selectedBranch} onClick={isolateBranch}>Use branch as draft output</button>
  <p className="hint">Keeps only that node and its inputs in this draft. The on-screen surface stays unchanged until Apply.</p>
 </details>}
 {graph&&<><button type="button" disabled={!unused} onClick={()=>{if(!reduced||!unused)return;draftField.current?.focus({preventScroll:true});setNodes(reduced.nodes);setError('');}}>Remove unused draft nodes</button>
 <p className="hint">{unused?unused+' draft '+(unused===1?'node does':'nodes do')+' not feed the output.':'All draft nodes feed the output.'} Cleaning the draft does not change the active shader until you apply it.</p></>}
 <div className="tools"><button onClick={()=>{try{onChange(readShaderGraph(JSON.parse(draft)));setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}}>Apply shader graph</button><button onClick={()=>replaceDraft(JSON.stringify(defaultShaderGraph,null,2))}>Gradient example</button><button onClick={()=>replaceDraft(JSON.stringify({version:1,nodes:[{kind:'color',color:'#ff8844'},{kind:'color',color:'#264488'},{kind:'bands',a:0,b:1,axis:'y',scale:4}]},null,2))}>Bands example</button><button disabled={!value} onClick={()=>onChange(undefined)}>Restore PBR material</button></div>
 <button type="button" disabled={!value} onClick={()=>{
  if(!value)return;
  try{downloadJson(value,'game-studio-shader.json');}
  catch(error){setError(error instanceof Error?error.message:String(error));}
 }}>Download applied shader JSON</button>
 <p className="hint">Downloads only the active graph, not unfinished draft edits or PBR settings. Paste the JSON into another object's shader draft, then Apply.</p>
 {value&&<p role="status">GPU graph active · {value.nodes.length} nodes</p>}{error&&<p role="alert">{error}</p>}</fieldset>;
}
