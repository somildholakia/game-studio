import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,parseProject,type Project} from '../src/core/project';

test('rename a counter with all active-level writers, conditions and gates',async({page},info)=>{
 const player={...entity('box'),role:'player' as const,position:[-3,.75,0] as [number,number,number]};
 const goal={...entity('box'),role:'goal' as const,position:[3,.75,0] as [number,number,number]};
 const gate={...entity('box'),name:'Permit barrier',role:'solid' as const,position:[0,1,0] as [number,number,number],scale:[.6,2,3] as [number,number,number],gate:{key:'permit',comparison:'eq' as const,value:2}};
 const fixture:Project={version:1,name:'Rename a permit',sceneId:'main',sceneName:'Market',entities:[player,goal,gate],logic:{autoWin:true,rules:[
  {id:'writer',event:'start',minScore:0,action:{kind:'counter',key:'permit',mode:'set',amount:2}},
  {id:'reader',event:'start',minScore:0,condition:{key:'permit',comparison:'eq',value:2},action:{kind:'score',amount:31}},
  {id:'existing',event:'start',minScore:0,condition:{key:'reserved',comparison:'gte',value:1},action:{kind:'score',amount:90}},
 ]},levels:[{id:'other',name:'Other market',entities:[{...player,id:'other-player'},{...goal,id:'other-goal'},{...gate,id:'other-gate'}]}],sceneOrder:['main','other']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'rename-counter.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(fixture.name);
 const studio=page.getByRole('group',{name:'Gameplay Studio · Events',exact:true});
 await studio.getByText('Rename a counter in this level',{exact:true}).click();
 const source=studio.getByRole('combobox',{name:'Counter to rename',exact:true}),name=studio.getByLabel('New counter name',{exact:true}),apply=studio.getByRole('button',{name:'Rename counter',exact:true});
 await source.selectOption('permit');
 await name.fill('reserved');await apply.click();
 await expect(studio.getByRole('alert')).toContainText('already used');
 await expect(studio.getByRole('group',{name:'Rule 1',exact:true}).getByLabel('Counter name',{exact:true})).toHaveValue('permit');
 await name.fill('marketPass');await apply.click();
 const condition=studio.getByRole('group',{name:'Rule 2',exact:true}).getByRole('combobox',{name:'Condition counter',exact:true});
 await expect(condition).toHaveValue('marketPass');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(condition).toHaveValue('permit');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(condition).toHaveValue('marketPass');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(condition).toHaveValue('marketPass');
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await json).path())!,'utf8'));
 expect(saved.entities.find(obj=>obj.id===gate.id)?.gate).toEqual({...gate.gate,key:'marketPass'});
 expect(saved.levels).toEqual(JSON.parse(JSON.stringify(parseProject(JSON.stringify(fixture)).levels)));
 expect(saved.logic!.rules).toEqual([
  {...fixture.logic!.rules[0],action:{kind:'counter',key:'marketPass',mode:'set',amount:2}},
  {...fixture.logic!.rules[1],condition:{key:'marketPass',comparison:'eq',value:2}},fixture.logic!.rules[2],
 ]);
 const finish=async(selector:string)=>{
  const hud=page.locator(selector);await expect(hud).toContainText('Score: 31');
  await page.keyboard.down('d');try{await expect(hud).toContainText('Level complete!',{timeout:12000});}finally{await page.keyboard.up('d');}
 };
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await finish('.game-hud');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('renamed-counter.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);await finish('#hud');
});
