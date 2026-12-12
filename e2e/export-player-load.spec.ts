import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

test('cold editor plays without fetching the export player and a failed export can be retried',async({page},info)=>{
 const playerAsset=/\/assets\/player-source-[^/?]+\.txt(?:\?|$)/;
 let requests=0,release:()=>void=()=>{};
 const wait=new Promise<void>(done=>{release=done;});
 await page.route(playerAsset,async route=>{
  if(++requests===1){await wait;await route.fulfill({status:503,body:'Temporarily unavailable'});}
  else await route.continue();
 });
 const exportGame=page.getByRole('button',{name:'Export playable HTML',exact:true});
 try{
  await page.goto('/');
  await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
  await page.getByRole('button',{name:'▶ Play',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Collectibles 0 / 2');
  await page.getByRole('button',{name:'■ Stop',exact:true}).click();
  expect(requests).toBe(0);

  await exportGame.focus();await page.keyboard.press('Enter');
  const busy=page.getByRole('button',{name:'Preparing playable HTML…',exact:true});
  await expect(busy).toBeDisabled();await expect(busy).toBeFocused();
  await expect(page.locator('header').getByText('Preparing the playable HTML download.',{exact:true})).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(()=>requests).toBe(1);
  const backup=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).focus();
  await page.keyboard.press('Enter');
  expect((await backup).suggestedFilename()).toBe('world.game-studio.json');
  await expect(page.getByRole('button',{name:'Export project',exact:true})).toBeFocused();
 }finally{release();}

 await expect(page.locator('header').getByRole('alert')).toContainText('Check your connection and try exporting again.');
 await expect(page.getByRole('button',{name:'Export project',exact:true})).toBeFocused();
 await expect(exportGame).toBeEnabled();
 const retry=page.waitForEvent('download');
 await exportGame.focus();await page.keyboard.press('Enter');
 const download=await retry;
 await expect(exportGame).toBeFocused();
 await expect(page.locator('header').getByText('Playable HTML download started.',{exact:true})).toBeVisible();
 expect(download.suggestedFilename()).toBe('game-studio-game.html');
 const path=info.outputPath('verified-offline-game.html');
 await copyFile((await download.path())!,path);
 await expect(page.locator('header').getByRole('alert')).toHaveCount(0);
 expect(requests).toBe(2);
 const html=await readFile(path,'utf8');
 const embedded=html.match(/<script src="data:text\/javascript;base64,([^"]+)"><\/script>/);
 expect(embedded).not.toBeNull();
 expect(Buffer.compare(Buffer.from(embedded![1],'base64'),await readFile('src/generated/player-source.txt'))).toBe(0);

 const hosted=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export hosted website ZIP',exact:true}).click();
 expect((await hosted).suggestedFilename()).toBe('game-studio-hosted.zip');
 expect(requests).toBe(2);

 let outbound=0;
 await page.route(/^https?:\/\//,async route=>{outbound++;await route.abort();});
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2',{timeout:25000});
 await expect(page.locator('#game')).toBeFocused();
 expect(outbound).toBe(0);
});
