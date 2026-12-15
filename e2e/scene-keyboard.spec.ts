import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {deviceProfileFixture} from '../src/core/performanceFixtures';

test('scene objects have one Tab stop and filtered selection works with the keyboard',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const workspace=page.getByRole('complementary',{name:'Workspace'});
 const search=workspace.getByRole('searchbox',{name:'Find scene objects'});
 const tools=workspace.getByRole('toolbar',{name:'Scene objects'});
 const first=tools.getByRole('button',{name:'Arena',exact:true});
 const player=tools.getByRole('button',{name:'Player player',exact:true});
 const last=tools.getByRole('button',{name:'Back barrier solid',exact:true});
 await expect(tools.locator('button[tabindex="0"]')).toHaveCount(1);

 await search.focus();await page.keyboard.press('Tab');await expect(first).toBeFocused();
 await page.keyboard.press('End');await expect(last).toBeFocused();await expect(last).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Home');await expect(first).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(player).toBeFocused();await expect(player).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Enter');await expect(player).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Escape');await expect(search).toBeFocused();

 await search.fill('Gem');await expect(workspace.getByText('2 objects',{exact:true})).toBeVisible();
 await expect(tools.getByRole('button')).toHaveCount(2);
 const gemA=tools.getByRole('button',{name:'Gem A collectible',exact:true}),gemB=tools.getByRole('button',{name:'Gem B collectible',exact:true});
 await page.keyboard.press('Tab');await expect(gemA).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(gemB).toBeFocused();
 await page.keyboard.press('Space');await expect(gemB).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Tab');await expect(gemB).not.toBeFocused();await expect(gemA).not.toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(gemB).toBeFocused();
 await page.keyboard.press('Escape');await expect(search).toBeFocused();
 const role=workspace.getByLabel('Filter scene objects by role');
 const reset=workspace.getByRole('button',{name:'Clear scene search and role filter',exact:true});
 await role.selectOption('solid');await search.fill('Gem');
 await expect(workspace.getByText('No matching objects.')).toBeVisible();await expect(tools).toHaveCount(0);await expect(search).toBeFocused();
 await page.keyboard.press('Tab');await expect(reset).toBeFocused();
 await page.keyboard.press('Enter');await expect(search).toBeFocused();
 await expect(search).toHaveValue('');await expect(role).toHaveValue('all');await expect(reset).toHaveCount(0);
 await expect(gemB).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Tab');await expect(gemB).toBeFocused();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.locator('header')).toContainText('Untitled world');
});

test('the 126-object benchmark stays a single keyboard stop',async({page})=>{
 const fixture=deviceProfileFixture();
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'benchmark.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const tools=page.getByRole('toolbar',{name:'Scene objects'});
 const rows=tools.getByRole('button');
 await expect(rows).toHaveCount(126);await expect(tools.locator('button[tabindex="0"]')).toHaveCount(1);
 await page.getByRole('searchbox',{name:'Find scene objects'}).focus();await page.keyboard.press('Tab');await expect(rows.first()).toBeFocused();
 await page.keyboard.press('End');await expect(rows.last()).toBeFocused();
 await page.keyboard.press('Enter');await expect(rows.last()).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('ArrowUp');await expect(rows.nth(124)).toBeFocused();
 await expect(rows.last()).toHaveAttribute('aria-pressed','true');
 await expect(tools.locator('button[tabindex="0"]')).toHaveCount(1);
});

test('large scene rows stay bounded without losing keyboard focus, search or selection',async({page})=>{
 test.setTimeout(90000);
 const fixture={version:1,name:'Large authoring scene',entities:Array.from({length:402},(_,i)=>({
  id:'object-'+(i+1),name:'Marker '+String(i+1).padStart(3,'0'),kind:'box',role:'decoration',
  position:[(i%23-11)*1.5,1,Math.floor(i/23)*1.5],rotation:[0,0,0],scale:[.3,.3,.3],color:'#7799bb',
 }))};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'large-scene.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText('Large authoring scene');
 const workspace=page.getByRole('complementary',{name:'Workspace'}),search=workspace.getByRole('searchbox',{name:'Find scene objects'});
 const list=workspace.getByRole('toolbar',{name:'Scene objects'}),rows=list.getByRole('button');
 const pages=workspace.getByRole('group',{name:'Scene object pages'});
 const next=pages.getByRole('button',{name:'Next object page',exact:true}),previous=pages.getByRole('button',{name:'Previous object page',exact:true});
 const marker=(i:number)=>list.getByRole('button',{name:'Marker '+String(i).padStart(3,'0'),exact:true});
 await expect(rows).toHaveCount(128);
 await expect(workspace.getByText('402 objects · Showing 1–128',{exact:true})).toBeVisible();
 await expect(previous).toBeDisabled();
 await expect(marker(402)).toHaveCount(0);
 await search.focus();await page.keyboard.press('ArrowDown');await expect(marker(1)).toBeFocused();
 await page.keyboard.press('PageDown');await expect(marker(129)).toBeFocused();
 await page.keyboard.press('ArrowUp');await expect(marker(128)).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(marker(129)).toBeFocused();
 await expect(marker(129)).toHaveAttribute('aria-pressed','false');
 // The pointer pager uses the page currently displayed after keyboard navigation.
 await next.click();await expect(marker(257)).toBeVisible();
 await expect(workspace.getByText('402 objects · Showing 257–384',{exact:true})).toBeVisible();
 await previous.click();await expect(marker(129)).toBeVisible();
 await marker(130).click();await expect(marker(130)).toHaveAttribute('aria-pressed','true');
 await marker(130).focus();
 await page.keyboard.press('End');await expect(marker(402)).toBeFocused();
 await expect(rows).toHaveCount(18);await expect(list.locator('button[tabindex="0"]')).toHaveCount(1);
 await expect(next).toBeDisabled();await expect(marker(402)).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('ArrowDown');await expect(marker(1)).toBeFocused();
 await page.keyboard.press('Escape');await expect(search).toBeFocused();
 // A full-scene search finds rows that are not mounted on the selected page.
 await search.fill('Marker 402');
 await expect(workspace.getByText('1 object',{exact:true})).toBeVisible();
 await expect(rows).toHaveCount(1);await expect(pages).toHaveCount(0);
 await page.keyboard.press('Tab');await expect(marker(402)).toBeFocused();
 await page.keyboard.press('Enter');await expect(marker(402)).toHaveAttribute('aria-pressed','true');
 const inspector=page.getByRole('complementary',{name:'Inspector'});
 await inspector.getByLabel('Name',{exact:true}).fill('Saved distant marker');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await search.fill('Saved distant marker');
 await expect(rows).toHaveCount(1);await expect(rows.first()).toHaveText('Saved distant marker');
});

test('keyboard deletion keeps focus in the Inspector and the object can be restored',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const workspace=page.getByRole('complementary',{name:'Workspace'});
 const scene=workspace.getByRole('toolbar',{name:'Scene objects'});
 const search=workspace.getByRole('searchbox',{name:'Find scene objects'});
 const object=scene.getByRole('button',{name:'Gem B collectible',exact:true});
 await search.fill('Gem B');
 await page.keyboard.press('ArrowDown');
 await expect(object).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(object).toHaveAttribute('aria-pressed','true');

 const inspector=page.getByRole('complementary',{name:'Inspector'});
 const filters=inspector.getByRole('toolbar',{name:'Inspector sections'});
 const objectFilter=filters.getByRole('button',{name:'Object',exact:true});
 await objectFilter.click();
 const remove=inspector.getByRole('button',{name:'Delete entity',exact:true});
 await remove.focus();
 await page.keyboard.press('Enter');
 await expect(object).toHaveCount(0);
 await expect(workspace.getByText('No matching objects.',{exact:true})).toBeVisible();
 await expect(inspector.getByRole('heading',{name:'Inspector',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(objectFilter).toBeFocused();
 await expect(inspector.getByText('Select an object to edit its properties.',{exact:true})).toBeVisible();

 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(object).toBeVisible();
 await search.focus();
 await page.keyboard.press('ArrowDown');
 await expect(object).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(inspector.getByLabel('Name',{exact:true})).toHaveValue('Gem B');
 await expect(page.locator('footer')).toContainText('Saved on this device');
});

test('undo and redo keep keyboard focus when the final history action becomes disabled',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const header=page.locator('header');
 await expect(header).toContainText('Treasure Run');
 const undo=header.getByRole('button',{name:'Undo',exact:true});
 const redo=header.getByRole('button',{name:'Redo',exact:true});
 await expect(redo).toBeDisabled();
 await undo.focus();
 await page.keyboard.press('Enter');
 await expect(undo).toBeDisabled();
 await expect(header).not.toContainText('Treasure Run');
 await expect(redo).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(redo).toBeDisabled();
 await expect(undo).toBeFocused();
 await expect(header).toContainText('Treasure Run');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(header).toContainText('Treasure Run');
});

test('role filter combines with search without selecting or editing an object',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const workspace=page.getByRole('complementary',{name:'Workspace'});
 const inspector=page.getByRole('complementary',{name:'Inspector'});
 const roles=workspace.getByRole('combobox',{name:'Filter scene objects by role',exact:true});
 const search=workspace.getByRole('searchbox',{name:'Find scene objects'});
 const list=workspace.getByRole('toolbar',{name:'Scene objects'}),rows=list.getByRole('button');
 await list.getByRole('button',{name:'Player player',exact:true}).click();
 const name=inspector.getByLabel('Name',{exact:true});await name.fill('Gem decoy');
 await search.fill('Gem');
 await expect(rows).toHaveCount(3);
 await roles.focus();await roles.selectOption('collectible');await expect(roles).toBeFocused();
 await expect(search).toHaveValue('Gem');
 await expect(rows).toHaveCount(2);
 await expect(rows.filter({hasText:'Gem decoy'})).toHaveCount(0);
 await expect(name).toHaveValue('Gem decoy');
 await search.focus();await page.keyboard.press('ArrowDown');
 const first=list.getByRole('button',{name:'Gem A collectible',exact:true});
 await expect(first).toBeFocused();await expect(first).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Enter');await expect(name).toHaveValue('Gem A');
 await roles.focus();await roles.selectOption('hazard');
 await expect(workspace.getByText('No matching objects.',{exact:true})).toBeVisible();
 await expect(name).toHaveValue('Gem A');
 await expect(roles).toBeFocused();
 await roles.selectOption('all');await expect(rows).toHaveCount(3);await expect(search).toHaveValue('Gem');
 await search.focus();await page.keyboard.press('ArrowDown');await expect(first).toBeFocused();
});

test('reveal the selected row across pages without changing loaded filters or export',async({page})=>{
 const fixture={version:1,name:'Reliable scene selection',entities:Array.from({length:392},(_,i)=>({
  id:'object-'+i,
  name:i===3?'Near needle':i===300?'Selected needle':'Needle '+i,
  kind:'box',role:i===3||i===300?'decoration':'solid',
  position:[(i%24-12)*1.5,1,Math.floor(i/24)*1.5],rotation:[0,0,0],scale:[.3,.3,.3],color:'#7799bb',
 }))};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'scene-selection.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const workspace=page.getByRole('complementary',{name:'Workspace'}),search=workspace.getByRole('searchbox',{name:'Find scene objects'});
 const role=workspace.getByLabel('Filter scene objects by role');
 const list=workspace.getByRole('toolbar',{name:'Scene objects'}),rows=list.getByRole('button');
 const far=list.getByRole('button',{name:'Selected needle',exact:true});
 const next=workspace.getByRole('button',{name:'Next object page',exact:true});
 const previous=workspace.getByRole('button',{name:'Previous object page',exact:true});
 const reveal=workspace.getByRole('button',{name:'Reveal selected object',exact:true});
 async function exportText(){
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await download).path())!,'utf8');
 }
 await search.fill('needle');
 await next.click();await next.click();
 await far.click();await expect(far).toHaveAttribute('aria-pressed','true');
 const before=await exportText();
 await previous.click();
 await expect(far).toHaveCount(0);
 await reveal.focus();await page.keyboard.press('Enter');
 await expect(far).toBeFocused();
 await expect(far).toHaveAttribute('aria-pressed','true');
 await expect(search).toHaveValue('needle');
 await expect(rows).toHaveCount(128);
 await expect(list.locator('button[tabindex="0"]')).toHaveCount(1);
 await page.keyboard.press('Escape');await expect(search).toBeFocused();
 await role.selectOption('solid');
 await expect(reveal).toBeDisabled();
 expect(await exportText()).toBe(before);
 await role.selectOption('all');
 await previous.click();
 await reveal.focus();await page.keyboard.press('Space');
 await expect(far).toBeFocused();
 await expect(far).toHaveAttribute('aria-pressed','true');
 expect(await exportText()).toBe(before);
});

