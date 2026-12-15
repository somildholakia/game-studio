import {expect,test} from '@playwright/test';
import {entity,type Project} from '../src/core/project';

test('a pending JSON project import never replaces intervening workspace edits',async({page})=>{
 await page.addInitScript(()=>{
  const read=File.prototype.text;
  File.prototype.text=async function(){
   const text=await read.call(this);
   if(this.name==='fixture.json'&&document.documentElement.dataset.projectRead==='delay'){
    document.documentElement.dataset.projectRead='held';
    await new Promise<void>(resolve=>window.addEventListener('release-project-read',()=>resolve(),{once:true}));
   }
   return text;
  };
 });
 const fixture:Project={version:1,name:'JSON import fixture',entities:[{...entity('box'),name:'Imported fixture object'}]};
 const open=page.getByRole('button',{name:'Import project',exact:true});
 // Set the real file input rather than relying on headless native-picker events.
 const input=page.getByLabel('Project file',{exact:true});
 const choose=()=>input.setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.goto('/');
 await expect(open).toBeEnabled();
 await open.focus();
 await page.evaluate(()=>{document.documentElement.dataset.projectRead='delay';});
 await choose();
 await expect(page.locator('html')).toHaveAttribute('data-project-read','held');
 await expect(open).toBeDisabled();
 await expect(open).toBeFocused();
 await choose(); // The first read still owns the import slot.
 await expect(page.getByText('Reading project file…')).toBeVisible();
 await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.locator('aside').last().getByLabel('Name',{exact:true}).fill('Intervening file import edit');
 await page.evaluate(()=>window.dispatchEvent(new Event('release-project-read')));
 await expect(page.getByText(/Workspace changed while reading the project file/)).toBeVisible();
 const edited=page.getByRole('button',{name:'Intervening file import edit',exact:true});
 await expect(edited).toBeVisible();
 await expect(open).toBeEnabled();
 await choose();
 await expect(page.getByRole('button',{name:'Imported fixture object',exact:true})).toBeVisible();
 await expect(edited).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(edited).toBeVisible();
});
