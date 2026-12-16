import {test,expect} from '@playwright/test';
import {treasureTemplate} from '../src/core/templates';

test('rename a stored label without replacing the active workspace or saved game title',async({page})=>{
 await page.goto('/?advanced');
 const importProject=async(name:string)=>{
  const p={...treasureTemplate(),name};
  await page.locator('header input[type=file]').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
  await expect(page.locator('header')).toContainText(name);
 };
 const library=page.getByRole('group',{name:'Project library',exact:true});
 await importProject('Original game');
 await library.getByRole('textbox',{name:'Project name',exact:true}).fill('Original game');
 await library.getByRole('button',{name:'Save project copy',exact:true}).click();
 await expect(library.getByText('Original game',{exact:true})).toBeVisible();
 await importProject('Current workshop');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 const rename=library.getByRole('button',{name:'Rename saved copy Original game',exact:true});
 await rename.focus({timeout:5000});await page.keyboard.press('Enter');
 const label=library.getByRole('textbox',{name:'New library label',exact:true});
 await expect(label).toBeFocused();
 await label.fill('   ');
 const save=library.getByRole('button',{name:'Save library label',exact:true});
 await expect(save).toBeDisabled();
 await label.fill('  Review copy  ');await page.keyboard.press('Enter');
 const renamed=library.getByRole('button',{name:'Rename saved copy Review copy',exact:true});
 await expect(renamed).toBeVisible();
 await expect(renamed).toBeFocused();
 await expect(page.locator('header')).toContainText('Current workshop');
 await page.reload();
 await expect(page.locator('header')).toContainText('Current workshop');
 await expect(renamed).toBeVisible();
 await expect(library.getByText('Original game',{exact:true})).toHaveCount(0);
 page.once('dialog',d=>d.accept());
 await library.getByRole('button',{name:'Open',exact:true}).click();
 await expect(page.locator('header')).toContainText('Original game');
 await expect(page.getByRole('button',{name:'Gem A collectible',exact:true})).toBeVisible();
});
