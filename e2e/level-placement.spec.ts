import {expect,test} from '@playwright/test';
import {copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

test('place the current level first in one undoable edit, save it and start the new campaign order',async({page},info)=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Adventure Campaign',exact:true}).click();
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 const duplicate=manager.getByRole('button',{name:'Duplicate level 2',exact:true});
 await duplicate.focus();await page.keyboard.press('Enter');
 const moved=manager.getByText('1. Meadow Explorer copy (editing)',{exact:true});
 const original=manager.getByText('3. Meadow Explorer copy (editing)',{exact:true});
 await expect(original).toBeVisible();
 const copyHeading=manager.getByRole('heading',{name:'3. Meadow Explorer copy (editing)',exact:true});
 await expect(copyHeading).toBeFocused();
 await expect(manager.getByRole('heading',{name:'2. Meadow Explorer',exact:true})).not.toBeFocused();
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Move level 3 up',exact:true})).toBeFocused();

 const placement=manager.getByRole('group',{name:'Reorder current level',exact:true});
 const position=placement.getByRole('combobox',{name:'Position in campaign',exact:true});
 const move=placement.getByRole('button',{name:'Move current level',exact:true});
 await expect(position).toHaveValue('2');
 await expect(move).toBeDisabled();
 await position.selectOption({label:'1'});
 // Choosing a position does not edit the project until the action is activated.
 await expect(original).toBeVisible();
 await move.focus();await page.keyboard.press('Enter');
 await expect(moved).toBeVisible();
 await expect(position).toBeFocused();
 await expect(move).toBeDisabled();
 await expect(manager.getByText('2. Treasure Run',{exact:true})).toBeVisible();
 await expect(manager.getByText('3. Meadow Explorer',{exact:true})).toBeVisible();

 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(original).toBeVisible();
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(moved).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(moved).toBeVisible();
 await expect(manager.getByRole('heading',{name:'1. Meadow Explorer copy (editing)',exact:true})).not.toBeFocused();
 await page.getByRole('button',{name:'Play campaign',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Meadow Explorer copy · 1/3');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('reordered-campaign.html');
 await copyFile((await (await pending).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Meadow Explorer copy');
});

test('keyboard one-slot moves keep focus on the moved inactive level across either boundary',async({page})=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Adventure Campaign',exact:true}).click();
 const manager=page.getByRole('group',{name:'Level Manager',exact:true});
 const moveUp=manager.getByRole('button',{name:'Move level 2 up',exact:true});
 const moveDown=manager.getByRole('button',{name:'Move level 1 down',exact:true});
 const movedFirst=manager.getByRole('heading',{name:'1. Meadow Explorer',exact:true});
 const movedSecond=manager.getByRole('heading',{name:'2. Meadow Explorer',exact:true});
 await moveUp.focus();await page.keyboard.press('Enter');
 await expect(movedFirst).toBeFocused();
 await expect(manager.getByRole('button',{name:'Move level 1 up',exact:true})).toBeDisabled();
 await expect(manager.getByRole('heading',{name:'2. Treasure Run (editing)',exact:true})).toBeVisible();
 await page.keyboard.press('Tab');
 await expect(manager.getByRole('button',{name:'Edit level 1',exact:true})).toBeFocused();

 await moveDown.focus();await page.keyboard.press('Space');
 await expect(movedSecond).toBeFocused();
 await expect(manager.getByRole('button',{name:'Move level 2 down',exact:true})).toBeDisabled();
 await expect(manager.getByRole('heading',{name:'1. Treasure Run (editing)',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(movedFirst).toBeVisible();
 await expect(movedFirst).not.toBeFocused();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(movedFirst).toBeVisible();
 await expect(movedFirst).not.toBeFocused();
});
