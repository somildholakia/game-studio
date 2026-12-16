import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {entity,type Project} from '../src/core/project';

test('locate a zero-state gate in diagnostics and repair it for editor and offline play',async({page},info)=>{
 const barrier={...entity('box'),name:'Market barrier',role:'solid' as const,position:[0,1,0] as [number,number,number],scale:[.6,2,3] as [number,number,number],gate:{key:'missingPermit',comparison:'eq' as const,value:2}};
 const fixture:Project={version:1,name:'Gate diagnostics',entities:[
  {...entity('box'),name:'Player',role:'player',position:[-3,.75,0]},barrier,{...entity('box'),name:'Exit',role:'goal',position:[3,.75,0]},
 ],logic:{autoWin:true,rules:[{id:'permit',event:'start',minScore:0,action:{kind:'counter',mode:'set',key:'permit',amount:2}}]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'gate-diagnostics.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const diagnostics=page.getByRole('group',{name:'Project diagnostics',exact:true});
 const warning=diagnostics.getByRole('listitem').filter({hasText:'Market barrier: no compatible event rule'});
 await expect(warning).toContainText('gate counter "missingPermit"');
 await expect(warning).toContainText('At zero, the gate is closed.');
 const report=page.waitForEvent('download');await diagnostics.getByRole('button',{name:'Download diagnostics JSON'}).click();
 const data=JSON.parse(await readFile((await (await report).path())!,'utf8'));
 expect(data.diagnostics).toContainEqual(expect.objectContaining({entityId:barrier.id,severity:'warning',message:expect.stringContaining('missingPermit')}));
 const inspect=warning.getByRole('button',{name:/Inspect object for Market barrier/});
 await inspect.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Inspector',exact:true})).toBeFocused();
 const panel=page.getByRole('group',{name:'Counter gate',exact:true});
 await panel.getByRole('combobox',{name:'Use a level rule’s counter',exact:true}).selectOption('permit');
 await expect(warning).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(warning).toHaveCount(1);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(warning).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(warning).toHaveCount(0);
 const finish=async(selector:string)=>{
  await page.keyboard.down('d');try{await expect(page.locator(selector)).toContainText('Level complete!',{timeout:12000});}finally{await page.keyboard.up('d');}
 };
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await finish('.game-hud');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=info.outputPath('repaired-gate.html');await copyFile((await (await download).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);await finish('#hud');
});
