import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';

test('download the reviewed offline game without replacing the current workspace',async({page,browser})=>{
 await page.goto('/?advanced');
 const original={...treasureTemplate(),name:'Existing workspace'};
 await page.locator('header input[type=file]').setInputFiles({name:'existing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});
 await expect(page.locator('header')).toContainText(original.name);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(page.locator('header')).toContainText(original.name);
 const exportButton=page.getByRole('button',{name:'Export project',exact:true});
 async function bytesFromClick(click:()=>Promise<void>){
  const pending=page.waitForEvent('download');await click();
  const download=await pending;
  return {name:download.suggestedFilename(),bytes:await readFile((await download.path())!)};
 }
 const before=await bytesFromClick(()=>exportButton.click());
 const undo=page.getByRole('button',{name:'Undo',exact:true});await expect(undo).toBeDisabled();
 const panel=page.getByRole('group',{name:'Quick game generator (offline)',exact:true});
 const title='Shared offline draft';
 await panel.getByLabel('Generated game title').fill(title);
 await panel.getByLabel('Game genre').selectOption('key-quest');
 await panel.getByRole('button',{name:'Generate playable draft',exact:true}).click();
 await expect(panel.getByText('Generated draft: '+title,{exact:true})).toBeVisible();
 const download=panel.getByRole('button',{name:'Download draft project',exact:true});
 await download.focus({timeout:5000});
 const artifact=await bytesFromClick(()=>page.keyboard.press('Enter'));
 expect(artifact.name).toBe('generated-draft.game-studio.json');
 expect((JSON.parse(artifact.bytes.toString('utf8')) as Project).name).toBe(title);
 await expect(panel.getByText('Generated draft: '+title,{exact:true})).toBeVisible();
 await expect(undo).toBeDisabled();
 expect((await bytesFromClick(()=>exportButton.click())).bytes).toEqual(before.bytes);
 await page.reload();
 await expect(page.locator('header')).toContainText(original.name);
 expect((await bytesFromClick(()=>exportButton.click())).bytes).toEqual(before.bytes);
 const editorUrl=page.url();
 await page.close();
 const separate=await browser.newContext();
 try{
  const fresh=await separate.newPage();
  await fresh.goto(editorUrl);
  await fresh.locator('header input[type=file]').setInputFiles({name:artifact.name,mimeType:'application/json',buffer:artifact.bytes});
  await expect(fresh.locator('header')).toContainText(title);
  await fresh.getByRole('button',{name:'▶ Play',exact:true}).click();
  await fresh.keyboard.down('d');
  try{await expect(fresh.locator('.game-hud')).toContainText('Level complete!',{timeout:30000});}
  finally{await fresh.keyboard.up('d');}
  await expect(fresh.locator('.game-hud')).toContainText('keys: 2');
 }finally{await separate.close();}
});
