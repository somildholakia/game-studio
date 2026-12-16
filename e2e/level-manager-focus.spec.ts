import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('keyboard level selection retains a clear destination and a useful next Tab stop',async({page})=>{
 const main=treasureTemplate();
 const fixture:Project={...main,name:'Keyboard campaign',sceneId:'yard',sceneName:'Yard',
  levels:[{id:'tower',name:'Tower',entities:main.entities},{id:'cellar',name:'Cellar',entities:main.entities.filter(entity=>entity.role!=='player')}],
  sceneOrder:['yard','tower','cellar']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'keyboard-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 const edit=manager.getByRole('button',{name:'Edit level 2',exact:true});
 await edit.focus();
 await page.keyboard.press('Enter');
 await expect(edit).toBeDisabled();
 const tower=manager.getByRole('heading',{name:'2. Tower (editing)',exact:true});
 await expect(tower).toBeFocused();
 await expect(tower).toHaveAttribute('tabindex','-1');
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Move level 2 up',exact:true})).toBeFocused();

 await manager.getByRole('button',{name:'Check campaign readiness',exact:true}).click();
 const readiness=manager.getByRole('region',{name:'Campaign readiness',exact:true});
 await expect(readiness.getByText('Add a player to Cellar',{exact:true})).toBeVisible();
 const resolve=readiness.getByRole('button',{name:'Edit level 3 to resolve campaign checks',exact:true});
 await resolve.focus();
 await page.keyboard.press('Space');
 const cellar=manager.getByRole('heading',{name:'3. Cellar (editing)',exact:true});
 await expect(cellar).toBeFocused();
 await expect(resolve).toHaveCount(0);
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Move level 3 up',exact:true})).toBeFocused();

 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(cellar).toBeVisible();
 await expect(cellar).not.toBeFocused();
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await downloaded).path())!,'utf8'));
 expect(saved.sceneId).toBe('cellar');
 expect(saved.sceneOrder).toEqual(['yard','tower','cellar']);
 const byId=new Map(saved.levels?.map(level=>[level.id,level.entities.map(entity=>entity.id)]));
 expect(byId.get('yard')).toEqual(main.entities.map(entity=>entity.id));
 expect(byId.get('tower')).toEqual(main.entities.map(entity=>entity.id));
 expect(saved.entities.map(entity=>entity.id)).toEqual(fixture.levels?.[1].entities.map(entity=>entity.id));
});

test('adding or renaming a level by keyboard leads back to the affected row',async({page})=>{
 const fixture:Project={...treasureTemplate(),name:'Level name keyboard campaign',sceneId:'yard',sceneName:'Yard'};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'level-name-keyboard.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 await expect(manager.getByRole('heading',{name:'1. Yard (editing)',exact:true})).toBeVisible();
 const field=manager.getByRole('textbox',{name:'Level name',exact:true});
 const add=manager.getByRole('button',{name:'Add level',exact:true});
 const rename=manager.getByRole('button',{name:'Rename current level',exact:true});
 await field.fill('Workshop');
 await page.keyboard.press('Tab');
 await expect(add).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(add).toBeDisabled();
 await expect(field).toHaveValue('');
 await expect(manager.getByRole('heading',{name:'2. Workshop (editing)',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Move level 2 up',exact:true})).toBeFocused();

 for(let index=0;index<2;index++){
  await field.fill('Studio');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(rename).toBeFocused();
  await page.keyboard.press('Space');
  await expect(rename).toBeDisabled();
  await expect(field).toHaveValue('');
  await expect(manager.getByRole('heading',{name:'2. Studio (editing)',exact:true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(manager.getByRole('button',{name:'Move level 2 up',exact:true})).toBeFocused();
 }
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 const restored=manager.getByRole('heading',{name:'2. Studio (editing)',exact:true});
 await expect(restored).toBeVisible();
 await expect(restored).not.toBeFocused();
 await expect(manager.getByRole('heading',{name:'1. Yard',exact:true})).toBeVisible();
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await downloaded).path())!,'utf8'));
 expect(saved.sceneName).toBe('Studio');
 expect(saved.sceneOrder).toEqual(['yard',saved.sceneId]);
 expect(saved.levels?.find(level=>level.id==='yard')?.entities.map(entity=>entity.id)).toEqual(fixture.entities.map(entity=>entity.id));
});

test('keyboard level deletion keeps focus on the surviving active level and cancellation keeps its button',async({page})=>{
 const base=treasureTemplate();
 const fixture:Project={...base,name:'Level deletion keyboard campaign',sceneId:'yard',sceneName:'Yard',
  levels:[{id:'tower',name:'Tower',entities:base.entities},{id:'cellar',name:'Cellar',entities:base.entities}],
  sceneOrder:['yard','tower','cellar']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'level-deletion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 const yard=manager.getByRole('heading',{name:'1. Yard (editing)',exact:true});
 const tower=manager.getByRole('heading',{name:'2. Tower',exact:true});
 const removeTower=manager.getByRole('button',{name:'Delete level 2',exact:true});
 await expect(tower).toBeVisible();
 await removeTower.focus();
 page.once('dialog',async dialog=>{expect(dialog.message()).toContain('Delete level Tower?');await dialog.dismiss();});
 await page.keyboard.press('Enter');
 await expect(removeTower).toBeFocused();
 await expect(tower).toBeVisible();

 page.once('dialog',async dialog=>{expect(dialog.message()).toContain('Delete level Tower?');await dialog.accept();});
 await page.keyboard.press('Space');
 await expect(tower).toHaveCount(0);
 await expect(yard).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Move level 1 down',exact:true})).toBeFocused();

 const removeYard=manager.getByRole('button',{name:'Delete level 1',exact:true});
 await removeYard.focus();
 page.once('dialog',async dialog=>{expect(dialog.message()).toContain('Delete level Yard?');await dialog.accept();});
 await page.keyboard.press('Enter');
 const single=manager.getByRole('heading',{name:'1. Cellar (editing)',exact:true});
 await expect(single).toBeFocused();
 await expect(removeYard).toBeDisabled();
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Duplicate level 1',exact:true})).toBeFocused();

 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(yard).toBeVisible();
 await expect(yard).not.toBeFocused();
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(single).toBeVisible();
 await expect(single).not.toBeFocused();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(single).toBeVisible();
 await expect(single).not.toBeFocused();
 const downloading=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await downloading).path())!,'utf8'));
 expect(saved.sceneId).toBe('cellar');
 expect(saved.sceneOrder).toEqual(['cellar']);
 expect(saved.levels).toEqual([]);
 expect(saved.entities.map(entity=>entity.id)).toEqual(base.entities.map(entity=>entity.id));
});
