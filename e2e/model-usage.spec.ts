import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {meshToGlb} from '../src/core/glbExport';
import {entity,type Project} from '../src/core/project';

test('find model dependencies across inactive levels and prefab definitions without editing',async({page})=>{
 function modelAsset(name:string,color:string){
  const bytes=meshToGlb({...entity('mesh'),color});
  return {id:'sha256:'+createHash('sha256').update(bytes).digest('hex'),format:'glb' as const,name,data:Buffer.from(bytes).toString('base64')};
 }
 const used=modelAsset('Warehouse.glb','#2277bb'),unused=modelAsset('Spare.glb','#e22571');
 const model=(id:string)=>({...entity('model'),id,assetId:used.id,name:id});
 const fixture:Project={version:1,name:'Model library usage',sceneId:'shop',sceneName:'Shop',
  sceneOrder:['warehouse','shop'],assets:[used,unused],entities:[model('Shop display')],
  levels:[{id:'warehouse',name:'Warehouse',entities:[model('Warehouse display A'),model('Warehouse display B')]}],
  prefabs:[{id:'display-prefab',name:'Reusable display',source:model('Prefab source')}]};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'model-usage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const models=page.getByRole('group',{name:'3D models',exact:true});
 const toggle=models.getByRole('button',{name:'Show usage for Warehouse.glb',exact:true});
 const exportBytes=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await pending).path())!,'utf8');
 };
 const before=await exportBytes();
 await expect(toggle).toBeVisible();
 await expect(models.getByRole('button',{name:'Remove Warehouse.glb',exact:true})).toBeDisabled();
 await expect(models.getByRole('button',{name:'Remove Spare.glb',exact:true})).toBeEnabled();
 await toggle.focus();await page.keyboard.press('Enter');
 const opened=models.getByRole('button',{name:'Hide usage for Warehouse.glb',exact:true});
 await expect(opened).toBeFocused();await expect(opened).toHaveAttribute('aria-expanded','true');
 const usage=models.getByRole('list',{name:'Model usage for Warehouse.glb',exact:true});
 await expect(usage.getByRole('listitem')).toHaveText(['Warehouse: 2 objects','Shop (current): 1 object','Prefab: Reusable display']);
 await page.keyboard.press('Enter');await expect(toggle).toBeFocused();await expect(usage).toHaveCount(0);
 expect(await exportBytes()).toBe(before);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await models.getByRole('button',{name:'Show usage for Warehouse.glb',exact:true}).click();
 await expect(usage.getByRole('listitem')).toHaveText(['Warehouse: 2 objects','Shop (current): 1 object','Prefab: Reusable display']);
 expect(await exportBytes()).toBe(before);
});
