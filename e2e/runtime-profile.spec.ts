import {test,expect} from '@playwright/test';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {deviceProfileFixture} from '../src/core/performanceFixtures';
test('profile actual gameplay in desktop and compact software-device configurations',async({page,browserName},testInfo)=>{
 test.setTimeout(120000);
 const fixture=deviceProfileFixture();
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:800});await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Sky Steps',exact:true}).click();
 const authoredBytes=async()=>{
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 const beforeDownload=await authoredBytes();
 const [fixtureDownload]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download device benchmark scene'}).click()]);
 const fixtureBytes=await readFile(await fixtureDownload.path());expect(fixtureDownload.suggestedFilename()).toBe('game-studio-device-fixture.json');expect(JSON.parse(fixtureBytes.toString())).toEqual(fixture);expect(fixture.entities).toHaveLength(126);
 await expect(page.locator('header')).toContainText('Sky Steps');
 expect(await authoredBytes()).toBe(beforeDownload);
 await page.locator('header input[type=file]').setInputFiles({name:'runtime.json',mimeType:'application/json',buffer:fixtureBytes});await expect(page.locator('header')).toContainText('Runtime benchmark');
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 async function measure(expectedScale:number,source:'reference-v1'|'custom'){
  await play.click();await expect(page.locator('.game-hud')).toBeVisible();
  const samples=page.getByTestId('runtime-samples');await expect.poll(async()=>Number(await samples.textContent()),{timeout:45000}).toBeGreaterThanOrEqual(24);
  const number=async(id:string)=>Number(await page.getByTestId(id).textContent());
  const result={samples:await number('runtime-samples'),frameP95Ms:await number('runtime-frame-p95'),simulationP95Ms:await number('runtime-sim-p95'),renderSubmitP95Ms:await number('runtime-render-p95')};
  let workloadSha='';
  {
   const reportButton=page.getByRole('button',{name:'Export device timing report'});
   await expect(reportButton).toBeEnabled();
   const [download]=await Promise.all([page.waitForEvent('download'),reportButton.click()]);
   const path=await download.path();
   const report=JSON.parse(await readFile(path,'utf8'));
   const preflight=spawnSync(process.execPath,['scripts/device-profile-preflight.mjs',expectedScale===1?'desktop':'compact',path],{encoding:'utf8'});
   expect(preflight.status,preflight.stderr).toBe(1);
   expect(JSON.parse(preflight.stdout)).toMatchObject({status:'not-comparable',reasons:[
    ...(source==='custom'?['not-the-pinned-reference-workload']:[]),'under-five-active-minutes'
   ]});
   expect(download.suggestedFilename()).toBe('game-studio-device-profile.json');
   expect(report.version).toBe(2);expect(report.scope).toContain('not attested');expect(report.fiveMinuteWindow).toBe(false);
   expect(report.workload).toMatchObject({source,mode:'solo-playtest',entities:source==='reference-v1'?126:expect.any(Number)});
   workloadSha=report.workload.sha256;expect(workloadSha).toMatch(/^[a-f0-9]{64}$/);
   expect(report.timing.frame.samples).toBeGreaterThanOrEqual(24);
   expect(report.render.width).toBeGreaterThan(0);expect(report.render.scale).toBe(expectedScale);
   expect(report.render.shadows).toBe(false);expect(report.render.shadowSize).toBe(1024);
   if(expectedScale===1&&source==='reference-v1'){
    const exportHandle=await reportButton.elementHandle();
    await page.getByRole('button',{name:'Pause',exact:true}).evaluate((pause,download)=>{
     (pause as HTMLButtonElement).click();download?.click();
    },exportHandle);
    await expect(page.getByText('No active solo timing samples yet. Resume play and try again.',{exact:true})).toBeVisible();
    await expect(reportButton).toBeDisabled({timeout:5000});
    await page.getByRole('button',{name:'Resume',exact:true}).click();
   }
  }
  await stop.click();await expect(samples).toHaveCount(0,{timeout:5000});
  expect(result.frameP95Ms).toBeLessThan(500);expect(result.simulationP95Ms).toBeLessThan(50);expect(result.renderSubmitP95Ms).toBeLessThan(500);
  return {...result,workloadSha};
 }
 const desktop=await measure(1,'reference-v1');
 await page.setViewportSize({width:430,height:800});const graphics=page.getByRole('group',{name:'Graphics and performance'});await graphics.getByRole('slider').fill('.5');await expect(graphics.getByText('Render resolution · 50%')).toBeVisible();
 const compact=await measure(.5,'reference-v1');expect(compact.workloadSha).toBe(desktop.workloadSha);
 await page.setViewportSize({width:1280,height:800});await page.getByRole('button',{name:'Load Sky Steps',exact:true}).click();
 const custom=await measure(1,'custom');expect(custom.workloadSha).not.toBe(desktop.workloadSha);
 const report={browser:browserName,scope:'software-rendered device profiles; not physical-device or GPU timing',entities:fixture.entities.length,desktop,compact,budgets:{frameP95Ms:500,simulationP95Ms:50,renderSubmitP95Ms:500}};
 await testInfo.attach('runtime-profile.json',{body:JSON.stringify(report,null,2),contentType:'application/json'});console.log(JSON.stringify(report));expect(errors).toEqual([]);
});
