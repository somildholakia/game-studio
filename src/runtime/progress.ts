import {parseProject,type Project} from '../core/project';
import {orderedScenes} from '../core/scenes';
export type CampaignProgress={levelIndex:number;completed:boolean};
/** Combine already validated milestones without restoring moment-to-moment state. */
export function keepBestProgress(current:CampaignProgress,saved:CampaignProgress):CampaignProgress{
 return {levelIndex:Math.max(current.levelIndex,saved.levelIndex),completed:current.completed||saved.completed};
}
export type CampaignSave={format:'game-studio-progress';version:2;fingerprint:string;levelId:string;completed:boolean};
/** Non-cryptographic identity check for local, user-controlled save files.
 * It prevents accidental cross-game loads, not tampering or competitive cheating. */
export function projectFingerprint(project:Project):string{
 const normalized=parseProject(JSON.stringify(project));delete normalized.materialPresets; // Editor-only library changes must not invalidate playable saves or room identity.
 const raw=JSON.stringify(normalized);let a=2166136261,b=0x9e3779b9;
 for(let i=0;i<raw.length;i++){const c=raw.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b+c,0x85ebca6b)^(b>>>13);}
 return [raw.length.toString(16),(a>>>0).toString(16).padStart(8,'0'),(b>>>0).toString(16).padStart(8,'0')].join('-');
}
const validCompletion=(index:number,count:number)=>count>1&&index===count-1;
export function makeProgress(project:Project,progress:CampaignProgress,fingerprint=projectFingerprint(project)):CampaignSave{
 const levels=orderedScenes(project),{levelIndex,completed}=progress;
 if(!Number.isInteger(levelIndex)||levelIndex<0||levelIndex>=levels.length)throw Error('Invalid level to save');
 if(typeof completed!=='boolean'||completed&&!validCompletion(levelIndex,levels.length))throw Error('Invalid campaign completion');
 return {format:'game-studio-progress',version:2,fingerprint,levelId:levels[levelIndex].id,completed};
}
export function readProgress(raw:string,project:Project,fingerprint=projectFingerprint(project)):CampaignProgress{
 if(raw.length>4096)throw Error('Save file exceeds size limit');
 const s=JSON.parse(raw);
 if(!s||s.format!=='game-studio-progress'||(s.version!==1&&s.version!==2)||typeof s.levelId!=='string'||!s.levelId||s.levelId.length>200||(s.version===2&&typeof s.completed!=='boolean'))throw Error('Invalid game progress file');
 if(s.fingerprint!==fingerprint)throw Error('Save belongs to a different game or version');
 const levels=orderedScenes(project),levelIndex=levels.findIndex(l=>l.id===s.levelId);
 if(levelIndex<0)throw Error('Saved level no longer exists');
 const completed=s.version===2&&s.completed===true;
 if(completed&&!validCompletion(levelIndex,levels.length))throw Error('Invalid campaign completion');
 return {levelIndex,completed};
}
