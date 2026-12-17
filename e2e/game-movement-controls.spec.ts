import {expect,test,type Locator,type Page} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {defaultPresentation} from '../src/core/presentation';
import {defaults} from '../src/runtime/physicsSettings';
import {treasureTemplate} from '../src/core/templates';

function controlCourse(){
 const project=treasureTemplate();
 project.name='Movement control course';
 const gems=project.entities.filter(entity=>entity.role==='collectible');
 gems[0].position=[1,.6,-6];gems[1].position=[7,.6,-6];
 project.logic={autoWin:true,rules:[{id:'jump-score',event:'jump',minScore:0,action:{kind:'score',amount:10}}]};
 project.presentation={...defaultPresentation,showTimer:true};
 return project;
}

async function playWithButtons(page:Page,hud:Locator){
 const controls=page.getByRole('group',{name:'Game movement controls',exact:true});
 const right=controls.getByRole('button',{name:'Move right',exact:true});
 const jump=controls.getByRole('button',{name:'Jump',exact:true});
 await expect(hud).toContainText('Collectibles 0 / 2');
 await right.focus();
 await page.keyboard.down('Enter');
 await expect(hud).toContainText('Collectibles 1 / 2');
 await expect(right).toHaveAttribute('data-control-active','');
 // Leave the button before releasing Enter. Its hold must end on blur, not on a later key-up.
 await page.keyboard.press('Tab');
 await expect(jump).toBeFocused();
 await expect(right).not.toHaveAttribute('data-control-active');
 await page.keyboard.up('Enter');
 await expect(page.getByRole('timer')).not.toHaveText('Time: 0:00',{timeout:10000});
 await expect(hud).toContainText('Collectibles 1 / 2');
 await page.keyboard.down('Space');
 await expect(hud).toContainText('Score: 10');
 await page.keyboard.up('Space');
 await expect(jump).not.toHaveAttribute('data-control-active');

 await right.focus();
 await page.keyboard.down('Enter');
 await expect(hud).toContainText('Collectibles 2 / 2');
 await page.keyboard.up('Enter');
 await expect(right).not.toHaveAttribute('data-control-active');
}

test('keyboard holds move and jump through the actual editor and downloaded HTML',async({page},testInfo)=>{
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'control-course.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(controlCourse()))});
 await expect(page.locator('header')).toContainText('Movement control course');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await playWithButtons(page,page.getByRole('status'));
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('movement-game.html');
 await copyFile((await (await pending).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await playWithButtons(page,page.locator('#hud'));
});

test('virtual button activation jumps once and keyboard release does not cancel a pointer hold',async({page})=>{
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'control-course.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(controlCourse()))});
 await expect(page.locator('header')).toContainText('Movement control course');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const controls=page.getByRole('group',{name:'Game movement controls',exact:true});
 const jump=controls.getByRole('button',{name:'Jump',exact:true});
 const right=controls.getByRole('button',{name:'Move right',exact:true});
 const hud=page.getByRole('status');
 await expect(hud).toContainText('Score: 0');
 await expect(page.getByRole('timer')).not.toHaveText('Time: 0:00',{timeout:10000});
 // Direct DOM activation, without mouse or keyboard events, checks the same click channel used by AT.
 await jump.evaluate((button:HTMLButtonElement)=>button.click());
 await expect(hud).toContainText('Score: 10');
 await expect(jump).not.toHaveAttribute('data-control-active');

 await right.focus();
 const bounds=await right.boundingBox();expect(bounds).not.toBeNull();
 await page.mouse.move(bounds!.x+bounds!.width/2,bounds!.y+bounds!.height/2);
 await page.mouse.down();
 await page.keyboard.down('Enter');
 await page.keyboard.up('Enter');
 await expect(right).toHaveAttribute('data-control-active','');
 await expect(hud).toContainText('Collectibles 1 / 2');
 await page.mouse.up();
 await expect(right).not.toHaveAttribute('data-control-active');
 await expect(hud).toContainText('Score: 10');
});

type FrameControl=Window&{holdSimulationFrame?:boolean};

async function allowFrameHold(page:Page){
 await page.addInitScript(()=>{
  const state=window as FrameControl;
  const nextFrame=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>nextFrame(function settle(now){if(state.holdSimulationFrame)nextFrame(settle);else callback(now);});
 });
}
async function seconds(timer:Locator){
 const [,minutes,seconds]=(await timer.textContent())?.match(/Time: (\d+):(\d\d)/)??[];
 return Number(minutes)*60+Number(seconds);
}
async function waitForSeconds(timer:Locator,min:number){
 await expect.poll(()=>seconds(timer),{timeout:12000}).toBeGreaterThanOrEqual(min);
}
async function queueWhileFrameIsDelayed(page:Page,timer:Locator,count=1){
 const jump=page.getByRole('button',{name:'Jump',exact:true});
 await jump.evaluate((button:HTMLButtonElement,count)=>{
  (window as FrameControl).holdSimulationFrame=true;
  for(let i=0;i<count;i++)button.click();
 },count);
 const before=await seconds(timer);
 // Keep gameplay frames suspended past the old 160 ms input timeout while ordinary
 // browser timers run. This is an intentional delay in the regression, not a readiness wait.
 await page.evaluate(()=>new Promise<void>(resolve=>setTimeout(resolve,250)));
 expect(await seconds(timer)).toBe(before);
 return before;
}
async function resumeFrames(page:Page){
 await page.evaluate(()=>{(window as FrameControl).holdSimulationFrame=false;});
}

test('delayed virtual Jump reaches the next editor simulation step once and clears on window blur',async({page})=>{
 await allowFrameHold(page);
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'control-course.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(controlCourse()))});
 await expect(page.locator('header')).toContainText('Movement control course');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const timer=page.getByRole('timer'),hud=page.getByRole('status');
 await waitForSeconds(timer,1);
 const before=await queueWhileFrameIsDelayed(page,timer,3);
 await resumeFrames(page);
 await expect(hud).toContainText('Score: 10');
 await waitForSeconds(timer,before+2);
 await expect(hud).toContainText('Score: 10');

 const beforeCancel=await queueWhileFrameIsDelayed(page,timer);
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await resumeFrames(page);
 await waitForSeconds(timer,beforeCancel+1);
 await expect(hud).toContainText('Score: 10');
});

test('downloaded offline player accepts a delayed virtual Jump and cancels it on restart',async({page},testInfo)=>{
 await allowFrameHold(page);
 await page.goto('/?advanced');
 const project=controlCourse();
 // A stale action at restart would buffer until the fresh player is grounded.
 project.physics={...defaults,...project.physics,jumpBuffer:.3};
 await page.locator('header input[type=file]').setInputFiles({name:'control-course.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('header')).toContainText('Movement control course');
 const downloading=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('virtual-jump.html');
 await copyFile((await (await downloading).path())!,path);
 await page.context().setOffline(true);
 await page.goto(pathToFileURL(path).href);
 const timer=page.getByRole('timer'),hud=page.locator('#hud');
 await waitForSeconds(timer,1);
 await queueWhileFrameIsDelayed(page,timer);
 await resumeFrames(page);
 await expect(hud).toContainText('Score: 10');
 await waitForSeconds(timer,3);

 await queueWhileFrameIsDelayed(page,timer);
 // Playwright pointer clicks wait for animation frames; invoke this native button while held.
 await page.getByRole('button',{name:'Restart',exact:true}).evaluate((button:HTMLButtonElement)=>button.click());
 expect(await seconds(timer)).toBe(0);
 await resumeFrames(page);
 await waitForSeconds(timer,1);
 await expect(hud).toContainText('Score: 0');

 await queueWhileFrameIsDelayed(page,timer);
 await resumeFrames(page);
 await expect(hud).toContainText('Score: 10');
});

test('author a walking-only level without jump actions, retaining movement and restoring Jump in a later level',async({page},testInfo)=>{
 const project=controlCourse();
 project.logic!.autoWin=false;
 project.logic!.rules.push({id:'win-stage',event:'collect',minScore:0,action:{kind:'win'}});
 project.physics={...defaults,coyoteTime:.2,jumpBuffer:.2};
 project.sceneId='walking';project.sceneName='Walking stage';project.sceneOrder=['walking','jumping'];
 project.levels=[{id:'jumping',name:'Jumping stage',entities:controlCourse().entities,logic:controlCourse().logic}];
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'walking.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const speed=page.getByRole('spinbutton',{name:'Jump speed',exact:true});
 await expect(speed).toHaveValue('7');await speed.fill('0');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(speed).toHaveValue('7');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(speed).toHaveValue('0');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(speed).toHaveValue('0');
 async function checkWalking(hud:Locator){
  await expect(hud).toContainText('Collectibles 0 / 2');
  await expect(page.getByRole('button',{name:'Jump',exact:true})).toHaveCount(0);
  await page.locator('canvas').focus();
  await page.keyboard.down('Space');
  await page.keyboard.down('ArrowRight');
  try{await expect(hud).toContainText('Level complete!');await expect(hud).toContainText('Score: 0');}
  finally{await page.keyboard.up('ArrowRight');await page.keyboard.up('Space');}
 }
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await checkWalking(page.locator('.game-hud'));
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('walking-campaign.html');await copyFile((await (await pending).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#jump-hint')).toBeHidden();
 await checkWalking(page.locator('#hud'));
 await page.getByRole('button',{name:'Next level',exact:true}).click();
 await expect(page.locator('#hud')).toContainText('Jumping stage');
 await expect(page.locator('#jump-hint')).toBeVisible();
 await expect(page.getByRole('button',{name:'Jump',exact:true})).toBeVisible();
 await expect(page.getByRole('timer')).not.toHaveText('Time: 0:00',{timeout:10000});
 await page.locator('canvas').focus();await page.keyboard.down('Space');
 try{await expect(page.locator('#hud')).toContainText('Score: 10');}
 finally{await page.keyboard.up('Space');}
});
