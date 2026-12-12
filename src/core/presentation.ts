export const cameraModes=['follow','overhead','side','side-x'] as const;
export type CameraMode=typeof cameraModes[number];
export type Presentation={camera:CameraMode;distance:number;hudTitle:string;hudColor:string;showScore:boolean;showCollectibles:boolean;showMessages:boolean;showCounters?:boolean;showTimer?:boolean;showLives?:boolean;contrastBackdrop?:boolean;hudPosition?:'top-right';hudSize?:'large'|'extra-large'};
export const defaultPresentation:Presentation={camera:'follow',distance:12,hudTitle:'',hudColor:'#e6eaf2',showScore:true,showCollectibles:true,showMessages:true,showCounters:false,showTimer:false};
export function readPresentation(raw:unknown):Presentation{
 if(raw===undefined)return {...defaultPresentation};
 const p=raw as Presentation;
 if(!p||!cameraModes.includes(p.camera)||typeof p.distance!=='number'||!Number.isFinite(p.distance)||p.distance<4||p.distance>40||typeof p.hudTitle!=='string'||p.hudTitle.length>100||typeof p.hudColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.hudColor)||typeof p.showScore!=='boolean'||typeof p.showCollectibles!=='boolean'||typeof p.showMessages!=='boolean'||(p.showCounters!==undefined&&typeof p.showCounters!=='boolean')||(p.showTimer!==undefined&&typeof p.showTimer!=='boolean')||(p.showLives!==undefined&&typeof p.showLives!=='boolean')||(p.contrastBackdrop!==undefined&&typeof p.contrastBackdrop!=='boolean')||(p.hudPosition!==undefined&&p.hudPosition!=='top-right')||(p.hudSize!==undefined&&p.hudSize!=='large'&&p.hudSize!=='extra-large'))throw Error('Invalid game presentation');
 return {camera:p.camera,distance:p.distance,hudTitle:p.hudTitle,hudColor:p.hudColor,showScore:p.showScore,showCollectibles:p.showCollectibles,showMessages:p.showMessages,...(p.showCounters!==undefined?{showCounters:p.showCounters}:{}),...(p.showTimer!==undefined?{showTimer:p.showTimer}:{}),...(p.showLives===false?{showLives:false}:{}),...(p.contrastBackdrop?{contrastBackdrop:true}:{}),...(p.hudSize?{hudSize:p.hudSize}:{}),...(p.hudPosition?{hudPosition:p.hudPosition}:{})};
}
/** Choose whichever solid backdrop gives higher contrast for a validated sRGB HUD color. */
export function hudBackdrop(p:Presentation):string|undefined{
 if(!p.contrastBackdrop)return undefined;
 const [r,g,b]=[1,3,5].map(i=>parseInt(p.hudColor.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 const luminance=.2126*r+.7152*g+.0722*b;
 return (luminance+.05)/.05>=1.05/(luminance+.05)?'#000000':'#ffffff';
}
/** Relative units respect the viewer's browser font settings. */
export function hudFontSize(p:Presentation):string|undefined{
 return p.hudSize==='extra-large'?'1.5rem':p.hudSize==='large'?'1.25rem':undefined;
}
export type HudState={won:boolean;lost?:boolean;livesRemaining?:number;collected:number;total:number;score:number;message:string;counters?:Record<string,number>};
export function hudLines(settings:Presentation,state:HudState):string[]{
 return [settings.hudTitle,state.lost?'Game over!':state.won?'Level complete!':settings.showCollectibles?'Collectibles '+state.collected+' / '+state.total:'',settings.showScore?'Score: '+state.score:'',settings.showLives!==false&&state.livesRemaining!==undefined?'Lives: '+state.livesRemaining:'',settings.showMessages?state.message:'',...(settings.showCounters?Object.entries(state.counters??{}).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+': '+v):[])].filter(Boolean);
}

/** Whole simulated seconds, deliberately independent of wall clock. */
export function timerText(seconds:number=0):string{
 const total=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0;
 return 'Time: '+Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
}
