import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity} from '../src/core/project';
import {treasureTemplate} from '../src/core/templates';

test('keyboard framing centers a distant selected object and never edits the project',async({page})=>{
 const project=treasureTemplate();
 project.entities.push({...entity('box'),id:'distant-cube',name:'Distant cube',position:[800,12,-1800],scale:[2,2,2]});
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'distant.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 const tools=page.getByLabel('Transform tools'),frame=tools.getByRole('button',{name:'Frame selection',exact:true});
 await expect(frame).toBeDisabled();
 const exportProject=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  const down=await pending;return readFile((await down.path())!,'utf8');
 };
 const before=await exportProject();
 const search=page.getByRole('searchbox',{name:'Find scene objects'});
 await search.focus();await search.fill('Distant cube');await page.keyboard.press('Tab');
 const row=page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:'Distant cube',exact:true});
 await expect(row).toBeFocused();await page.keyboard.press('Enter');await expect(row).toHaveAttribute('aria-pressed','true');
 await expect(frame).toBeEnabled();await frame.focus();await page.keyboard.press('Enter');
 await expect(tools.getByText('Viewport centered on Distant cube (800, 12, -1800).',{exact:true})).toBeVisible();
 expect(await exportProject()).toBe(before);
 const reset=tools.getByRole('button',{name:'Reset view',exact:true});
 await reset.focus();await page.keyboard.press('Space');
 await expect(tools.getByText('Viewport reset.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Load Sky Steps',exact:true}).click();await expect(frame).toBeDisabled();
});
