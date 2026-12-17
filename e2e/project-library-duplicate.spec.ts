import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';

test('duplicate the saved snapshot without changing the workspace or original save',async({page})=>{
 await page.goto('/?advanced');
 const original={...treasureTemplate(),name:'Original game'};
 const other={...treasureTemplate(),name:'Different workshop'};
 async function load(p:typeof original){
  await page.locator('header input[type=file]').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
  await expect(page.locator('header')).toContainText(p.name);
 }
 const library=page.getByRole('group',{name:'Project library',exact:true});
 await load(original);
 await library.getByRole('button',{name:'Save project copy',exact:true}).click();
 const source=library.getByRole('button',{name:'Duplicate saved copy Original game',exact:true});
 await expect(source).toBeVisible();
 await load(other);
 await source.focus();await page.keyboard.press('Enter');
 const copied=library.getByText('Original game (copy)',{exact:true});
 await expect(copied).toBeFocused();
 await expect(page.locator('header')).toContainText(other.name);
 await source.focus();await page.keyboard.press('Space');
 await expect(library.getByText('Original game (copy 2)',{exact:true})).toBeFocused();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(page.locator('header')).toContainText(other.name);
 const download=async(label:string)=>{
  const pending=page.waitForEvent('download');
  await library.getByRole('button',{name:'Download saved copy '+label+' as JSON',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 };
 const saved=await download('Original game');
 expect(saved.name).toBe(original.name);
 expect(saved.entities).toEqual(original.entities);
 expect(await download('Original game (copy)')).toEqual(saved);
 expect(await download('Original game (copy 2)')).toEqual(saved);
 const rows=library.locator('.asset-item');
 const copyRow=rows.filter({has:page.getByText('Original game (copy)',{exact:true})});
 page.once('dialog',d=>d.accept());
 await copyRow.getByRole('button',{name:'Update',exact:true}).click();
 await expect.poll(async()=>(await download('Original game (copy)')).entities.map((item:{id:string})=>item.id)).toEqual(other.entities.map(item=>item.id));
 expect(await download('Original game')).toEqual(saved);
 expect(await download('Original game (copy 2)')).toEqual(saved);
 await expect(page.locator('header')).toContainText(other.name);
});
