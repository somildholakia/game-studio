import {SculptPanel} from './SculptPanel';
import {extrudeFace,reverseFace,orientMeshFaces,mirrorMesh,weldVertices,cleanMesh,reverseMesh,smoothSubdivision,fitMeshLongestSide,alignMeshToPivot,meshSurfaceDimensions,meshToObj,meshFromObj} from '../core/meshOperations';
import {useState,useEffect,useRef} from 'react';
import {readMesh,deleteVertex,subdivideFace,subdivideMesh,MAX_VERTICES,MAX_TRIANGLES,type MeshData} from '../core/mesh';
import type {Vec3} from '../core/project';
export function MeshPanel({mesh,onChange,onError,selected,onSelect,picking,onPicking}:{mesh:MeshData;onChange:(m:MeshData)=>void;onError:(message:string)=>void;selected:number;onSelect:(i:number)=>void;picking:boolean;onPicking:(v:boolean)=>void}){
 const latest=useRef(mesh);latest.current=mesh;const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const objInput=useRef<HTMLInputElement>(null),importing=useRef(false);
 const [importBusy,setImportBusy]=useState(false);
 const latestChange=useRef(onChange);latestChange.current=onChange;
 const [windingNote,setWindingNote]=useState<{mesh:MeshData;text:string;error?:true}|null>(null);
 const [fitSize,setFitSize]=useState('1');
 const {center,size:dimensions}=meshSurfaceDimensions(mesh);
 const [distance,setDistance]=useState(.25);const [tolerance,setTolerance]=useState(.001);
 const setSelected=onSelect;const [face,setFace]=useState(0);const [indices,setIndices]=useState<[number,number,number]>([0,1,2]);
 const index=Math.min(selected,mesh.vertices.length-1);const fi=Math.min(face,mesh.triangles.length-1);const v=mesh.vertices[index];
 function apply(operation:()=>MeshData){try{onChange(readMesh(operation()));}catch(e){onError(String(e));}}
 async function importObj(input:HTMLInputElement){
  const file=input.files?.[0];input.value='';
  if(!file||importing.current)return;
  importing.current=true;setImportBusy(true);
  try{
   if(file.size>2_000_000)throw Error('OBJ exceeds 2 MB');
   const next=meshFromObj(await file.text());
   if(!alive.current)return;
   if(latest.current!==mesh||input.matches(':disabled'))throw Error('Mesh changed during import. Try again.');
   latestChange.current(next);setSelected(0);setFace(0);
  }catch(err){if(alive.current)onError(String(err));}
  finally{importing.current=false;if(alive.current)setImportBusy(false);}
 }
 return <fieldset><legend>Model Studio · Mesh topology</legend><p className="hint" data-testid="mesh-topology-stats">{mesh.vertices.length} vertices · {mesh.triangles.length} triangles. Select a vertex in the viewport or edit local coordinates.</p><button type="button" aria-pressed={picking} onClick={()=>onPicking(!picking)}>{picking?'Exit vertex picking':'Pick vertex in viewport'}</button>
 <label>Vertex<select value={index} onChange={e=>setSelected(Number(e.target.value))}>{mesh.vertices.map((_,i)=><option key={i} value={i}>Vertex {i}</option>)}</select></label>
 {v.map((n,i)=><label key={i}>{['X','Y','Z'][i]}<input type="number" min="-1000" max="1000" step=".05" value={n} onChange={e=>{const value=e.target.valueAsNumber;if(!Number.isFinite(value)||Math.abs(value)>1000)return;const vertices=[...mesh.vertices];const next=[...v] as Vec3;next[i]=value;vertices[index]=next;apply(()=>({...mesh,vertices}));}}/></label>)}
 <button disabled={mesh.vertices.length>=MAX_VERTICES} onClick={()=>{apply(()=>({...mesh,vertices:[...mesh.vertices,[...v] as Vec3]}));setSelected(mesh.vertices.length);}}>Duplicate vertex</button>
 <button onClick={()=>apply(()=>deleteVertex(mesh,index))}>Delete vertex</button>
 <SculptPanel mesh={mesh} index={index} onChange={onChange} onError={onError}/><label>Triangle<select value={fi} onChange={e=>setFace(Number(e.target.value))}>{mesh.triangles.map((t,i)=><option key={i} value={i}>{i}: {t.join(', ')}</option>)}</select></label>
 <button disabled={mesh.vertices.length>=MAX_VERTICES||mesh.triangles.length+2>MAX_TRIANGLES} onClick={()=>apply(()=>subdivideFace(mesh,fi))}>Subdivide triangle</button>
 <button disabled={mesh.triangles.length<=1} onClick={()=>apply(()=>({...mesh,triangles:mesh.triangles.filter((_,i)=>i!==fi)}))}>Delete triangle</button>
 <label>Extrusion distance<input type="number" min="-100" max="100" step=".1" value={distance} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber))setDistance(e.target.valueAsNumber);}}/></label><button disabled={mesh.vertices.length+3>MAX_VERTICES||mesh.triangles.length+6>MAX_TRIANGLES} onClick={()=>apply(()=>extrudeFace(mesh,fi,distance))}>Extrude triangle</button><button onClick={()=>apply(()=>reverseFace(mesh,fi))}>Reverse face normal</button><fieldset><legend>Mesh operations</legend><fieldset><legend>Fit mesh size</legend>
 <p>Current size: {dimensions.map(n=>n.toFixed(2)).join(' × ')}</p>
 <label>Target longest side<input type="number" min=".01" max="1000" step="any" value={fitSize} onChange={e=>setFitSize(e.target.value)}/></label>
 <button type="button" disabled={!fitSize} onClick={()=>{try{const next=fitMeshLongestSide(mesh,Number(fitSize));if(next!==mesh)onChange(next);}catch(err){onError(String(err));}}}>Fit longest side</button>
 <p className="hint">Resize the local geometry uniformly around its bounds center. Object position, scale, and triangle order stay the same.</p>
 </fieldset><fieldset><legend>Align geometry to pivot</legend>
 <p>Surface center: {center.map(n=>n.toFixed(2)).join(', ')} · Bottom Y: {(center[1]-dimensions[1]/2).toFixed(2)}</p>
 <button type="button" aria-disabled={center.every(n=>n===0)} onClick={()=>{
  try{const next=alignMeshToPivot(mesh,'center');if(next!==mesh)onChange(next);}catch(err){onError(String(err));}
 }}>Center geometry on pivot</button>
 <button type="button" aria-disabled={center[0]===0&&center[2]===0&&center[1]-dimensions[1]/2===0} onClick={()=>{
  try{const next=alignMeshToPivot(mesh,'base');if(next!==mesh)onChange(next);}catch(err){onError(String(err));}
 }}>Put mesh base at pivot</button>
 <p className="hint">Moves the mesh vertices, not the object transform. The base option centers X/Z and moves the lowest surface Y to zero.</p>
 </fieldset><button disabled={mesh.triangles.length*4>MAX_TRIANGLES||mesh.vertices.length>=MAX_VERTICES} onClick={()=>apply(()=>subdivideMesh(mesh))}>Subdivide entire mesh</button><button disabled={mesh.triangles.length*4>MAX_TRIANGLES||mesh.vertices.length>=MAX_VERTICES} onClick={()=>apply(()=>smoothSubdivision(mesh))}>Smooth subdivision</button><p className="hint">Adds shared edge midpoints and splits each triangle into four without smoothing the shape. Smooth subdivision rounds a clean, consistently oriented manifold mesh using Loop subdivision weights.</p>{([0,1,2] as const).map(axis=><button key={axis} onClick={()=>apply(()=>mirrorMesh(mesh,axis))}>Mirror {['X','Y','Z'][axis]}</button>)}<label>Weld tolerance<input type="number" min=".00001" max=".1" step=".001" value={tolerance} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber))setTolerance(e.target.valueAsNumber);}}/></label><button onClick={()=>apply(()=>weldVertices(mesh,tolerance))}>Weld nearby vertices</button><button onClick={()=>{try{const next=cleanMesh(mesh);if(next.vertices.length!==mesh.vertices.length||next.triangles.length!==mesh.triangles.length){onChange(next);setSelected(0);setFace(0);setIndices([0,1,2]);}}catch(e){onError(String(e));}}}>Clean mesh</button><button onClick={()=>apply(()=>reverseMesh(mesh))}>Reverse all face normals</button><button type="button" onClick={()=>{
  try{const next=orientMeshFaces(mesh);if(next!==mesh){onChange(next);setWindingNote(null);}
   else setWindingNote({mesh,text:'Shared edges already have consistent winding.'});}
  catch(error){setWindingNote({mesh,text:error instanceof Error?error.message:String(error),error:true});}
 }}>Make face winding consistent</button><p className="hint">Align adjacent triangles using each connected surface’s first face. This does not decide which side is outward.</p>
 {windingNote?.mesh===mesh&&<p role={windingNote.error?'alert':'status'}>{windingNote.text}</p>}<p className="hint">Clean mesh removes unused vertices, duplicate triangles and near-zero-area triangles; it keeps the first surviving face winding.</p><button type="button" aria-disabled={importBusy} onClick={()=>{if(!importing.current)objInput.current?.click();}}>Import mesh OBJ</button><input ref={objInput} hidden type="file" accept=".obj" onChange={e=>void importObj(e.currentTarget)}/><button onClick={()=>{try{const url=URL.createObjectURL(new Blob([meshToObj(mesh)],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='model.obj';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){onError(String(e));}}}>Export mesh OBJ</button></fieldset><p className="hint">Add a face using three vertex indices.</p>{indices.map((n,i)=><label key={i}>Index {i+1}<input type="number" min="0" max={mesh.vertices.length-1} value={n} onChange={e=>{const next=[...indices] as [number,number,number];const value=e.target.valueAsNumber;if(Number.isInteger(value)){next[i]=value;setIndices(next);}}}/></label>)}
 <button disabled={mesh.triangles.length>=MAX_TRIANGLES} onClick={()=>apply(()=>({...mesh,triangles:[...mesh.triangles,indices]}))}>Add triangle</button></fieldset>;
}
