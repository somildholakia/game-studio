import {useRef,useState} from 'react';
import type {Project} from '../core/project';
import {buildHostedGameZip} from '../core/exportGame';
export function HostedPublishPanel({project,disabled}:{project:Project;disabled:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');const running=useRef(false);
 async function download(){if(disabled||running.current)return;running.current=true;setBusy(true);setError('');setStatus('Preparing hosted package…');try{
 const blob=await buildHostedGameZip(project),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='game-studio-hosted.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus('Hosted website ZIP download started.');
 }catch(e){setStatus('');setError(e instanceof Error?e.message:String(e));}finally{running.current=false;setBusy(false);}}
 return <fieldset disabled={disabled}><legend>Hosted game publishing</legend><p className="hint">Download a static website ZIP. Extract the whole folder onto an HTTPS static host; the player fetches and validates one compressed level at a time. Your project is not uploaded automatically. Use the normal playable HTML export for offline play.</p><button type="button" aria-disabled={busy} onClick={()=>void download()}>Export hosted website ZIP</button><p aria-live="polite" aria-atomic="true" className="hint" style={{margin:status?undefined:0}}>{status}</p>{error&&<p role="alert">{error}</p>}</fieldset>;
}
