import {defaultPresentation,hudBackdrop,hudFontSize,hudLines,timerText} from '../core/presentation';
import {makeProgress,readProgress,projectFingerprint,keepBestProgress,type CampaignProgress} from '../runtime/progress';
import {campaign} from '../core/scenes';
import {bindTouchControls,isPauseShortcut} from '../runtime/controls';
import {parseProject,type Project} from '../core/project';
import {readHostedManifest,hostedProgressProject,loadHostedLevel} from '../core/hostedCampaign';
import {mountViewport} from '../engine/viewport';
import {loadHostedOpeningLevel} from './hostedStartup';
import {startPlayerRenderer} from './rendererRecovery';
const canvas=document.querySelector<HTMLCanvasElement>('#game')!;
const hud=document.querySelector<HTMLElement>('#hud')!;
const restart=document.querySelector<HTMLButtonElement>('#restart')!;
const pause=document.querySelector<HTMLButtonElement>('#pause')!;
const save=document.querySelector<HTMLButtonElement>('#save-progress')!,load=document.querySelector<HTMLInputElement>('#load-progress')!;
const progressNotice=document.querySelector<HTMLElement>('#progress-notice')!;
const graphicsNotice=document.querySelector<HTMLElement>('#graphics-notice')!;
const next=document.querySelector<HTMLButtonElement>('#next-level')!;
const controls=document.querySelector<HTMLElement>('#touch-controls');
const pauseNotice=document.querySelector<HTMLElement>('#pause-notice')!;
async function main(){
 const life=new AbortController();let dispose=()=>{};
 const onPageHide=(event:PageTransitionEvent)=>{if(event.persisted)return;life.abort();dispose();window.removeEventListener('pagehide',onPageHide);};
 window.addEventListener('pagehide',onPageHide);
 try{
 restart.disabled=pause.disabled=save.disabled=load.disabled=true;if(controls)controls.hidden=true;
 const raw=document.querySelector('#project')?.textContent??'';
 if(raw.length>10_000_000)throw Error('Game project exceeds size limit');
 const data=JSON.parse(raw),hosted=data?.format==='game-studio-hosted'?readHostedManifest(data):null;
 const project=hosted?hostedProgressProject(hosted):parseProject(raw);
 const offline=hosted?null:campaign(project);
 const levels=hosted?hosted.levels.map(l=>({sceneName:l.name})):offline!;
 const fingerprint=hosted?hosted.fingerprint:projectFingerprint(project);
 const freshFetch:typeof fetch=(input,options)=>fetch(input,{...options,cache:'reload'});
 // Retry only failed transfers, not every visit to a level. The set is bounded by manifest levels.
 const failedLevels=new Set<number>();
 async function getLevel(i:number):Promise<Project>{
  if(!hosted)return offline![i];
  if(life.signal.aborted)throw life.signal.reason;
  const attempt=new AbortController(),cancel=()=>attempt.abort(life.signal.reason);
  life.signal.addEventListener('abort',cancel,{once:true});
  try{
   const level=await loadHostedLevel(hosted,i,location.href,attempt.signal,failedLevels.has(i)?freshFetch:fetch);
   failedLevels.delete(i);return level;
  }catch(error){if(!life.signal.aborted)failedLevels.add(i);throw error;}
  finally{life.signal.removeEventListener('abort',cancel);attempt.abort();}
 }
 let current=hosted?await loadHostedOpeningLevel(hosted.levels[0].name,hud,life.signal,(signal,refresh)=>
  loadHostedLevel(hosted,0,location.href,signal,refresh?freshFetch:fetch)):await getLevel(0);
 if(life.signal.aborted)return;
 let index=0,paused=false,generation=0,loading=false,finished=false,progressSelection=0;
 let progress:CampaignProgress={levelIndex:0,completed:false};
 const progressControls=document.querySelector<HTMLElement>('#progress-controls')!;
 const replayLevel=document.createElement('select'),replay=document.createElement('button'),newCampaign=document.createElement('button');
 replay.type='button';replay.textContent='Replay level';
 newCampaign.type='button';newCampaign.textContent='Start new campaign';
 if(levels.length>1){
  const picker=document.createElement('div'),label=document.createElement('label');
  label.append('Unlocked level ',replayLevel);picker.append(label,replay,newCampaign);progressControls.append(picker);
 }
 let shownLevelCount=-1;
 function updateReplay(reset=false){
  const count=progress.levelIndex+1;
  if(count!==shownLevelCount){
   const previous=replayLevel.value;
   replayLevel.replaceChildren(...levels.slice(0,count).map((level,i)=>{
    const option=document.createElement('option');option.value=String(i);option.textContent=(i+1)+'. '+level.sceneName;return option;
   }));
   shownLevelCount=count;
   if(previous&&Number(previous)<count)replayLevel.value=previous;else replayLevel.value=String(index);
  }
  if(reset)replayLevel.value=String(index);
  replay.disabled=replayLevel.disabled=loading||!graphicsNotice.hidden;
  newCampaign.disabled=replay.disabled||(!progress.completed&&progress.levelIndex===0);
 }
 const retryGraphics=document.querySelector<HTMLButtonElement>('#retry-renderer')!;let onGraphicsChange=(_lost:boolean)=>{};
 const viewport=await startPlayerRenderer(canvas,hud,retryGraphics,life.signal,(target,antialias)=>mountViewport(target,()=>{},message=>{const error=document.createElement('p');error.setAttribute('role','alert');error.textContent=message;hud.after(error);},undefined,undefined,undefined,lost=>{graphicsNotice.hidden=!lost;onGraphicsChange(lost);},antialias));
 if(life.signal.aborted){viewport.dispose();return;}
 const gameControls=controls?bindTouchControls(controls,(c,a)=>viewport.setControl(c,a),viewport.requestVirtualJump):undefined;
 dispose=()=>{gameControls?.dispose();viewport.dispose();};
 const settings=current.presentation??defaultPresentation,backdrop=hudBackdrop(settings)??'',fontSize=hudFontSize(settings)??'';hud.style.fontSize=fontSize;hud.style.color=settings.hudColor;hud.style.backgroundColor=backdrop;
 const timer=document.querySelector<HTMLElement>('#timer')!;timer.hidden=!settings.showTimer;timer.style.fontSize=fontSize;timer.style.color=settings.hudColor;timer.style.backgroundColor=backdrop;
 let resumeAfterGraphics=false,deferredTransferFocus:HTMLButtonElement|HTMLInputElement|null=null;
 const canReturnFocus=(control:HTMLElement)=>{
  const focus=document.activeElement;
  return focus===control||focus===document.body||focus===document.documentElement;
 };
 const returnTransferFocus=(control:HTMLButtonElement|HTMLInputElement|null)=>{
  if(control?.isConnected&&!control.disabled&&canReturnFocus(control))control.focus({preventScroll:true});
 };
 const refreshControls=()=>{
  const blocked=loading||!graphicsNotice.hidden;
  restart.disabled=load.disabled=next.disabled=blocked;save.disabled=loading;pause.disabled=finished||blocked;
  updateReplay();if(controls){const hidden=paused||blocked;if(hidden)gameControls?.reset();controls.hidden=hidden;}
 };
 onGraphicsChange=lost=>{
  if(!lost&&resumeAfterGraphics){resumeAfterGraphics=false;viewport.setPaused(false,{focus:false});}
  refreshControls();
  if(!lost){returnTransferFocus(deferredTransferFocus);deferredTransferFocus=null;}
 };
 const updatePause=()=>{pause.textContent=paused?'Resume':'Pause';pauseNotice.hidden=!paused;refreshControls();};
 const togglePause=()=>{
  if(pause.disabled||loading||!viewport.setPaused(!paused))return false;
  paused=!paused;updatePause();return true;
 };
 pause.addEventListener('click',togglePause,{signal:life.signal});
 canvas.addEventListener('keydown',event=>{
  if(event.target===canvas&&isPauseShortcut(event)&&togglePause())event.preventDefault();
 },{signal:life.signal});
 const jumpButton=controls?.querySelector<HTMLButtonElement>('[data-control="jump"]');
 const jumpHint=document.querySelector<HTMLElement>('#jump-hint');
 const play=()=>{
  if(!graphicsNotice.hidden||loading)return;
  const canJump=current.physics?.jumpSpeed!==0;
  if(jumpButton)jumpButton.hidden=!canJump;
  if(jumpHint)jumpHint.hidden=!canJump;
  gameControls?.reset();generation++;paused=false;finished=false;resumeAfterGraphics=false;deferredTransferFocus=null;
  updatePause();updateReplay(true);next.hidden=true;timer.textContent=timerText();
  viewport.start(current,s=>{
   const final=index===levels.length-1;
   if(s.won&&!final&&index+1>progress.levelIndex){progress={...progress,levelIndex:index+1};updateReplay();}
   const lines=hudLines(settings,s);
   if(s.won&&final&&levels.length>1){
    lines.push('Game complete!');
    if(!progress.completed){progress={levelIndex:index,completed:true};updateReplay();progressNotice.textContent='Campaign completed. Save progress to keep this milestone.';}
   }
   const message=(levels.length>1?levels[index].sceneName+' · ':'')+lines.join(' · ');
   if(!loading&&hud.textContent!==message)hud.textContent=message;
   if(settings.showTimer)timer.textContent=timerText(s.elapsedSeconds);
   finished=!!(s.won||s.lost);next.hidden=!s.won||final;pause.disabled=finished||loading||!graphicsNotice.hidden;
  });
 };
 async function go(target:number,trigger:HTMLButtonElement|HTMLInputElement,{restored,resetCampaign}:{restored?:CampaignProgress;resetCampaign?:true}={}){
  if(loading||!graphicsNotice.hidden||life.signal.aborted)return;
  const origin=document.activeElement===trigger?trigger:null;
  const wasPaused=paused,oldHud=hud.textContent,oldProgress=progress;loading=true;generation++;viewport.setPaused(true);refreshControls();
  if(hosted)hud.textContent='Loading level: '+levels[target].sceneName;
  try{const candidate=target===index?current:await getLevel(target);if(life.signal.aborted)return;if(!graphicsNotice.hidden)throw Error('Graphics unavailable; retry after recovery');current=candidate;index=target;const restoredProgress=restored?keepBestProgress(oldProgress,restored):null;
   if(resetCampaign)progress={levelIndex:0,completed:false};
   else if(restoredProgress)progress=restoredProgress;
   loading=false;play();
   if(resetCampaign)progressNotice.textContent='New campaign started. Previously downloaded saves are unchanged.';
   else if(restored&&restoredProgress){
    const kept=restoredProgress.completed&&!restored.completed?' Kept completed campaign.':restoredProgress.levelIndex>restored.levelIndex?' Kept progress through '+levels[restoredProgress.levelIndex].sceneName+'.':'';
    progressNotice.textContent=(restored.completed?'Loaded completed campaign. Replay: ':'Loaded level: ')+levels[index].sceneName+(kept?'.'+kept:'');
   }}
  catch(error){
   if(life.signal.aborted)return;
   progress=oldProgress;loading=false;hud.textContent=oldHud;progressNotice.textContent=String(error);
   if(!wasPaused){if(graphicsNotice.hidden)viewport.setPaused(false,{focus:false});else resumeAfterGraphics=true;}
   paused=wasPaused;updatePause();
   if(graphicsNotice.hidden)returnTransferFocus(origin);
   else if(origin&&canReturnFocus(origin))deferredTransferFocus=origin;
  }
 }
 save.addEventListener('click',()=>{try{const url=URL.createObjectURL(new Blob([JSON.stringify(makeProgress(project,progress,fingerprint))],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='game-studio-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);progressNotice.textContent=progress.completed?'Saved completed campaign.':'Saved level: '+levels[progress.levelIndex].sceneName;}catch(error){progressNotice.textContent=String(error);}});
 load.addEventListener('change',async()=>{
  const file=load.files?.[0];load.value='';if(!file)return;
  const selection=++progressSelection,before=generation;
  try{
   if(file.size>4096)throw Error('Save file exceeds size limit');
   const raw=await file.text();
   if(selection!==progressSelection||life.signal.aborted)return;
   const saved=readProgress(raw,project,fingerprint);
   if(generation!==before||!graphicsNotice.hidden||loading)throw Error('Game changed during load; try again');
   await go(saved.levelIndex,load,{restored:saved});
  }catch(error){if(selection===progressSelection&&!life.signal.aborted)progressNotice.textContent=String(error);}
 });
 progressControls.hidden=levels.length<2;
 replay.addEventListener('click',()=>{
  if(replay.disabled||!replayLevel.value)return;
  const target=Number(replayLevel.value);
  if(Number.isInteger(target)&&target>=0&&target<=progress.levelIndex&&target<levels.length)void go(target,replay);
 });
 newCampaign.addEventListener('click',()=>{
  if(newCampaign.disabled)return;
  if(window.confirm('Start over at level 1 and reset unlocked levels in this session? Downloaded saves are unchanged.'))void go(0,newCampaign,{resetCampaign:true});
 });
 next.addEventListener('click',()=>{if(!graphicsNotice.hidden||next.hidden||index>=levels.length-1)return;void go(index+1,next);});
 window.addEventListener('pointerdown',viewport.unlockAudio,{once:true});restart.addEventListener('click',play);play();
 }catch(error){if(life.signal.aborted)return;dispose();hud.textContent=String(error);restart.disabled=pause.disabled=save.disabled=load.disabled=true;}
}
void main();
