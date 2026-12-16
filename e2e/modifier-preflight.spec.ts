import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project} from '../src/core/project';
import {cubeMesh} from '../src/core/mesh';
import {readMeshModifierState} from '../src/core/meshModifiers';

test('check draft modifier topology against the authored source without editing the mesh',async({page})=>{
 await page.goto('/?advanced');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const panel=page.getByRole('group',{name:'Model Studio · Non-destructive modifiers',exact:true});
 const validate=panel.getByRole('button',{name:'Check modifier draft',exact:true});
 const apply=panel.getByRole('button',{name:'Apply modifier stack',exact:true});
 const draft=panel.getByRole('textbox',{name:'Modifier stack JSON',exact:true});
 const result=panel.getByRole('status');
 const discard=panel.getByRole('button',{name:'Discard modifier draft',exact:true});
 const exportProject=async():Promise<Project>=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 const original=await exportProject();
 await expect(discard).toBeDisabled();
 await draft.fill('[invalid');
 await discard.focus();await page.keyboard.press('Enter');
 await expect(draft).toBeFocused();
 expect(JSON.parse(await draft.inputValue())).toEqual([{kind:'subdivide'}]);
 expect(await exportProject()).toEqual(original);
 await validate.focus({timeout:5000});await page.keyboard.press('Enter');
 await expect(validate).toBeFocused();
 await expect(result).toContainText('8 vertices · 12 triangles → 26 vertices · 48 triangles');
 await expect(panel.getByTestId('modifier-summary')).toHaveCount(0);
 expect(await exportProject()).toEqual(original);

 // Choose a non-starter stack so discard must restore authored steps, not an example.
 await panel.getByRole('button',{name:'Add smoothing step',exact:true}).click();
 await apply.click();
 await expect(result).toHaveCount(0);
 await expect(panel.getByTestId('modifier-summary')).toContainText('2 active steps');
 const applied=await exportProject();

 await validate.click();
 // Applying another draft starts from the original cube, not the subdivided result.
 await expect(result).toContainText('8 vertices · 12 triangles → 98 vertices · 192 triangles');
 await draft.fill('[]');
 await expect(result).toHaveCount(0);
 await validate.click();
 await expect(panel.getByRole('alert')).toHaveText('Modifier stack must have 1–4 steps');
 await apply.click();
 await expect(panel.getByRole('alert')).toHaveText('Modifier stack must have 1–4 steps');
 await discard.focus();await page.keyboard.press('Space');
 await expect(draft).toBeFocused();
 await expect(discard).toBeDisabled();
 await expect(panel.getByRole('alert')).toHaveCount(0);
 await expect(result).toHaveCount(0);
 expect(JSON.parse(await draft.inputValue())).toEqual([{kind:'subdivide'},{kind:'smooth'}]);
 expect(await exportProject()).toEqual(applied);
 await validate.click();
 await expect(result).toContainText('No changes applied.');
 await discard.click();
 await expect(result).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await exportProject()).toEqual(original);
});

test('reuse applied modifier steps as a draft on a different base mesh',async({page})=>{
 const cube=cubeMesh();
 const donorResult=readMeshModifierState({source:cube,steps:[{kind:'subdivide'},{kind:'smooth'}]});
 const base={...cube,vertices:cube.vertices.map(([x,y,z])=>[x*2,y,z] as [number,number,number])};
 const expected=readMeshModifierState({source:base,steps:donorResult.state.steps});
 const donor={...entity('mesh'),name:'Modifier donor',mesh:donorResult.mesh,meshModifiers:donorResult.state};
 const recipient={...entity('mesh'),name:'Wide recipient',mesh:base};
 const fixture:Project={version:1,name:'Reusable modifier fixture',entities:[donor,recipient]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'modifier-reuse.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const item=page.getByRole('button',{name:recipient.name,exact:true});await item.click();
 const panel=page.getByRole('group',{name:'Model Studio · Non-destructive modifiers',exact:true});
 await panel.getByText('Reuse an applied modifier stack',{exact:true}).click();
 await panel.getByRole('combobox',{name:'Modifier stack source',exact:true}).selectOption(donor.id);
 const load=panel.getByRole('button',{name:'Load stack into draft',exact:true});
 await load.focus();await page.keyboard.press('Enter');
 const draft=panel.getByRole('textbox',{name:'Modifier stack JSON',exact:true});
 await expect(draft).toBeFocused();expect(JSON.parse(await draft.inputValue())).toEqual(donorResult.state.steps);
 await panel.getByRole('button',{name:'Check modifier draft',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('No changes applied.');
 const save=async():Promise<Project>=>{
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 expect((await save()).entities).toEqual(fixture.entities);
 await panel.getByRole('button',{name:'Apply modifier stack',exact:true}).click();
 await expect(panel.getByTestId('modifier-summary')).toContainText('2 active steps');
 await page.getByRole('button',{name:'Undo',exact:true}).click();expect((await save()).entities).toEqual(fixture.entities);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await item.click();
 const modified=await save();
 expect(modified.entities[0]).toEqual(donor);
 expect(modified.entities[1]).toEqual({...recipient,mesh:expected.mesh,meshModifiers:expected.state});
 expect(modified.entities[1].mesh).not.toEqual(donor.mesh);
});
