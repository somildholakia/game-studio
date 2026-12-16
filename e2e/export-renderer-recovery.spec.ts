import {test,expect,type Page,type TestInfo} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

async function exportTreasure(page:Page,info:TestInfo){
 await page.goto('/?advanced');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('treasure.html');await copyFile((await (await pending).path())!,path);
 return pathToFileURL(path).href;
}
async function blockStartup(page:Page,mode:'transient'|'manual'){
 await page.addInitScript(mode=>{
  const original=HTMLCanvasElement.prototype.getContext;const canvases=new Set<HTMLCanvasElement>();
  HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
   if(this.id==='game'&&/webgl/i.test(kind)){
    canvases.add(this);document.documentElement.dataset.allocations=String(canvases.size);
    const attrs=args[0] as WebGLContextAttributes|undefined;
    if(mode==='manual'&&document.documentElement.dataset.release){
     document.documentElement.dataset.firstManualMode??=String(attrs?.antialias)+':'+(attrs?.powerPreference??'default');
    }
    if(mode==='manual'?!document.documentElement.dataset.release:canvases.size<=3||attrs?.antialias!==false||attrs.powerPreference!=='low-power')return null;
   }
   return Reflect.apply(original,this,[kind,...args]);
  } as typeof original;
 },mode);
}
test('a downloaded game recovers transient context pressure and starts the real campaign',async({page},info)=>{
 const url=await exportTreasure(page,info);await blockStartup(page,'transient');await page.goto(url);
 await expect(page.locator('#hud')).toContainText('Collectibles',{timeout:25000});
 await expect(page.locator('#game')).toBeFocused();await expect(page.getByRole('button',{name:'Pause'})).toBeEnabled();
 await expect(page.locator('html')).toHaveAttribute('data-allocations',/^[45]$/);
});
test('a downloaded game stops after sustained failure; a keyboard retry starts the same game without navigation',async({page},info)=>{
 const url=await exportTreasure(page,info);await blockStartup(page,'manual');await page.goto(url);
 const retry=page.getByRole('button',{name:'Retry graphics'});
 await expect(retry).toBeVisible({timeout:25000});await expect(page.locator('#hud')).toContainText('Graphics could not start');
 await expect(page.locator('#pause')).toBeDisabled();await expect(page.locator('html')).toHaveAttribute('data-allocations','5');
 await page.evaluate(()=>{document.documentElement.dataset.release='yes';document.documentElement.dataset.samePage='yes';});
 await retry.focus();await page.keyboard.press('Enter');
 await expect(page.locator('#hud')).toContainText('Collectibles',{timeout:15000});
 await expect(retry).toBeHidden();await expect(page.locator('html')).toHaveAttribute('data-first-manual-mode','false:low-power');
 await expect(page.locator('html')).toHaveAttribute('data-allocations','6');await expect(page.locator('#game')).toBeFocused();await expect(page.locator('html')).toHaveAttribute('data-same-page','yes');
});
test('leaving an exported game cancels a pending renderer retry',async({page},info)=>{
 const url=await exportTreasure(page,info);await blockStartup(page,'manual');await page.clock.install();await page.goto(url);
 await expect(page.locator('#hud')).toContainText('Starting game graphics again');
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));
 const attempts=await page.locator('html').getAttribute('data-allocations');
 await page.clock.fastForward(12000);
 await expect(page.locator('html')).toHaveAttribute('data-allocations',attempts!);
 await expect(page.getByRole('button',{name:'Retry graphics'})).toBeHidden();await expect(page.locator('#pause')).toBeDisabled();
});
