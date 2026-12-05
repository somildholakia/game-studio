import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('keyboard level selection retains a clear destination and a useful next Tab stop',async({page})=>{
 const main=treasureTemplate();
 const fixture:Project={...main,name:'Keyboard campaign',sceneId:'yard',sceneName:'Yard',
  levels:[{id:'tower',name:'Tower',entities:main.entities},{id:'cellar',name:'Cellar',entities:main.entities.filter(entity=>entity.role!=='player')}],
  sceneOrder:['yard','tower','cellar']};
 await page.goto('/');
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
