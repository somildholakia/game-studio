import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {treasureTemplate} from '../src/core/templates';
import type {Project} from '../src/core/project';
import type {Rule} from '../src/runtime/rules';

test('move an event rule directly and change the order of real gameplay outcomes',async({page})=>{
 const award:Rule={id:'award',event:'start',minScore:0,condition:{key:'ready',comparison:'eq',value:1},action:{kind:'score',amount:7}};
 const filler:Rule={id:'later',event:'collect',minScore:0,once:true,action:{kind:'message',text:'Found it'}};
 const setup:Rule={id:'setup',event:'start',minScore:0,action:{kind:'counter',key:'ready',mode:'set',amount:1}};
 const fixture={...treasureTemplate(),logic:{autoWin:true,rules:[award,filler,setup]}};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'rule-order.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const assertScore=async(score:number)=>{
  await play.click();await expect(page.locator('.game-hud')).toContainText('Score: '+score);await stop.click();
 };
 const panel=page.getByRole('group',{name:'Gameplay Studio · Events',exact:true});
 const control=panel.getByText('Move a rule to a position',{exact:true});
 await control.focus({timeout:5000});await page.keyboard.press('Enter');
 const rule=panel.getByRole('combobox',{name:'Rule to move',exact:true}),position=panel.getByRole('combobox',{name:'New rule position',exact:true});
 const move=panel.getByRole('button',{name:'Move rule',exact:true});
 await assertScore(0);
 await rule.selectOption('setup');
 await position.selectOption('3');
 await expect(move).toBeDisabled();
 await position.selectOption('1');
 await move.focus();await page.keyboard.press('Enter');
 await expect(position).toBeFocused();
 await assertScore(7);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await assertScore(0);
 await page.getByRole('button',{name:'Redo',exact:true}).click();await assertScore(7);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await assertScore(7);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved:Project=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(saved.logic?.rules).toEqual([setup,award,filler]);
});
