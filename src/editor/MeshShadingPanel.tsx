import type {Entity} from '../core/project';

type MeshShading=Pick<Entity,'smoothNormals'|'creaseDegrees'>;
export function MeshShadingPanel({value,onChange}:{value:MeshShading;onChange:(v:MeshShading)=>void}){
 const {smoothNormals,creaseDegrees}=value;
 return <fieldset><legend>Mesh shading</legend>
  <label><input type="checkbox" checked={!!smoothNormals} onChange={e=>onChange({smoothNormals:e.target.checked,creaseDegrees})}/> Smooth mesh shading</label>
  {smoothNormals&&<>
   <label><input type="checkbox" checked={creaseDegrees!==undefined} onChange={e=>onChange({smoothNormals,creaseDegrees:e.target.checked?60:undefined})}/> Limit smoothing angle</label>
   {creaseDegrees!==undefined&&<>
    <label>Smoothing angle (degrees)<input type="number" value={creaseDegrees} min="0" max="180" step="any" onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=0&&n<=180)onChange({smoothNormals,creaseDegrees:n});}}/></label>
    <p className="hint">Edges sharper than this angle stay crisp. Faces on a flat panel still shade together.</p>
   </>}
  </>}
 </fieldset>;
}
