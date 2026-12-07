import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {Project} from '../src/core/project';
import {terrainGeometry} from '../src/core/terrain';

test('make an editable exact terrain mesh without replacing the colliding source',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Load Meadow Explorer'}).click();
 const source=page.getByRole('button',{name:'Rolling meadow',exact:true});
 await source.click();
 const panel=page.getByRole('group',{name:'Terrain Studio · Procedural heightfield',exact:true});
 const resolution=panel.getByLabel('Grid resolution');
 const copy=panel.getByRole('button',{name:'Create editable mesh copy',exact:true});
 await expect(copy).toBeVisible({timeout:4000});
 await resolution.fill('64');await expect(copy).toBeDisabled();
 await resolution.fill('8');await expect(copy).toBeEnabled();
 const download=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8')) as Project;
 };
 const original=await download();
 const terrain=original.entities.find(e=>e.name==='Rolling meadow')!;
 await copy.focus();await page.keyboard.press('Enter');
 await expect(page.getByTestId('mesh-topology-stats')).toContainText('81 vertices · 128 triangles');
 const copyName='Rolling meadow mesh copy';
 const meshObject=page.getByRole('button',{name:copyName,exact:true});
 await expect(meshObject).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(meshObject).toHaveCount(0);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(meshObject).toBeVisible();
 const saved=await download(),mesh=saved.entities.find(e=>e.name===copyName)!;
 expect(saved.entities.filter(e=>e.id!==mesh.id)).toEqual(original.entities);
 expect(mesh).toMatchObject({kind:'mesh',role:'decoration',position:terrain.position,scale:terrain.scale,color:terrain.color});
 const expected=terrainGeometry(terrain.terrain!);
 expect(mesh.mesh?.vertices.flat()).toEqual(expected.positions);
 expect(mesh.mesh?.triangles.flat()).toEqual(expected.indices);
});
