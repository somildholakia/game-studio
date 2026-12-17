import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import type {ShaderGraph} from '../src/core/shaderGraph';

test('load only another applied shader into a draft, and apply it as one reversible edit',async({page})=>{
 const shader:ShaderGraph={version:1,nodes:[{kind:'color',color:'#f05a28'}]};
 const donor={...entity('box'),name:'Graph source',shader};
 const target={...entity('sphere'),name:'Graph target',material:{metallic:.6,roughness:.25,emissive:'#000000'}};
 const fixture:Project={version:1,name:'Shader reuse',entities:[donor,target]};
 await page.goto('/?advanced');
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

test('download the applied shader only and explicitly apply it in a different project',async({page})=>{
 const shader:ShaderGraph={version:1,nodes:[{kind:'color',color:'#f05a28'},{kind:'color',color:'#123456'},{kind:'bands',a:0,b:1,axis:'z',scale:2}]};
 const donor={...entity('box'),name:'Portable graph source',shader,material:{metallic:.15,roughness:.75,emissive:'#000000'}};
 const source:Project={version:1,name:'Source project',entities:[donor]};
 const target={...entity('sphere'),name:'Portable graph target',material:{metallic:.6,roughness:.25,emissive:'#000000'}};
 const destination:Project={version:1,name:'Destination project',entities:[target]};
 const importFile=(project:Project)=>page.locator('header input[type=file]').setInputFiles({
  name:project.name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
 });
 const savedProject=async()=>{
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8')) as Project;
 };
 await page.goto('/?advanced');
 await importFile(source);
 await page.getByRole('button',{name:donor.name,exact:true}).click();
 const panel=page.getByRole('group',{name:'Shader Studio · GPU surface graph',exact:true});
 const draft=panel.getByLabel('Shader graph JSON');
 await draft.fill('not finished JSON');
 await panel.getByRole('button',{name:'Apply shader graph',exact:true}).click();
 await expect(panel.getByRole('alert')).toBeVisible();
 const exportGraph=panel.getByRole('button',{name:'Download applied shader JSON',exact:true});
 const pending=page.waitForEvent('download');
 await exportGraph.focus();await page.keyboard.press('Enter');
 const graph=await pending;
 expect(graph.suggestedFilename()).toBe('game-studio-shader.json');
 const raw=await readFile((await graph.path())!,'utf8');
 expect(raw).toBe(JSON.stringify(shader,null,2));
 await expect(exportGraph).toBeFocused();
 await expect(draft).toHaveValue('not finished JSON');
 await expect(panel.getByRole('alert')).toBeVisible();
 expect((await savedProject()).entities).toEqual(source.entities);
 await importFile(destination);
 await page.getByRole('button',{name:target.name,exact:true}).click();
 await expect(exportGraph).toBeDisabled();
 await draft.fill(raw);
 expect((await savedProject()).entities).toEqual(destination.entities);
 await panel.getByRole('button',{name:'Apply shader graph',exact:true}).click();
 expect((await savedProject()).entities).toEqual([{...target,shader}]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(exportGraph).toBeDisabled();
 expect((await savedProject()).entities).toEqual(destination.entities);
});
