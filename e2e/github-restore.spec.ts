import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('inspect a historical Git project, restore locally, and save to the current branch only after re-inspection',async({page})=>{
 const historical={version:1,name:'Historical game',entities:[]},latest={version:1,name:'Current remote',entities:[]};
 const actions:{action:string;branch:string;expectedSha?:string;project?:string}[]=[];const old='a'.repeat(40),current='b'.repeat(40);
 await page.route('**/api/github/project',async route=>{
  const {action,branch,expectedSha,project}=route.request().postDataJSON();actions.push({action,branch,expectedSha,project});
  const data=action==='inspect'?{exists:true,sha:branch===old?old:current,project:JSON.stringify(branch===old?historical:latest)}:{sha:'c'.repeat(40),commit:'d'.repeat(40)};
  await route.fulfill({json:data});
 });
 await page.goto('/?advanced');const panel=page.getByRole('group',{name:'GitHub · Project version control'});
 await panel.getByText('Connect a repository',{exact:true}).click();await panel.getByLabel('Repository (owner/repo)').fill('example/game');await panel.getByLabel('GitHub token').fill('synthetic-test-token');
 await panel.getByLabel('Historical commit SHA').fill(old);await panel.getByRole('button',{name:'Inspect historical revision'}).click();
 await expect(panel.getByText(/Validated revision/)).toContainText('Historical game');
 const downloadButton=panel.getByRole('button',{name:'Download historical project',exact:true});
 await expect(downloadButton).toBeVisible();
 const workspace=async()=>{
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return readFile((await (await event).path())!,'utf8');
 };
 const before=await workspace(),undo=page.getByRole('button',{name:'Undo',exact:true});
 await expect(undo).toBeDisabled();
 const save=page.waitForEvent('download');await downloadButton.focus();await page.keyboard.press('Enter');
 const file=await save;expect(file.suggestedFilename()).toBe('github-revision-'+old.slice(0,12)+'.game-studio.json');
 const downloaded=await readFile((await file.path())!,'utf8');
 expect(JSON.parse(downloaded)).toMatchObject(historical);
 expect(downloaded).not.toContain('synthetic-test-token');
 expect(await workspace()).toBe(before);expect(actions.map(r=>r.action)).toEqual(['inspect']);
 await expect(undo).toBeDisabled();
 page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Open historical project'}).click();await expect(page.locator('header')).toContainText('Historical game');
 await expect(panel.getByRole('button',{name:'Commit current project'})).toBeDisabled();
 await panel.getByRole('button',{name:'Inspect remote project'}).click();await expect(panel.getByRole('button',{name:'Commit current project'})).toBeEnabled();
 page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Commit current project'}).click();await expect(panel.getByRole('status')).toContainText('Committed:');
 expect(actions.map(a=>[a.action,a.branch])).toEqual([['inspect',old],['inspect','main'],['save','main']]);expect(actions[2].expectedSha).toBe(current);expect(JSON.parse(actions[2].project!).name).toBe('Historical game');
});

test('cancel a stalled GitHub read with keyboard and ignore its late response',async({page})=>{
 const old='a'.repeat(40),current='b'.repeat(40);
 const calls:{action:string;branch:string}[]=[];
 let signalEntry!:()=>void,release!:()=>void,signalFinished!:()=>void;
 let entered=new Promise<void>(resolve=>{signalEntry=resolve;});
 let released=new Promise<void>(resolve=>{release=resolve;});
 let finished=new Promise<void>(resolve=>{signalFinished=resolve;});
 let stall=true;
 await page.route('**/api/github/project',async route=>{
  const {action,branch}=route.request().postDataJSON();calls.push({action,branch});
  const late=stall,completed=signalFinished;
  if(late){signalEntry();await released;}
  await route.fulfill({json:{exists:true,sha:branch===old?old:current,project:JSON.stringify({
   version:1,name:late?'Late ignored project':'Reviewed replacement',entities:[]
  })}}).catch(error=>{if(!late)throw error;}).finally(()=>{if(late)completed();});
 });
 await page.goto('/?advanced');const panel=page.getByRole('group',{name:'GitHub · Project version control'});
 await panel.getByText('Connect a repository',{exact:true}).click();
 await panel.getByLabel('Repository (owner/repo)').fill('example/game');
 await panel.getByLabel('GitHub token').fill('synthetic-test-token');
 const cancel=panel.getByRole('button',{name:'Cancel GitHub inspection',exact:true});
 const inspect=panel.getByRole('button',{name:'Inspect remote project',exact:true});
 const commit=panel.getByRole('button',{name:'Commit current project',exact:true});
 try{
 await inspect.click();await entered;
 await expect(cancel).toBeFocused();await page.keyboard.press('Enter');
 await expect(inspect).toBeFocused();await expect(commit).toBeDisabled();
 await expect(panel.getByText('GitHub inspection cancelled.',{exact:true})).toBeVisible();
 release();await finished;
 await expect(panel.getByRole('button',{name:'Open remote project',exact:true})).toHaveCount(0);

 const history=panel.getByRole('button',{name:'Inspect historical revision',exact:true});
 await panel.getByLabel('Historical commit SHA').fill(old);
 entered=new Promise<void>(resolve=>{signalEntry=resolve;});
 released=new Promise<void>(resolve=>{release=resolve;});
 finished=new Promise<void>(resolve=>{signalFinished=resolve;});
 await history.click();await entered;
 await expect(cancel).toBeFocused();await page.keyboard.press('Enter');
 await expect(history).toBeFocused();
 stall=false;await page.keyboard.press('Enter');
 await expect(panel.getByText(/Validated revision/)).toContainText('Reviewed replacement');
 release();await finished;
 await expect(panel.getByText(/Validated revision/)).not.toContainText('Late ignored project');
 await expect(panel.getByRole('button',{name:'Download historical project',exact:true})).toBeEnabled();
 await expect(page.locator('header')).not.toContainText('Reviewed replacement');
 expect(calls).toEqual([{action:'inspect',branch:'main'},{action:'inspect',branch:old},{action:'inspect',branch:old}]);
 }finally{release();}
});
