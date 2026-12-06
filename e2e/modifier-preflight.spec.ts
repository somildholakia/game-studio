import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {Project} from '../src/core/project';

test('check draft modifier topology against the authored source without editing the mesh',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const panel=page.getByRole('group',{name:'Model Studio · Non-destructive modifiers',exact:true});
 const validate=panel.getByRole('button',{name:'Check modifier draft',exact:true});
 const apply=panel.getByRole('button',{name:'Apply modifier stack',exact:true});
 const draft=panel.getByRole('textbox',{name:'Modifier stack JSON',exact:true});
 const result=panel.getByRole('status');
 const exportProject=async():Promise<Project>=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 const original=await exportProject();
 await validate.focus({timeout:5000});await page.keyboard.press('Enter');
 await expect(validate).toBeFocused();
 await expect(result).toContainText('8 vertices · 12 triangles → 26 vertices · 48 triangles');
 await expect(panel.getByTestId('modifier-summary')).toHaveCount(0);
 expect(await exportProject()).toEqual(original);

 await apply.click();
 await expect(result).toHaveCount(0);
 await expect(panel.getByTestId('modifier-summary')).toContainText('evaluated 26 vertices · 48 triangles');
 const applied=await exportProject();

 await validate.click();
 // Applying another draft starts from the original cube, not the subdivided result.
 await expect(result).toContainText('8 vertices · 12 triangles → 26 vertices · 48 triangles');
 await draft.fill('[]');
 await expect(result).toHaveCount(0);
 await validate.click();
 await expect(panel.getByRole('alert')).toHaveText('Modifier stack must have 1–4 steps');
 await apply.click();
 await expect(panel.getByRole('alert')).toHaveText('Modifier stack must have 1–4 steps');
 expect(await exportProject()).toEqual(applied);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await exportProject()).toEqual(original);
});
