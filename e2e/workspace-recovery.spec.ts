import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('recovering a stale tab preserves both sets of edits and keeps the current saved revision',async({page,context})=>{
 await page.goto('/?advanced');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const stale=await context.newPage();
 try{
  await stale.goto('/?advanced');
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

test('the editor saves and reloads with IndexedDB while the old storage read is denied',async({page})=>{
 await page.addInitScript(()=>{
  const getItem=Storage.prototype.getItem;
  Storage.prototype.getItem=function(this:Storage,key:string){
   if(key==='game-studio:project:v1'){
    document.documentElement.setAttribute('data-legacy-read-denied','true');
    throw new DOMException('Legacy storage denied','SecurityError');
   }
   return getItem.call(this,key);
  };
 });
 await page.goto('/?advanced');
 await expect(page.locator('html')).toHaveAttribute('data-legacy-read-denied','true');
 const footer=page.locator('footer');
 await expect(footer).toContainText('Saved on this device');
 await page.getByRole('button',{name:'+ cylinder',exact:true}).click();
 await expect(page.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 await page.reload();
 await expect(page.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 await expect(page.locator('html')).not.toHaveAttribute('data-legacy-read-denied','true');
});

test('download a named saved copy without disturbing the active workspace or its undo history',async({page,browser})=>{
 await page.goto('/?advanced');
 const footer=page.locator('footer');
 await expect(footer).toContainText('Saved on this device');
 const library=page.getByRole('group',{name:'Project library',exact:true});
 const object=(name:string)=>page.getByRole('button',{name,exact:true});
 await object('+ cylinder').click();
 await library.getByRole('textbox',{name:'Project name',exact:true}).fill('Saved workshop');
 await library.getByRole('button',{name:'Save project copy',exact:true}).click();
 const rename=library.getByRole('button',{name:'Rename saved copy Saved workshop',exact:true});
 await rename.click();
 await library.getByRole('textbox',{name:'New library label',exact:true}).fill('Blueprint archive');
 await library.getByRole('button',{name:'Save library label',exact:true}).click();
 const action=library.getByRole('button',{name:'Download saved copy Blueprint archive as JSON',exact:true});
 await expect(action).toBeVisible();

 await object('+ sphere').click();
 await expect(object('sphere')).toBeVisible();
 await expect(footer).toContainText('Saved on this device');
 const pending=page.waitForEvent('download');
 await action.focus();await page.keyboard.press('Enter');
 const downloaded=await pending;
 expect(downloaded.suggestedFilename()).toBe('Blueprint-archive.game-studio.json');
 const bytes=await readFile((await downloaded.path())!);
 const saved=JSON.parse(bytes.toString());
 expect(saved.name).toBe('Saved workshop');
 expect(saved.entities.some((entity:{name:string})=>entity.name==='cylinder')).toBe(true);
 expect(saved.entities.some((entity:{name:string})=>entity.name==='sphere')).toBe(false);
 await expect(action).toBeFocused();
 await expect(page.locator('header')).toContainText('Untitled world');
 await expect(object('sphere')).toBeVisible();
 await object('Undo').click();
 await expect(object('sphere')).toHaveCount(0);
 await expect(object('cylinder')).toBeVisible();
 await object('Redo').click();
 await expect(footer).toContainText('Saved on this device');
 await page.reload();
 await expect(object('sphere')).toBeVisible();

 const fresh=await browser.newContext();
 try{
  const other=await fresh.newPage();
  await other.goto(new URL('/?advanced',page.url()).href);
  await other.locator('header input[type=file]').setInputFiles({name:'saved.game-studio.json',mimeType:'application/json',buffer:bytes});
  await expect(other.locator('header')).toContainText('Saved workshop');
  await expect(other.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(other.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
 }finally{await fresh.close();}
});

test('saved copy rename restores the exact row focus after Escape, Cancel and keyboard save',async({page})=>{
 await page.goto('/?advanced');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const library=page.getByRole('group',{name:'Project library',exact:true});
 const name=library.getByRole('textbox',{name:'Project name',exact:true});
 const save=library.getByRole('button',{name:'Save project copy',exact:true});
 for(const label of ['First copy','Second copy']){await name.fill(label);await save.click();}
 const first=library.getByRole('button',{name:'Rename saved copy First copy',exact:true});
 const second=library.getByRole('button',{name:'Rename saved copy Second copy',exact:true});
 const input=library.getByRole('textbox',{name:'New library label',exact:true});
 await second.focus();await page.keyboard.press('Enter');
 await expect(input).toBeFocused();
 await input.fill('Uncommitted label');await input.press('Escape');
 await expect(input).toHaveCount(0);
 await expect(second).toBeFocused();
 await expect(first).toBeVisible();

 await page.keyboard.press('Enter');
 await expect(input).toBeFocused();
 await library.getByRole('button',{name:'Cancel rename',exact:true}).click();
 await expect(second).toBeFocused();

 await page.keyboard.press('Enter');await input.fill('Renamed second copy');await input.press('Enter');
 const renamed=library.getByRole('button',{name:'Rename saved copy Renamed second copy',exact:true});
 await expect(renamed).toBeFocused();
 await expect(first).toBeVisible();
 await expect(page.locator('header')).toContainText('Untitled world');
 await page.reload();
 await expect(renamed).toBeVisible();
 await expect(first).toBeVisible();
});
