import {test,expect} from '@playwright/test';

test('recovering a stale tab preserves both sets of edits and keeps the current saved revision',async({page,context})=>{
 await page.goto('/');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const stale=await context.newPage();
 try{
  await stale.goto('/');
  await expect(stale.locator('footer')).toContainText('Saved on this device');
  await page.getByRole('button',{name:'+ cylinder',exact:true}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await stale.getByRole('button',{name:'+ sphere',exact:true}).click();
  await expect(stale.locator('footer')).toContainText('Autosave disabled');
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toBeVisible();

  const recover=stale.getByRole('button',{name:'Keep a copy and reopen saved workspace',exact:true});
  await recover.focus();await stale.keyboard.press('Enter');
  await expect(stale.locator('footer')).toContainText('Reopened the saved workspace.');
  await expect(stale.getByRole('heading',{name:'Workspace',exact:true})).toBeFocused();
  await expect(stale.locator('footer')).toContainText('Saved on this device');
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
  await expect(stale.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await expect(recover).toHaveCount(0);

  const library=stale.getByRole('group',{name:'Project library',exact:true});
  const copy=library.locator('.asset-item').filter({hasText:/Untitled world \(recovery .*Z\)/});
  await expect(copy).toHaveCount(1);
  // Reopening the winner did not rewrite its revision; the winning tab can keep editing.
  await page.getByRole('button',{name:'+ cone',exact:true}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await stale.reload();
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'cone',exact:true})).toBeVisible();
  await expect(copy).toHaveCount(1);

  stale.once('dialog',dialog=>void dialog.accept());
  await copy.getByRole('button',{name:'Open',exact:true}).click();
  await expect(stale.getByRole('button',{name:'sphere',exact:true})).toBeVisible();
  await expect(stale.getByRole('button',{name:'cylinder',exact:true})).toHaveCount(0);
  await expect(stale.getByRole('button',{name:'cone',exact:true})).toHaveCount(0);
  await expect(stale.locator('header')).toContainText('Untitled world');
 }finally{await stale.close();}
});
