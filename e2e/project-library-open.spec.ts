import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('saved-copy open never offers to replace workspace edits made during its read',async({page})=>{
 await page.addInitScript(()=>{
  const get=IDBObjectStore.prototype.get;
  const oncomplete=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete')!;
  IDBObjectStore.prototype.get=function(key){
   const req=get.call(this,key);
   if(typeof key!=='string'||!key.startsWith('library:')||document.documentElement.dataset.delayLibraryRead!=='yes')return req;
   document.documentElement.dataset.delayLibraryRead='pending';
   const tx=this.transaction;
   Object.defineProperty(tx,'oncomplete',{set(handler:(this:IDBTransaction,event:Event)=>void){
    // The storage transaction itself still completes natively. Only delivery
    // to the original reader waits; autosave can write while it is held.
    oncomplete.set!.call(tx,(event:Event)=>{
     document.documentElement.dataset.delayLibraryRead='held';
     window.addEventListener('release-library-read',()=>handler.call(tx,event),{once:true});
    });
   }});
   return req;
  };
 });
 let dialogs=0;
 page.on('dialog',async dialog=>{dialogs++;await dialog.accept();});
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const library=page.getByRole('group',{name:'Project library',exact:true});
 await library.getByLabel('Project name').fill('Saved treasure');
 await library.getByRole('button',{name:'Save project copy',exact:true}).click();
 await expect(library.getByText('Saved treasure',{exact:true})).toBeVisible();
 const open=library.getByRole('button',{name:'Open',exact:true});
 await page.evaluate(()=>{document.documentElement.dataset.delayLibraryRead='yes';});
 await open.click();
 await expect(page.locator('html')).toHaveAttribute('data-delay-library-read','held');
 await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.locator('aside').last().getByLabel('Name',{exact:true}).fill('Intervening authored object');
 await page.evaluate(()=>window.dispatchEvent(new Event('release-library-read')));
 await expect(open).toBeEnabled();
 expect(dialogs).toBe(0);
 await expect(library.getByRole('alert')).toContainText('Workspace changed while reading');
 await expect(page.getByRole('button',{name:'Intervening authored object',exact:true})).toBeVisible();
 const file=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const json=JSON.parse(await readFile((await (await file).path())!,'utf8'));
 expect(json.entities.some((entity:{name:string})=>entity.name==='Intervening authored object')).toBe(true);
 await open.click();
 await expect(page.locator('header')).toContainText('Saved treasure');
 expect(dialogs).toBe(1);
 await expect(page.getByRole('button',{name:'Intervening authored object',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByRole('button',{name:'Intervening authored object',exact:true})).toBeVisible();
});
