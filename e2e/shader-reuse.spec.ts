import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {ShaderGraph} from '../src/core/shaderGraph';

test('load only another applied shader into a draft, and apply it as one reversible edit',async({page})=>{
 const shader:ShaderGraph={version:1,nodes:[{kind:'color',color:'#f05a28'}]};
 const donor={...entity('box'),name:'Graph source',shader};
 const target={...entity('sphere'),name:'Graph target',material:{metallic:.6,roughness:.25,emissive:'#000000'}};
 const fixture:Project={version:1,name:'Shader reuse',entities:[donor,target]};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'shader-reuse.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:target.name,exact:true}).click();
 const panel=page.getByRole('group',{name:'Shader Studio · GPU surface graph',exact:true});
 const select=panel.getByLabel('Load graph from');
 await expect(select).toBeVisible({timeout:4000});
 await select.selectOption({label:donor.name});
 const load=panel.getByRole('button',{name:'Load graph into draft',exact:true});
 await load.focus();await page.keyboard.press('Enter');
 const draft=panel.getByLabel('Shader graph JSON');
 await expect(draft).toHaveValue(JSON.stringify(shader,null,2));
 await expect(draft).toBeFocused();
 const snapshot=async()=>{
  const file=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await file).path())!,'utf8')) as Project;
 };
 expect((await snapshot()).entities).toEqual(fixture.entities);
 await panel.getByRole('button',{name:'Apply shader graph',exact:true}).click();
 await expect(panel.getByText('GPU graph active · 1 nodes')).toBeVisible();
 expect((await snapshot()).entities).toEqual([donor,{...target,shader}]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await snapshot()).entities).toEqual(fixture.entities);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 expect((await snapshot()).entities).toEqual([donor,{...target,shader}]);
});
