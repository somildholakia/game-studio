import {test,expect} from '@playwright/test';
test('retry renderer startup on a fresh canvas after temporary context allocation failure',async({page})=>{
 await page.addInitScript(()=>{
 const original=HTMLCanvasElement.prototype.getContext;let blocked:HTMLCanvasElement|null=null;
 HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
  if(/webgl/i.test(kind)&&this.getAttribute('aria-label')==='3D game viewport'){if(!blocked)blocked=this;if(this===blocked){document.documentElement.dataset.blockedRenderer='yes';return null;}document.documentElement.dataset.retriedRenderer='yes';}
  return Reflect.apply(original,this,[kind,...args]);
 } as typeof original;
 });
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-blocked-renderer','yes');await expect(page.locator('html')).toHaveAttribute('data-retried-renderer','yes',{timeout:20000});
 await expect(page.getByRole('button',{name:'▶ Play',exact:true})).toBeEnabled({timeout:20000});
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 2');await expect(page.locator('canvas')).toBeFocused();
});

// Request contexts through the real editor and keep every assertion on the public UI.
test('uses a lower-allocation viewport after repeated startup failures and plays the edited scene',async({page})=>{
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  const seen=new Set<HTMLCanvasElement>();
  HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
   if(/webgl/i.test(kind)&&this.getAttribute('aria-label')==='3D game viewport'){
    seen.add(this);
    const options=args[0] as WebGLContextAttributes|undefined;
    if(seen.size===1)document.documentElement.dataset.initialViewportPower=options?.powerPreference??'not-set';
    if(seen.size<=3||options?.antialias!==false||options.powerPreference!=='low-power')return null;
    document.documentElement.dataset.reducedViewport='yes';
   }
   return Reflect.apply(original,this,[kind,...args]);
  } as typeof original;
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-initial-viewport-power','high-performance');
 await expect(page.locator('html')).toHaveAttribute('data-reduced-viewport','yes',{timeout:20000});
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 2');
 await expect(page.locator('canvas')).toBeFocused();
});

test('permanent allocation failure stops automatic retries; manual recovery keeps authored work',async({page})=>{
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
   if(/webgl/i.test(kind)&&this.getAttribute('aria-label')==='3D game viewport'&&!document.documentElement.dataset.permitRenderer)return null;
   return Reflect.apply(original,this,[kind,...args]);
  } as typeof original;
 });
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const retry=page.getByRole('button',{name:'Retry renderer'});
 await expect(retry).toBeVisible({timeout:25000});
 await expect(page.getByRole('button',{name:'▶ Play',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Export playable HTML'})).toBeEnabled();
 await retry.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('article',{name:'Game viewport',exact:true})).toBeFocused();
 await expect(retry).toBeVisible({timeout:25000});
 await expect(retry).toBeFocused();
 await page.evaluate(()=>{document.documentElement.dataset.permitRenderer='yes';});
 await page.keyboard.press('Enter');
 const play=page.getByRole('button',{name:'▶ Play',exact:true});
 await expect(play).toBeEnabled({timeout:20000});
 await expect(play).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 2');
});
