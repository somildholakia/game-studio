import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('author, export, reopen and remove a velocity motor on a playground crate',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Load Physics Playground',exact:true}).click();
 const crate=page.getByRole('button',{name:'Pushable crate dynamic',exact:true});
 await crate.click();
 const body=page.getByRole('group',{name:'Dynamic body',exact:true});
 await body.getByLabel('Enable angular dynamics').check();
 await body.getByLabel('Pin body to world').check();
 const joint=body.getByLabel('Joint type');await joint.selectOption('2');
 const motor=body.getByLabel('Enable hinge motor');await motor.check();
 const torque=body.getByLabel('Motor maximum torque');
 const speed=body.getByLabel('Motor target speed (rad/s)');
 await expect(torque).toHaveValue('10');
 expect(await torque.evaluate(el=>(el as HTMLInputElement).checkValidity())).toBe(true);
 await torque.fill('0.025');await speed.fill('-3.125');
 expect(await torque.evaluate(el=>(el as HTMLInputElement).checkValidity())).toBe(true);expect(await speed.evaluate(el=>(el as HTMLInputElement).checkValidity())).toBe(true);
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const file=await pending,json=await readFile((await file.path())!,'utf8');
 const exported=JSON.parse(json).entities.find((e:{name:string})=>e.name==='Pushable crate');
 expect(exported.body.angular.motor).toEqual({speed:-3.125,maxTorque:.025});
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await page.locator('header input[type=file]').setInputFiles({name:'motor.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await crate.click();await expect(motor).toBeChecked();await expect(speed).toHaveValue('-3.125');await expect(torque).toHaveValue('0.025');
 await joint.selectOption('pin');await expect(motor).toHaveCount(0);
 await joint.selectOption('0');await expect(motor).not.toBeChecked();
});

test('door travel limits survive a project round trip and clear when the hinge is removed',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Physics Playground',exact:true}).click();
 const crate=page.getByRole('button',{name:'Pushable crate dynamic',exact:true});await crate.click();
 const panel=page.getByRole('group',{name:'Dynamic body',exact:true});await panel.getByLabel('Enable angular dynamics').check();
 await panel.getByLabel('Pin body to world').check();const joint=panel.getByLabel('Joint type');await joint.selectOption('1');
 const enable=panel.getByLabel('Limit hinge travel');await enable.check();
 await panel.getByLabel('Minimum angle (degrees)').fill('0');await panel.getByLabel('Maximum angle (degrees)').fill('95');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const json=await readFile((await (await download).path())!,'utf8');expect(JSON.parse(json).entities.find((e:{name:string})=>e.name==='Pushable crate').body.angular.limits).toEqual({minDegrees:0,maxDegrees:95});
 await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await page.locator('header input[type=file]').setInputFiles({name:'hinge.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await crate.click();await expect(enable).toBeChecked();await expect(panel.getByLabel('Maximum angle (degrees)')).toHaveValue('95');
 await joint.selectOption('pin');await expect(enable).toHaveCount(0);await joint.selectOption('2');await expect(enable).not.toBeChecked();
});
