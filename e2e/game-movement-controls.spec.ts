import {expect,test,type Locator,type Page} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {defaultPresentation} from '../src/core/presentation';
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
 await page.goto('/');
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
 await page.goto('/');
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
