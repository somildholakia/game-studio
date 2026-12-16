import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {Project} from '../src/core/project';

test('a stale extension pack cannot replace the latest inspection or install rules',async({page})=>{
 await page.addInitScript(()=>{
  const read=File.prototype.text;
  File.prototype.text=async function(){
   const event='release-'+this.name;
   if(this.name.startsWith('held-')){
    document.documentElement.dataset.packReading=this.name;
    await new Promise<void>(resolve=>window.addEventListener(event,()=>resolve(),{once:true}));
   }
   try{return await read.call(this);}
   finally{document.documentElement.dataset.packRead=this.name;}
  };
 });
 await page.goto('/');
 const panel=page.getByRole('group',{name:'Extension packs',exact:true});
 const install=panel.getByRole('button',{name:'Install as one undoable edit',exact:true});
 const choose=async(name:string,points:number)=>{
  const file=name+'.json';
  const pack={format:'game-studio-pack',version:1,name,assets:[],prefabs:[],rules:[{id:'start',event:'start',minScore:0,action:{kind:'score',amount:points}}]};
  await panel.locator('input[type=file]').setInputFiles({name:file,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
  if(name.startsWith('held-'))await expect(page.locator('html')).toHaveAttribute('data-pack-reading',file);
 };
 const release=async(name:string)=>{
  await page.evaluate(async name=>{
   window.dispatchEvent(new Event('release-'+name+'.json'));
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  },name);
  await expect(page.locator('html')).toHaveAttribute('data-pack-read',name+'.json');
 };
 const rules=async()=>{
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  const path=(await (await pending).path())!;
  return (JSON.parse(await readFile(path,'utf8')) as Project).logic?.rules??[];
 };
 await choose('Ready pack',71);
 await expect(install).toBeVisible();
 await choose('held-obsolete',81);
 await expect(install).toHaveCount(0);
 await expect(panel.locator('[aria-live=polite]')).toHaveText('Reading extension pack…');
 await choose('Current pack',23);
 await expect(panel.getByText('Current pack',{exact:true})).toBeVisible();
 await release('held-obsolete');
 await expect(panel.getByText('Current pack',{exact:true})).toBeVisible();
 await choose('held-canceled',91);
 await panel.getByRole('button',{name:'Cancel pack inspection'}).click();
 await expect(panel.getByRole('button',{name:'Import extension pack'})).toBeFocused();
 await release('held-canceled');
 await expect(install).toHaveCount(0);
 expect(await rules()).toEqual([]);
 await choose('Current pack',23);
 await install.click();
 expect((await rules()).map(r=>r.action)).toEqual([{kind:'score',amount:23}]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await rules()).toEqual([]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 expect((await rules()).map(r=>r.action)).toEqual([{kind:'score',amount:23}]);
});
