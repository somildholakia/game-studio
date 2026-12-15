import {hudFontSize,hudBackdrop} from './presentation';
import {describe,it,expect} from 'vitest';import {defaultPresentation,readPresentation,hudLines,timerText} from './presentation';
describe('game presentation',()=>{it('validates settings and respects visibility options',()=>{expect(readPresentation(undefined)).toEqual(defaultPresentation);expect(()=>readPresentation({...defaultPresentation,distance:100})).toThrow();const s={won:false,collected:1,total:2,score:10,message:'Hello'};expect(hudLines({...defaultPresentation,hudTitle:'Test',showScore:false,showMessages:false},s)).toEqual(['Test','Collectibles 1 / 2']);expect(hudLines({...defaultPresentation,showCollectibles:false},{...s,won:true})).toContain('Level complete!');});});

it('formats a simulated timer and validates the optional persisted setting',()=>{
 expect(timerText()).toBe('Time: 0:00');expect(timerText(65.9)).toBe('Time: 1:05');expect(timerText(-4)).toBe('Time: 0:00');
 expect(readPresentation({...defaultPresentation,showTimer:true}).showTimer).toBe(true);
 expect(()=>readPresentation({...defaultPresentation,showTimer:'yes'})).toThrow();
});

it('shows loss and limited lives regardless of optional score display',()=>{
 const s={won:false,lost:true,livesRemaining:0,collected:1,total:2,score:10,message:''};
 expect(hudLines({...defaultPresentation,showScore:false},s)).toEqual(['Game over!','Lives: 0']);
});

it('picks a black or white solid backdrop with at least 4.5:1 contrast',()=>{
 expect(hudBackdrop(defaultPresentation)).toBeUndefined();
 const ratio=(a:number,b:number)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 const linear=(x:number)=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
 for(const rgb of Array.from({length:256},(_,i)=>[i,i,i]).concat([[0,255,0],[0,0,255],[255,0,0],[30,100,220],[170,30,140]])){
  const hudColor='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  const backdrop=hudBackdrop({...defaultPresentation,hudColor,contrastBackdrop:true});
  const luminance=rgb.map(x=>linear(x/255)).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  expect(ratio(luminance,backdrop==='#000000'?0:1)).toBeGreaterThanOrEqual(4.5);
 }
 expect(readPresentation({...defaultPresentation,contrastBackdrop:true}).contrastBackdrop).toBe(true);
 expect(readPresentation({...defaultPresentation,contrastBackdrop:false})).toEqual(defaultPresentation);
 expect(()=>readPresentation({...defaultPresentation,contrastBackdrop:'true'})).toThrow('Invalid game presentation');
});

it('allows two accessible HUD size overrides while preserving the original default',()=>{
 expect(hudFontSize(readPresentation(undefined))).toBeUndefined();
 expect(hudFontSize(readPresentation({...defaultPresentation,hudSize:'large'}))).toBe('1.25rem');
 expect(hudFontSize(readPresentation({...defaultPresentation,hudSize:'extra-large'}))).toBe('1.5rem');
 for(const hudSize of ['standard','huge',12,null]){
  expect(()=>readPresentation({...defaultPresentation,hudSize})).toThrow('Invalid game presentation');
 }
});

it('round-trips side-on gameplay cameras without changing classic defaults',()=>{
 expect(readPresentation({...defaultPresentation,camera:'side'}).camera).toBe('side');
 expect(readPresentation({...defaultPresentation,camera:'side-x'}).camera).toBe('side-x');
 expect(readPresentation(undefined).camera).toBe('follow');
 expect(readPresentation({...defaultPresentation,camera:'overhead'}).camera).toBe('overhead');
 expect(()=>readPresentation({...defaultPresentation,camera:'free'})).toThrow('Invalid game presentation');
});

it('retains the optional top-right HUD position without changing legacy project settings',()=>{
 expect(readPresentation(defaultPresentation)).not.toHaveProperty('hudPosition');
 expect(readPresentation({...defaultPresentation,hudPosition:'top-right'}).hudPosition).toBe('top-right');
 for(const hudPosition of ['top-left','bottom-right',null,123]){
  expect(()=>readPresentation({...defaultPresentation,hudPosition})).toThrow('Invalid game presentation');
 }
});

it('hides only the authored lives counter without suppressing the game-over message',()=>{
 const status={won:false,lost:true,livesRemaining:0,collected:1,total:2,score:1,message:'Try again'};
 expect(hudLines(defaultPresentation,status)).toContain('Lives: 0');
 const hidden=readPresentation({...defaultPresentation,showLives:false});
 expect(hidden.showLives).toBe(false);
 expect(hudLines(hidden,status)).toEqual(['Game over!','Score: 1','Try again']);
 expect(readPresentation({...defaultPresentation,showLives:true})).toEqual(defaultPresentation);
 expect(()=>readPresentation({...defaultPresentation,showLives:'no'})).toThrow('Invalid game presentation');
});
