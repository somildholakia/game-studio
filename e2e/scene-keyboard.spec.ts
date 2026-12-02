import {expect,test} from '@playwright/test';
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
 await search.fill('no-such-scene-object');await expect(workspace.getByText('No matching objects.')).toBeVisible();await expect(tools).toHaveCount(0);await expect(search).toBeFocused();
 await search.fill('');await page.keyboard.press('Tab');await expect(gemB).toBeFocused();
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
