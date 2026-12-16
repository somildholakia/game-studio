import {isFrameShortcut,isPauseShortcut} from './runtime/controls';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {entity,initialProject,parseProject,replaceEntity,duplicateEntity,roles,type Project,type Entity,type Role} from './core/project';
import {start,commit,undo,redo} from './core/history';
import {createWorkspaceSession,WorkspaceConflictError} from './core/persistence';
import {treasureTemplate,platformTemplate,terrainTemplate,adventureCampaign,physicsTemplate,skyTransitTemplate,skyforgeExpedition} from './core/templates';
import type {mountViewport,PlayStatus} from './engine/viewport';
import {rendererRetryDelays,useStartupAntialias} from './engine/rendererStartup';
import {bounds,checkpointSpawnPosition} from './runtime/collision';
import {meshToGlb} from './core/glbExport';
import {MeshUvPanel} from './editor/MeshUvPanel';
import {DiagnosticsPanel} from './editor/DiagnosticsPanel';
import {DecorationTransferPanel} from './editor/DecorationTransferPanel';
import {PatrolPanel} from './editor/PatrolPanel';
import {BodyPanel} from './editor/BodyPanel';
import {MAX_PLATFORMS} from './runtime/patrol';
import {MAX_BODIES} from './runtime/bodies';
import {GraphicsPanel} from './editor/GraphicsPanel';
import type {RenderMetrics} from './core/graphics';
import {StudioTabs} from './editor/StudioTabs';
import {SceneObjectBrowser} from './editor/SceneObjectBrowser';
import {PresentationPanel} from './editor/PresentationPanel';
import {defaultPresentation,hudBackdrop,hudFontSize,hudLines,timerText} from './core/presentation';
import {ScenePanel} from './editor/ScenePanel';
import {campaign,campaignStartingAt,orderedScenes,sceneProject,activeScene,switchScene,renameLevelCounter,MAIN_SCENE} from './core/scenes';
import {CharacterRigPanel} from './editor/CharacterRigPanel';
import {EnvironmentPanel} from './editor/EnvironmentPanel';
import {TerrainPanel} from './editor/TerrainPanel';
import {validTerrainTransform,bakeTerrainMesh} from './core/terrain';
import {TouchControls} from './editor/TouchControls';
import {AudioPanel} from './editor/AudioPanel';
import {RoomPanel} from './editor/RoomPanel';
import {RacePanel} from './editor/RacePanel';
import {CreatorToolPanel} from './editor/CreatorToolPanel';
import {WasmToolPanel} from './editor/WasmToolPanel';
import {PackPanel} from './editor/PackPanel';
import {GitHubPanel} from './editor/GitHubPanel';
import {CloudBackupPanel} from './editor/CloudBackupPanel';
import {ProjectPanel} from './editor/ProjectPanel';
import {ProjectBundlePanel} from './editor/ProjectBundlePanel';
import {HostedPublishPanel} from './editor/HostedPublishPanel';
import {downloadProjectJson} from './editor/projectDownload';
import {QuickGameGeneratorPanel} from './editor/QuickGameGeneratorPanel';
import {CollaborationPanel} from './editor/CollaborationPanel';
import {AIPlanPanel} from './editor/AIPlanPanel';
import {MeshPanel} from './editor/MeshPanel';
import {MeshShadingPanel} from './editor/MeshShadingPanel';
import {MeshModifierPanel} from './editor/MeshModifierPanel';
import {MAX_MODIFIER_OBJECTS} from './core/meshModifiers';
import {AnimationPanel} from './editor/AnimationPanel';
import {RulePanel} from './editor/RulePanel';
import {RuleTransferPanel} from './editor/RuleTransferPanel';
import {MAX_SOUND_REFERENCES} from './runtime/wav';
import {GatePanel} from './editor/GatePanel';
import {MAX_IMAGE_TEXTURES} from './core/textures';
import {WorldSettings,MaterialSettings} from './editor/WorldSettings';
import {MaterialLibraryPanel} from './editor/MaterialLibraryPanel';
import {ShaderGraphPanel} from './editor/ShaderGraphPanel';
import {MAX_SHADER_GRAPHS} from './core/shaderGraph';
import type {Tool} from './engine/gizmos';
import {AssetPanel} from './editor/AssetPanel';
import {addModel} from './core/prefabs';
import type {ModelAsset} from './core/assets';
import {downloadGame,type PlayableExportScope} from './core/exportGame';
import './style.css';
import {GameBoard} from './editor/GameBoard';
import {Studio} from './flow/Studio';
import {Transfer} from './flow/Transfer';
const workspace=createWorkspaceSession();
type Boot={project:Project;error:string};
function App(){
 const [boot,setBoot]=useState<Boot|null>(null);
 useEffect(()=>{let live=true;void workspace.restore().then(p=>{if(live)setBoot({project:p??initialProject(),error:''});}).catch(()=>{if(live)setBoot({project:initialProject(),error:'Saved project could not be restored. Automatic saving is disabled to preserve existing data.'});});return()=>{live=false;};},[]);
 return boot?<Editor boot={boot}/>:<main><header><strong>GAME STUDIO</strong></header><p role="status">Opening local project…</p></main>;
}
function Editor({boot}:{boot:Boot}){
 const [h,setH]=useState(()=>start(boot.project));const p=h.present;
 const [savedProject,setSavedProject]=useState<Project|null>(boot.project);
 const [metrics,setMetrics]=useState<RenderMetrics|null>(null);const [graphicsLost,setGraphicsLost]=useState(false);const [viewReady,setViewReady]=useState(false);const [rendererAttempt,setRendererAttempt]=useState(0);const [rendererError,setRendererError]=useState('');const retryBudget=useRef(0);
 const [saveEnabled,setSaveEnabled]=useState(!boot.error);const overwriteNext=useRef(false);
 const [workspaceConflict,setWorkspaceConflict]=useState(false),[recoveryBusy,setRecoveryBusy]=useState(false),[recoveryNote,setRecoveryNote]=useState('');
 const recovering=useRef(false),[libraryRevision,setLibraryRevision]=useState(0);
 const [cameraNote,setCameraNote]=useState('');
 const [leftTab,setLeftTab]=useState<'All'|'Scene'|'Projects'|'Assets'>('All');const [rightTab,setRightTab]=useState<'All'|'Object'|'World'|'Gameplay'|'AI'>('All');
 const [selected,setSelected]=useState('');const [error,setError]=useState(boot.error);
 const [playableBusy,setPlayableBusy]=useState<PlayableExportScope|null>(null),[playableError,setPlayableError]=useState('');const exportingPlayable=useRef(false);
 const [vertexMode,setVertexMode]=useState(false);const [vertexIndex,setVertexIndex]=useState(0);
 const [preview,setPreview]=useState<number|null>(null);
 const [tool,setTool]=useState<Tool>('move');const [snap,setSnap]=useState(false);
 const [session,setSession]=useState<{levels:Project[];index:number;checkpointName?:string}|null>(null);
 const [raceTools,setRaceTools]=useState(false),[raceConnected,setRaceConnected]=useState(false);
 const [playing,setPlaying]=useState(false);const [paused,setPaused]=useState(false);const [status,setStatus]=useState<PlayStatus>({collected:0,total:0,won:false,score:0,message:''});const [storage,setStorage]=useState('Local save pending');
 const current=useRef(p);current.current=p;const playingRef=useRef(false);const playButton=useRef<HTMLButtonElement>(null),campaignButton=useRef<HTMLButtonElement>(null),laterCampaignButton=useRef<HTMLButtonElement>(null),checkpointPlayButton=useRef<HTMLButtonElement>(null);
 const launchedFrom=useRef<'scene'|'campaign'|'later'|'checkpoint'>('scene');const returnPlayFocus=useRef(false);
 useEffect(()=>{if(!playing&&returnPlayFocus.current){returnPlayFocus.current=false;const target=launchedFrom.current==='checkpoint'?checkpointPlayButton.current:launchedFrom.current==='later'?laterCampaignButton.current:launchedFrom.current==='campaign'?campaignButton.current:playButton.current;if(target&&!target.disabled)target.focus();else workspaceHeading.current?.focus();}},[playing]);
 const workspaceHeading=useRef<HTMLHeadingElement>(null),inspectorHeading=useRef<HTMLHeadingElement>(null),projectFile=useRef<HTMLInputElement>(null);
 const undoButton=useRef<HTMLButtonElement>(null),redoButton=useRef<HTMLButtonElement>(null);
 const nextHistoryFocus=useRef<'undo'|'redo'|null>(null);
 useLayoutEffect(()=>{
  const pending=nextHistoryFocus.current;
  if(!pending)return;
  nextHistoryFocus.current=null;
  const target=pending==='undo'?undoButton.current:redoButton.current;
  if(target&&!target.disabled)target.focus({preventScroll:true});
 },[h]);
 const runHistory=(action:'undo'|'redo')=>{
  const source=action==='undo'?undoButton.current:redoButton.current;
  const available=action==='undo'?h.past.length:h.future.length;
  if(available===1&&source===document.activeElement)nextHistoryFocus.current=action==='undo'?'redo':'undo';
  setH(action==='undo'?undo:redo);
 };

 const canvas=useRef<HTMLCanvasElement>(null);const view=useRef<ReturnType<typeof mountViewport>|null>(null);
 const viewportRegion=useRef<HTMLElement>(null),retryRendererButton=useRef<HTMLButtonElement>(null);
 const recoveringRendererFocus=useRef(false),manualRendererRecovery=useRef(false);
 const retryRenderer=()=>{
  recoveringRendererFocus.current=document.activeElement===retryRendererButton.current;
  if(recoveringRendererFocus.current)viewportRegion.current?.focus({preventScroll:true});
  retryBudget.current=0;manualRendererRecovery.current=true;
  setRendererError('retrying');
  setRendererAttempt(a=>a+1);
 };
 useEffect(()=>{
  if(!recoveringRendererFocus.current||(!viewReady&&(!rendererError||rendererError==='retrying')))return;
  recoveringRendererFocus.current=false;
  if(document.activeElement!==viewportRegion.current)return;
  const target=viewReady?playButton.current:retryRendererButton.current;
  if(target&&!target.disabled)target.focus({preventScroll:true});
 },[viewReady,rendererError]);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined,live=true;
  setViewReady(false);setRendererError('');
  const fail=(error:unknown)=>{
   if(!live)return;
   view.current?.dispose();view.current=null;
   const delay=rendererRetryDelays[retryBudget.current];
   if(delay!==undefined){retryBudget.current++;setRendererError('retrying');timer=setTimeout(()=>{if(live)setRendererAttempt(a=>a+1);},delay);}
   else setRendererError('3D renderer could not start: '+String(error));
  };
  void import('./engine/viewport').then(({mountViewport})=>{
   if(!live)return;
   try{
    const mounted=mountViewport(canvas.current!,setSelected,setError,(id,transform)=>{
     if(playingRef.current)return;
     const original=current.current.entities.find(e=>e.id===id);
     if(original?.kind==='terrain'&&!validTerrainTransform(transform)){setError('Terrain rotation is locked; scale must be positive.');view.current?.sync(current.current);return;}
     if(![...transform.position,...transform.rotation,...transform.scale].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)){setError('Invalid transform');view.current?.sync(current.current);return;}
     setH(old=>{const e=old.present.entities.find(x=>x.id===id);return e?commit(old,replaceEntity(old.present,{...e,...transform})):old;});
    },setMetrics,setVertexIndex,setGraphicsLost,useStartupAntialias(retryBudget.current,manualRendererRecovery.current));
    if(!live){mounted.dispose();return;}
    view.current=mounted;setViewReady(true);retryBudget.current=0;
   }catch(error){fail(error);}
  }).catch(fail);
  return()=>{live=false;clearTimeout(timer);view.current?.dispose();view.current=null;};
 },[rendererAttempt]);
 useEffect(()=>{if(viewReady&&!playing)view.current?.preview(p,preview);},[p,playing,preview,rendererAttempt,viewReady]);
 useEffect(()=>{setPreview(null);setVertexMode(false);setVertexIndex(0);setCameraNote('');},[selected,p.sceneId]);
 useEffect(()=>{if(viewReady)view.current?.setVertexMode(!playing&&vertexMode&&!p.entities.find(e=>e.id===selected)?.meshModifiers,Math.min(vertexIndex,Math.max(0,(p.entities.find(e=>e.id===selected)?.mesh?.vertices.length??1)-1)));},[playing,vertexMode,vertexIndex,p,selected,rendererAttempt,viewReady]);
 useEffect(()=>{if(viewReady)view.current?.setTool(selected,tool,snap);},[selected,tool,snap,playing,rendererAttempt,viewReady]);
 useEffect(()=>{if(!saveEnabled){setStorage('Autosave disabled — export a backup');return;}let live=true;setStorage('Saving locally…');const overwrite=overwriteNext.current;overwriteNext.current=false;void workspace.persist(p,overwrite).then(()=>{if(live){setSavedProject(p);setStorage('Saved on this device');}}).catch(error=>{if(!live)return;if(error instanceof WorkspaceConflictError){setError(error.message);setWorkspaceConflict(true);setSaveEnabled(false);}else setStorage('Local save failed — export a backup');});return()=>{live=false;};},[p,saveEnabled]);
 const change=(next:Project)=>{if(playingRef.current)return;if([...next.entities,...(next.levels??[]).flatMap(l=>l.entities),...(next.prefabs??[]).map(f=>f.source)].filter(e=>e.shader).length>MAX_SHADER_GRAPHS){setError('Maximum 64 shader graph references per project');return;}if([...next.entities,...(next.levels??[]).flatMap(l=>l.entities),...(next.prefabs??[]).map(f=>f.source)].filter(e=>e.meshModifiers).length>MAX_MODIFIER_OBJECTS){setError('Maximum 32 modifier objects per project');return;}const soundCount=[next,...(next.levels??[])].reduce((n,l)=>n+Object.keys(l.audio?.samples??{}).length,0);if(soundCount>MAX_SOUND_REFERENCES){setError('Maximum 24 embedded sound references per project');return;}const imageCount=[...next.entities,...(next.levels??[]).flatMap(l=>l.entities),...(next.prefabs??[]).map(f=>f.source)].filter(e=>e.material?.imageTexture).length;if(imageCount>MAX_IMAGE_TEXTURES){setError('Maximum 48 embedded image texture references per project');return;}if(next.entities.filter(e=>e.role==='platform').length>MAX_PLATFORMS){setError('Maximum 128 platforms per level');return;}if(next.entities.filter(e=>e.role==='dynamic').length>MAX_BODIES){setError('Maximum 64 dynamic bodies per level');return;}if(next.entities.length+(next.levels??[]).reduce((sum,l)=>sum+l.entities.length,0)>20000){setError('Game exceeds the 20,000 entity limit.');return;}setH(old=>commit(old,next));};const active=p.entities.find(e=>e.id===selected);
 const focusDiagnosticScene=useRef(false),addObjectTools=useRef<HTMLFieldSetElement>(null);
 useLayoutEffect(()=>{
  if(leftTab==='Scene'&&focusDiagnosticScene.current){
   focusDiagnosticScene.current=false;addObjectTools.current?.focus();
  }
 },[leftTab]);
 const openDiagnosticLevel=(levelId:string)=>{
  if(playingRef.current)return;
  const now=current.current;
  if(!orderedScenes(now).some(scene=>scene.id===levelId))return;
  if((now.sceneId??MAIN_SCENE)!==levelId)change(switchScene(now,levelId));
  setSelected('');setPreview(null);setRightTab('All');
  focusDiagnosticScene.current=true;setLeftTab('Scene');
 };
 const openDiagnosticObject=(levelId:string,entityId:string)=>{
  if(playingRef.current)return;
  const now=current.current;
  const level=orderedScenes(now).find(scene=>scene.id===levelId);
  if(!level?.entities.some(e=>e.id===entityId))return;
  if((now.sceneId??MAIN_SCENE)!==levelId)change(switchScene(now,levelId));
  setSelected(entityId);setPreview(null);setRightTab('Object');inspectorHeading.current?.focus();
 };
 const removeSelected=()=>{
  if(playingRef.current||!active)return;
  change({...p,entities:p.entities.filter(entity=>entity.id!==active.id)});
  setSelected('');
  // The edit fieldset (including Delete) disappears with the selected object.
  // Focus its stable heading so the next Tab reaches the Inspector toolbar.
  inspectorHeading.current?.focus();
 };
 const add=(kind:Entity['kind'])=>{if(p.entities.length>=10000){setError('Scene entity limit reached');return;}const e=entity(kind);change({...p,entities:[...p.entities,e]});setSelected(e.id);};
 const edit=(e:Entity)=>{if(e.role==='dynamic'&&p.entities.filter(x=>x.role==='dynamic'&&x.id!==e.id).length>=MAX_BODIES){setError('Maximum 64 dynamic bodies per level');return;}if(e.kind==='terrain'&&!validTerrainTransform(e)){setError('Terrain rotation is locked; scale must be positive.');return;}change(replaceEntity(p,e));};
 const recoverWorkspace=async()=>{
  if(recovering.current||!workspaceConflict||playingRef.current)return;
  recovering.current=true;setRecoveryBusy(true);setRecoveryNote('Saving a recovery copy…');
  const local=current.current;
  try{
   const recovered=await workspace.recover(local);setLibraryRevision(n=>n+1);
   if(current.current!==local||playingRef.current){
    setRecoveryNote('Saved a recovery copy in Project library. Your current workspace changed while saving, so it was not replaced. Try again to recover.');return;
   }
   setH(start(recovered.project));setSavedProject(recovered.project);setSelected('');setPreview(null);
   setError('');setWorkspaceConflict(false);setSaveEnabled(true);
   setRecoveryNote('Reopened the saved workspace. Find your previous edits in Project library: '+recovered.copy.name+'.');
   workspaceHeading.current?.focus();
  }catch{setRecoveryNote('Could not save a recovery copy. Your current edits are still open. Use Export project to keep a file backup.');}
  finally{recovering.current=false;setRecoveryBusy(false);}
 };
 const save=()=>downloadProjectJson(p);
 const exportPlayable=async(scope:PlayableExportScope)=>{if(exportingPlayable.current||playingRef.current)return;exportingPlayable.current=true;setPlayableBusy(scope);setPlayableError('');
  try{await downloadGame(p,scope);}catch(e){setPlayableError(e instanceof Error?e.message:String(e));}
  finally{exportingPlayable.current=false;setPlayableBusy(null);}
 };
 const importModel=(asset:ModelAsset)=>{if(playingRef.current){setError('Stop the game before importing models.');return;}try{const now=current.current;const next=addModel(now,asset);if(next!==now)setH(old=>commit(old,next));setError('');}catch(err){setError(String(err));}};
 const play=(levels:Project[]=[sceneProject(p,activeScene(p))],index=0,checkpointName?:string)=>{try{if(!view.current)throw Error('3D renderer unavailable');setPreview(null);view.current.start(levels[index],setStatus);setPaused(false);setSession({levels,index,checkpointName});setStatus({collected:0,total:levels[index].entities.filter(e=>e.role==='collectible').length,won:false,score:0,message:''});playingRef.current=true;setPlaying(true);setError('');}catch(e){setError(String(e));}};
 const playCampaign=(fromCurrent=false)=>{
  try{
   if(fromCurrent){
    const {levels,index}=campaignStartingAt(p,p.sceneId??MAIN_SCENE);
    launchedFrom.current='later';play(levels,index);
   }else{launchedFrom.current='campaign';play(campaign(p));}
  }catch(e){setError(String(e));}
 };
 const playFromCheckpoint=(checkpoint:Entity)=>{
  if(!viewReady||graphicsLost||playingRef.current||checkpoint.role!=='checkpoint')return;
  const level=sceneProject(p,activeScene(p)),player=level.entities.find(e=>e.role==='player');
  if(!player){setError('Add a player spawn before playing.');return;}
  const position=checkpointSpawnPosition(bounds(checkpoint),bounds(player).half[1]);
  launchedFrom.current='checkpoint';
  play([{...level,entities:level.entities.map(e=>e.id===player.id?{...e,position}:e)}],0,checkpoint.name);
 };
 const togglePause=()=>{
  if(!playingRef.current||raceConnected||graphicsLost||status.won||status.lost||!view.current?.setPaused(!paused))return false;
  setPaused(!paused);return true;
 };
 const stop=()=>{returnPlayFocus.current=true;view.current?.stop(p);playingRef.current=false;setPlaying(false);setPaused(false);setSession(null);setRaceTools(false);setRaceConnected(false);};
 const campaignOrder=orderedScenes(p),hasLaterStart=campaignOrder.findIndex(s=>s.id===(p.sceneId??MAIN_SCENE))>0;
 const saveStatus=!saveEnabled||storage.startsWith('Local save failed')||savedProject===p?storage:'Saving locally…';
 function frameActiveSelection(){
  if(!active||playing||!viewReady||graphicsLost)return false;
  const target=view.current?.frameSelection(active.id);
  setCameraNote(target?'Viewport centered on '+active.name+' ('+target.map(n=>Number(n.toFixed(2))).join(', ')+').':'Could not frame the selected object.');
  return true;
 }
 return <main><Transfer apply={project=>{setPreview(null);change(project);setSelected('')}}/><nav className="editor-jumps" aria-label="Editor keyboard navigation"><button onClick={()=>workspaceHeading.current?.focus()}>Focus workspace</button><button onClick={()=>canvas.current?.focus()}>Focus viewport</button><button onClick={()=>inspectorHeading.current?.focus()}>Focus inspector</button></nav><header><strong>GAME STUDIO</strong><a href="./" style={{color:'#ffca91'}}>Flow editor</a><span>{p.name}</span><GameBoard disabled={playing} apply={project=>{setPreview(null);change(project);setSelected("");}}/>
 {playing?<><button onClick={stop}>■ Stop</button><button aria-keyshortcuts="P" disabled={raceConnected||graphicsLost||status.won||status.lost} onClick={togglePause}>{paused?'Resume':'Pause'}</button></>:<button ref={playButton} className="play" disabled={!viewReady||graphicsLost} onClick={()=>{launchedFrom.current='scene';play();}}>▶ Play</button>}
 <button ref={campaignButton} disabled={!viewReady||graphicsLost||playing||campaignOrder.length<2} onClick={()=>playCampaign()}>Play campaign</button>{hasLaterStart&&<button ref={laterCampaignButton} disabled={!viewReady||graphicsLost||playing} onClick={()=>playCampaign(true)}>Play campaign from current level</button>}<button ref={undoButton} disabled={playing||!h.past.length} onClick={()=>runHistory('undo')}>Undo</button><button ref={redoButton} disabled={playing||!h.future.length} onClick={()=>runHistory('redo')}>Redo</button><button onClick={save}>Export project</button><button disabled={playing||!!playableBusy} aria-busy={playableBusy==='campaign'} onClick={()=>void exportPlayable('campaign')}>{playableBusy==='campaign'?'Preparing playable HTML…':'Export playable HTML'}</button>{campaignOrder.length>1&&<button disabled={playing||!!playableBusy} aria-busy={playableBusy==='current-level'} onClick={()=>void exportPlayable('current-level')}>{playableBusy==='current-level'?'Preparing current level HTML…':'Export current level HTML'}</button>}{playableError&&<p role="alert" className="error">{playableError}</p>}<button disabled={playing} onClick={()=>projectFile.current?.click()}>Import project</button><input ref={projectFile} type="file" disabled={playing} accept=".json" aria-label="Project file" hidden onChange={async e=>{const input=e.currentTarget;try{const f=input.files?.[0];if(f){if(f.size>10000000)throw Error('Project exceeds 10 MB');change(parseProject(await f.text()));setSelected('');setError('');}}catch(err){setError(String(err));}input.value='';}}/></header>
 <section className="workspace"><aside aria-labelledby="workspace-heading"><h2 id="workspace-heading" ref={workspaceHeading} tabIndex={-1}>Workspace</h2><StudioTabs label="Workspace sections" options={['All','Scene','Projects','Assets'] as const} value={leftTab} onChange={setLeftTab}/><div hidden={leftTab!=='All'&&leftTab!=='Projects'}><DiagnosticsPanel project={p} disabled={playing} onOpenObject={openDiagnosticObject} onOpenLevel={openDiagnosticLevel}/>{playing&&session&&session.checkpointName===undefined&&<><button disabled={raceConnected||paused||graphicsLost} onClick={()=>setRaceTools(v=>!v)}>{raceTools?'Use presence room tools':'Use shared race tools'}</button>{raceTools?<RacePanel key={'race:'+session.index} project={session.levels[session.index]} getInput={()=>view.current?.getInput()??{x:0,z:0,jump:false}} onConnect={(project,snapshot,id)=>{if(!view.current||!playingRef.current)throw Error('Play session ended');view.current.start(project,setStatus);view.current.setRaceSnapshot(snapshot,id);setPaused(false);setRaceConnected(true);}} onSnapshot={(snapshot,id)=>view.current?.setRaceSnapshot(snapshot,id)} onDisconnect={()=>{setRaceConnected(false);if(playingRef.current&&view.current){try{view.current.start(session.levels[session.index],setStatus);setPaused(false);}catch(e){setError(String(e));}}}} focus={()=>canvas.current?.focus()}/>:<RoomPanel key={session.levels[session.index].sceneId} project={session.levels[session.index]} getPosition={()=>view.current?.getPosition()??null} onPeers={peers=>view.current?.setPeers(peers)}/>}</>}<ScenePanel project={p} disabled={playing} onChange={next=>{change(next);setSelected('');setPreview(null);}}/><GitHubPanel project={p} disabled={playing} onOpen={next=>{if(playingRef.current)return;change(next);setSelected('');setPreview(null);}}/><CloudBackupPanel project={p} disabled={playing} onLibraryChange={()=>setLibraryRevision(n=>n+1)} onOpen={next=>{if(playingRef.current)return;change(next);setSelected('');setPreview(null);}}/><CollaborationPanel project={p} disabled={playing} onApply={next=>{change(next);setSelected('');setPreview(null);}}/><QuickGameGeneratorPanel project={p} disabled={playing} onOpen={next=>{change(next);setSelected('');setPreview(null);}}/><HostedPublishPanel project={p} disabled={playing}/><ProjectBundlePanel project={p} disabled={playing} onOpen={next=>{change(next);setSelected('');setPreview(null);}}/><ProjectPanel refreshRevision={libraryRevision} project={p} disabled={playing} canOpen={base=>current.current===base&&!playingRef.current} onOpen={next=>{if(playingRef.current)return;change(next);setSelected('');setPreview(null);}}/><button disabled={playing} onClick={()=>{change(treasureTemplate());setSelected('');}}>Load Treasure Run</button><button disabled={playing} onClick={()=>{change(platformTemplate());setSelected('');}}>Load Sky Steps</button><button disabled={playing} onClick={()=>{change(terrainTemplate());setSelected('');}}>Load Meadow Explorer</button><button disabled={playing} onClick={()=>{change(adventureCampaign());setSelected('');}}>Load Adventure Campaign</button><button disabled={playing} onClick={()=>{change(physicsTemplate());setSelected('');}}>Load Physics Playground</button><button disabled={playing} onClick={()=>{change(skyTransitTemplate());setSelected('');}}>Load Sky Transit</button><button disabled={playing} onClick={()=>{change(skyforgeExpedition());setSelected('');}}>Load Skyforge Expedition</button><p className="hint">Choose a game template. Undo restores your previous scene.</p></div><div hidden={leftTab!=='All'&&leftTab!=='Scene'}><fieldset ref={addObjectTools} tabIndex={-1} disabled={playing}><legend>Add object</legend><div className="tools">{(['box','sphere','ground','cylinder','cone','torus','character','mesh','terrain'] as const).map(k=><button key={k} onClick={()=>add(k)}>+ {k}</button>)}</div></fieldset><SceneObjectBrowser entities={p.entities} selected={selected} disabled={playing} onSelect={setSelected}/></div><div hidden={leftTab!=='All'&&leftTab!=='Assets'}><CreatorToolPanel project={p} disabled={playing} onChange={change}/><WasmToolPanel project={p} disabled={playing} onChange={change}/><PackPanel project={p} disabled={playing} onChange={change}/><AssetPanel project={p} selected={active} disabled={playing} onChange={change} onSelect={setSelected} onInspectObject={openDiagnosticObject} onImport={importModel} onError={setError}/></div></aside>
 <article ref={viewportRegion} tabIndex={-1} aria-label="Game viewport"><div className="viewport-label">{playing?'PLAY · WASD / Arrows'+(session?.levels[session.index].physics?.jumpSpeed===0?'':' · Space to jump')+' · P to pause/resume':'WORLD · Perspective'}</div>{!playing&&<div className="viewport-tools" role="group" aria-label="Transform tools"><StudioTabs label="Viewport transform modes" options={['select','move','rotate','scale'] as const} value={tool} onChange={setTool} className="viewport-transform-modes"/><label><input type="checkbox" checked={snap} onChange={e=>setSnap(e.target.checked)}/> Snap</label><button disabled={!active||!viewReady||graphicsLost} aria-keyshortcuts="F" title="Frame selection (F while the 3D viewport is focused)" onClick={frameActiveSelection}>Frame selection</button><button disabled={!viewReady||graphicsLost} onClick={()=>{if(view.current?.resetEditorView())setCameraNote('Viewport reset.');}}>Reset view</button><p className="viewport-camera-note" aria-live="polite">{cameraNote}</p></div>}<canvas key={rendererAttempt} ref={canvas} tabIndex={0} aria-label="3D game viewport" onKeyDown={event=>{
  if(event.target!==event.currentTarget)return;
  if(isPauseShortcut(event.nativeEvent)&&togglePause()){event.preventDefault();return;}
  if(isFrameShortcut(event.nativeEvent)&&frameActiveSelection())event.preventDefault();
 }}/>{playing&&!paused&&!graphicsLost&&<TouchControls canJump={(session?.levels[session.index].physics?.jumpSpeed)!==0} onChange={(control,active)=>view.current?.setControl(control,active)} onVirtualJump={()=>view.current?.requestVirtualJump()??true}/>}{playing&&<div className="game-hud" data-hud-position={p.presentation?.hudPosition} style={{color:(p.presentation??defaultPresentation).hudColor,backgroundColor:hudBackdrop(p.presentation??defaultPresentation),fontSize:hudFontSize(p.presentation??defaultPresentation)}}>{p.presentation?.showTimer&&<div role="timer" aria-live="off">{timerText(status.elapsedSeconds)}</div>}<div role="status">{session?.checkpointName!==undefined&&<div>Checkpoint preview: {session.checkpointName}</div>}{paused&&<div>Paused</div>}{hudLines(p.presentation??defaultPresentation,status).map((line,i)=><div key={i}>{line}</div>)}{session&&session.levels.length>1&&<div>{session.levels[session.index].sceneName} · {session.index+1}/{session.levels.length}</div>}{!raceConnected&&(status.won||status.lost)&&<><button onClick={()=>session?play(session.levels,session.index,session.checkpointName):play()}>Restart</button>{status.won&&session&&session.index+1<session.levels.length&&<button onClick={()=>play(session.levels,session.index+1)}>Next level</button>}{status.won&&session&&session.levels.length>1&&session.index+1===session.levels.length&&<div>Game complete!</div>}</>}</div></div>}{!viewReady&&!rendererError&&<div role="status" className="hint">Loading the 3D viewport. You can keep editing and saving your project.</div>}{rendererError==='retrying'?<div role="status" className="hint">Starting the 3D renderer again. You can keep editing.</div>:rendererError&&<div className="error" role="alert">{rendererError}. Your project can still be edited or exported. <button ref={retryRendererButton} onClick={retryRenderer}>Retry renderer</button></div>}{graphicsLost&&<div className="error" role="alert" data-testid="graphics-recovery">Graphics context lost. Simulation suspended; waiting for browser restoration. You can export your project.</div>}{error&&<div className="error" role="alert">{error}</div>}</article>
 <aside aria-labelledby="inspector-heading"><h2 id="inspector-heading" ref={inspectorHeading} tabIndex={-1}>Inspector</h2><StudioTabs label="Inspector sections" options={['All','Object','World','Gameplay','AI'] as const} value={rightTab} onChange={setRightTab}/><div hidden={rightTab!=='All'&&rightTab!=='AI'}><AIPlanPanel project={p} onChange={change} disabled={playing}/></div><div hidden={rightTab!=='All'&&rightTab!=='Gameplay'}><AudioPanel key={p.sceneId??'main'} value={p.audio} disabled={playing} onChange={audio=>{const now=current.current;if(now.sceneId===p.sceneId&&now.audio===p.audio)change({...now,audio});else setError('Level audio changed during editing. Try again.');}}/><RulePanel selected={selected} key={p.sceneId??MAIN_SCENE} entities={p.entities} value={p.logic} disabled={playing} onCreateObjective={logic=>change({...p,logic,presentation:{...(p.presentation??defaultPresentation),showCounters:true}})} onRenameCounter={(source,target)=>change(renameLevelCounter(current.current,source,target))} onChange={logic=>change({...p,logic})}/><RuleTransferPanel key={'rule-copy:'+(p.sceneId??MAIN_SCENE)} project={p} disabled={playing} onChange={change}/><PresentationPanel value={p.presentation} disabled={playing} onChange={presentation=>change({...p,presentation})}/></div><div hidden={rightTab!=='All'&&rightTab!=='World'}><GraphicsPanel onCapture={()=>view.current?.captureDeviceProfile()??null} value={p.graphics} metrics={metrics} disabled={playing} onChange={graphics=>change({...p,graphics})}/><EnvironmentPanel key={'environment:'+(p.sceneId??MAIN_SCENE)} otherLevels={orderedScenes(p).filter(level=>level.id!==(p.sceneId??MAIN_SCENE))} value={p.environment} disabled={playing} onChange={environment=>change({...p,environment})}/><WorldSettings value={p.physics} otherLevels={orderedScenes(p).filter(level=>level.id!==(p.sceneId??MAIN_SCENE))} disabled={playing} onChange={physics=>change({...p,physics})}/></div><div hidden={rightTab!=='All'&&rightTab!=='Object'}>{active?<fieldset disabled={playing}><legend>{active.kind}</legend><label>Name<input maxLength={200} value={active.name} onChange={e=>edit({...active,name:e.target.value})}/></label><label>Gameplay role<select disabled={active.kind==='ground'||active.kind==='model'||active.kind==='terrain'} value={active.role??'decoration'} onChange={e=>edit({...active,role:e.target.value as Role})}>{roles.filter(role=>(role!=='dynamic'||active.kind!=='character')&&((role!=='trigger'&&role!=='platform')||active.kind==='box')&&(active.kind!=='mesh'||role==='decoration'||role==='solid')).map(role=><option key={role}>{role}</option>)}</select></label><p className="hint">Player moves. Solid blocks movement; a counter gate opens when its condition is met. Collectibles disappear. Goal wins after all items are collected. Hazards respawn the player; checkpoints set a new respawn location. Dynamic objects fall and can be pushed. Custom solid meshes use a conservative bounding box, not triangle collision. Box trigger zones are invisible during play and emit enter/exit events without blocking movement.</p>{(['position','rotation','scale'] as const).map(key=><fieldset key={key}><legend>{key}</legend>{active[key].map((v,i)=><label key={i}>{['X','Y','Z'][i]}<input type="number" disabled={active.kind==='terrain'&&key==='rotation'} step="0.1" value={v} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&Math.abs(n)<=100000){const vec=[...active[key]] as Entity['position'];vec[i]=n;edit({...active,[key]:vec});}}}/></label>)}</fieldset>)}{active.kind==='character'&&<fieldset><legend>Character Studio · proportions</legend>{(['bodyWidth','headSize','limbLength'] as const).map(key=><label key={key}>{key}<input type="range" min={.6} max={1.4} step={.05} value={active.character?.[key]??1} onChange={e=>edit({...active,character:{bodyWidth:1,headSize:1,limbLength:1,...active.character,[key]:e.target.valueAsNumber}})}/></label>)}</fieldset>}{active.kind==='character'&&<CharacterRigPanel key={'rig:'+active.id} sources={p.entities.filter(e=>e.id!==active.id&&e.kind==='character'&&e.rig?.clip).map(e=>({id:e.id,name:e.name,clip:e.rig!.clip!}))} value={active.rig} onChange={rig=>edit({...active,rig})} decorative={!active.role||active.role==='decoration'} preview={preview} onPreview={setPreview}/>}<label>Color<input disabled={active.kind==='model'} type="color" value={active.color} onChange={e=>edit({...active,color:e.target.value})}/></label>{active.kind==='mesh'&&active.mesh&&<MeshModifierPanel key={'modifiers:'+active.id} mesh={active.mesh} value={active.meshModifiers} sources={p.entities.flatMap(e=>e.id!==active.id&&e.kind==='mesh'&&e.meshModifiers?[{id:e.id,name:e.name,steps:e.meshModifiers.steps}]:[])} onChange={(mesh,meshModifiers)=>{setVertexMode(false);setVertexIndex(0);edit({...active,mesh,meshModifiers});}}/>}{active.kind==='mesh'&&active.mesh&&!active.meshModifiers&&<MeshPanel key={'mesh:'+active.id} mesh={active.mesh} onChange={mesh=>edit({...active,mesh})} onError={setError} selected={vertexIndex} onSelect={setVertexIndex} picking={vertexMode} onPicking={enabled=>{setPreview(null);setVertexMode(enabled);}}/>}{active.kind==='terrain'&&<TerrainPanel key={'terrain:'+active.id} value={active.terrain} sources={p.entities.filter(entity=>entity.kind==='terrain'&&entity.id!==active.id)} onChange={terrain=>edit({...active,terrain})} onBake={sample=>{
  if(p.entities.length>=10000){setError('Scene entity limit reached');return;}
  try{
   const copy={...entity('mesh'),name:active.name.slice(0,sample?178:190)+(sample?' sampled mesh copy':' mesh copy'),mesh:bakeTerrainMesh(active.terrain,{sample}),position:[...active.position] as Entity['position'],scale:[...active.scale] as Entity['scale'],color:active.color};
   change({...p,entities:[...p.entities,copy]});setSelected(copy.id);
  }catch(err){setError(String(err));}
 }}/>}<AnimationPanel key={'animation:'+active.id} entity={active} sources={p.entities} onChange={animation=>edit({...active,animation})} onPose={pose=>edit({...active,...pose})} preview={preview} onPreview={setPreview}/>{(active.role==='hazard'||active.role==='collectible'||active.role==='platform')&&<PatrolPanel key={'patrol:'+active.id} sources={p.entities.filter(e=>e.id!==active.id)} value={active.patrol} position={active.position} onChange={patrol=>edit({...active,patrol})} onSwap={(position,patrol)=>edit({...active,position,patrol})}/>}{active.role==='checkpoint'&&<><button ref={checkpointPlayButton} type="button" disabled={!viewReady||graphicsLost||!p.entities.some(e=>e.role==='player')} onClick={()=>playFromCheckpoint(active)}>Play from this checkpoint</button><p className="hint">Start a fresh local playtest at this checkpoint’s respawn position. Earlier progress is not granted; regular Play and exports are unchanged.</p></>}{active.role==='solid'&&<GatePanel key={'gate:'+active.id} value={active.gate} rules={p.logic?.rules} sources={p.entities.filter(e=>e.id!==active.id&&e.role==='solid'&&e.gate)} onChange={gate=>edit({...active,gate})}/>}{active.role==='dynamic'&&<BodyPanel key={'body:'+active.id} value={active.body} sources={p.entities.filter(e=>e.id!==active.id)} rules={p.logic?.rules} onChange={body=>edit({...active,body})}/>}{active.kind==='mesh'&&<MeshShadingPanel value={active} onChange={shading=>edit({...active,...shading})}/>}{active.kind==='mesh'&&<MeshUvPanel key={'uv:'+active.id} projection={active.uvProjection} value={active.uvTransform} sources={p.entities.filter(entity=>entity.kind==='mesh'&&entity.id!==active.id)} onProjection={uvProjection=>edit({...active,uvProjection})} onChange={uvTransform=>edit({...active,uvTransform})}/>}{active.kind==='mesh'&&<button onClick={()=>{try{const bytes=meshToGlb(active);const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));const a=document.createElement('a');a.href=url;a.download='model.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(String(e));}}}>Export mesh GLB (solid material)</button>}{active.kind!=='character'&&active.kind!=='model'&&<ShaderGraphPanel key={'shader-graph:'+active.id} sources={p.entities.flatMap(e=>e.id!==active.id&&e.shader?[{id:e.id,name:e.name,shader:e.shader}]:[])} value={active.shader} onChange={shader=>edit({...active,shader})}/>}<MaterialLibraryPanel key={'materials:'+active.id} entity={active} presets={p.materialPresets??[]} onApply={edit} onChange={materialPresets=>change({...p,materialPresets})} onError={setError}/><MaterialSettings key={active.id} entity={active} sources={p.entities} onChange={material=>{const now=current.current;const e=now.entities.find(e=>e.id===active.id);if(e&&e===active)change(replaceEntity(now,{...e,material}));else setError('Object changed during material editing. Try again.');}} onError={setError}/><button disabled={p.entities.length>=10000} onClick={()=>{const copy=duplicateEntity(active);change({...p,entities:[...p.entities,copy]});setSelected(copy.id);}}>Duplicate</button><DecorationTransferPanel key={'decoration-copy:'+active.id} project={p} object={active} onChange={change}/><button onClick={removeSelected}>Delete entity</button></fieldset>:<p>Select an object to edit its properties.</p>}</div></aside></section><footer>{saveStatus} {workspaceConflict&&!saveEnabled&&<button disabled={playing||recoveryBusy} onClick={()=>void recoverWorkspace()}>Keep a copy and reopen saved workspace</button>}{!saveEnabled&&<button disabled={recoveryBusy} onClick={()=>{if(recovering.current)return;if(window.confirm('Replace the existing local saved project with this scene? Export a backup first if needed.')){overwriteNext.current=true;setError('');setWorkspaceConflict(false);setRecoveryNote('');setSaveEnabled(true);}}}>Enable autosave</button>}<span aria-live="polite" className="recovery-note">{recoveryNote}</span> · Experimental foundation · Local browser runtime</footer></main>;
}
createRoot(document.getElementById('root')!).render(new URLSearchParams(location.search).has('advanced')?<App/>:<Studio/>);
