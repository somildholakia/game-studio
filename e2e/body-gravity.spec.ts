import {expect,test} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {treasureTemplate} from '../src/core/templates';
import {entity,type Project} from '../src/core/project';
import {defaultBody} from '../src/runtime/bodies';

test('author zero gravity for one prop and keep it above the route in an offline game',async({page},testInfo)=>{
 const [ground,originalPlayer,,,originalGoal]=treasureTemplate().entities;
 const player={...originalPlayer,position:[0,.6,-4] as [number,number,number]};
 const goal={...originalGoal,position:[0,.6,2] as [number,number,number]};
 const blocker={...entity('box'),name:'Hover prop',role:'dynamic' as const,position:[0,5,0] as [number,number,number],scale:[2,1,1] as [number,number,number],body:{...defaultBody,mass:100,friction:20,restitution:0}};
 const fixture:Project={version:1,name:'Hover route',entities:[ground,player,blocker,goal],logic:{autoWin:true,rules:[
  {id:'t1',event:'second',timing:{start:1,repeat:0},minScore:0,action:{kind:'message',text:'Ready to cross'}},
  {id:'t4',event:'second',timing:{start:4,repeat:0},minScore:0,action:{kind:'message',text:'Path blocked'}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'gravity.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Hover prop dynamic',exact:true});await object.click();
 const gravity=page.getByRole('spinbutton',{name:'Body gravity multiplier',exact:true});
 await expect(gravity).toHaveValue('1');
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 await play.click();
 const cross=async(hudSelector:string,label:string)=>{
  const hud=page.locator(hudSelector);
  await expect(hud).toContainText('Ready to cross',{timeout:15000});
  await page.keyboard.down('w');
  try{await expect(hud).toContainText(label,{timeout:15000});}finally{await page.keyboard.up('w');}
 };
 await cross('.game-hud','Path blocked');
 await expect(page.locator('.game-hud')).not.toContainText('Level complete!');
 await stop.click();
 await gravity.fill('0');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(gravity).toHaveValue('1');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(gravity).toHaveValue('0');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(gravity).toHaveValue('0');await play.click();
 await cross('.game-hud','Level complete!');await stop.click();
 const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const project:Project=JSON.parse(await readFile((await (await saved).path())!,'utf8'));
 expect(project.entities.find(e=>e.id===blocker.id)).toEqual({...blocker,body:{...blocker.body,gravityScale:0}});
 const html=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('hover.html');await copyFile((await (await html).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await cross('#hud','Level complete!');
});

test('reuse only body translation and contacts without importing a donor hinge',async({page},testInfo)=>{
 const [ground,originalPlayer,,,originalGoal]=treasureTemplate().entities;
 const player={...originalPlayer,position:[0,.6,-4] as [number,number,number]};
 const goal={...originalGoal,position:[0,.6,2] as [number,number,number]};
 const target={...entity('box'),name:'Route prop',role:'dynamic' as const,position:[0,5,0] as [number,number,number],scale:[2,1,1] as [number,number,number],body:{...defaultBody,mass:100,friction:20,restitution:0}};
 const donor={...entity('box'),name:'Hinged sample',role:'dynamic' as const,position:[7,6,4] as [number,number,number],
  body:{...target.body,gravityScale:0,angular:{velocity:[0,0,0] as [number,number,number],damping:.5,pin:[0,0,0] as [number,number,number],hingeAxis:1 as const}}};
 const fixture:Project={version:1,name:'Scoped dynamic route',entities:[ground,player,target,goal,donor],logic:{autoWin:true,rules:[
  {id:'ready',event:'second',timing:{start:1,repeat:0},minScore:0,action:{kind:'message',text:'Ready to cross'}},
  {id:'wait',event:'second',timing:{start:4,repeat:0},minScore:0,action:{kind:'message',text:'Path blocked'}}
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'scoped-body.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Route prop dynamic',exact:true});await object.click();
 const panel=page.getByRole('group',{name:'Dynamic body',exact:true});
 const gravity=panel.getByRole('spinbutton',{name:'Body gravity multiplier',exact:true});
 const angular=panel.getByRole('checkbox',{name:'Enable angular dynamics',exact:true});
 const scope=panel.getByRole('combobox',{name:'Body copy scope',exact:true});
 const apply=panel.getByRole('button',{name:'Apply copied body settings',exact:true});
 const play=page.getByRole('button',{name:'▶ Play',exact:true}),stop=page.getByRole('button',{name:'■ Stop',exact:true});
 const undo=page.getByRole('button',{name:'Undo',exact:true}),redo=page.getByRole('button',{name:'Redo',exact:true});
 async function cross(hudSelector:string,message:string){
  const hud=page.locator(hudSelector);await expect(hud).toContainText('Ready to cross',{timeout:15000});
  await page.keyboard.down('w');
  try{await expect(hud).toContainText(message,{timeout:15000});}finally{await page.keyboard.up('w');}
 }
 await play.click();await cross('.game-hud','Path blocked');await stop.click();
 await panel.getByRole('combobox',{name:'Copy body settings from',exact:true}).selectOption(donor.id);
 await scope.selectOption('angular');await apply.click();
 await expect(angular).toBeChecked();await expect(gravity).toHaveValue('1');
 await expect(panel.getByRole('combobox',{name:'Joint type',exact:true})).toHaveValue('1');
 await undo.click();await expect(angular).not.toBeChecked();
 await scope.selectOption('translation');await apply.focus();await page.keyboard.press('Enter');
 await expect(apply).toBeFocused();await expect(apply).toBeDisabled();await expect(angular).not.toBeChecked();await expect(gravity).toHaveValue('0');
 await page.keyboard.press('Space');await undo.click();await expect(gravity).toHaveValue('1');
 await redo.click();await expect(gravity).toHaveValue('0');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(gravity).toHaveValue('0');
 await play.click();await cross('.game-hud','Level complete!');await stop.click();
 const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const project:Project=JSON.parse(await readFile((await (await saved).path())!,'utf8'));
 expect(project.entities).toEqual([ground,player,{...target,body:{...target.body,gravityScale:0}},goal,donor]);
 const html=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('scoped-body.html');await copyFile((await (await html).path())!,path);
 await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await cross('#hud','Level complete!');
});

test('reset one dynamic body in a single keyboard edit without changing its geometry or neighbor',async({page})=>{
 const body={...defaultBody,mass:15,friction:7,restitution:.5,gravityScale:.3,
  velocity:[1,0,2] as [number,number,number],
  angular:{velocity:[0,.4,0] as [number,number,number],damping:.7,pin:[2,3,4] as [number,number,number],hingeAxis:1 as const,
   limits:{minDegrees:-45,maxDegrees:80},motor:{targetDegrees:28,maxSpeed:3,maxTorque:14}}};
 const target={...entity('box'),name:'Reset test body',role:'dynamic' as const,position:[2,3,4] as [number,number,number],
  rotation:[0,1,0] as [number,number,number],scale:[2,1,1] as [number,number,number],body};
 const neighbor={...entity('sphere'),name:'Neighbor body',role:'dynamic' as const,body:{...defaultBody,mass:3}};
 const fixture:Project={version:1,name:'Reset body fixture',entities:[target,neighbor]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'body-reset.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:'Reset test body dynamic',exact:true});
 await object.click();
 const panel=page.getByRole('group',{name:'Dynamic body',exact:true});
 const reset=panel.getByRole('button',{name:'Reset body settings',exact:true});
 const mass=panel.getByLabel('Mass',{exact:true});
 const angular=panel.getByLabel('Enable angular dynamics',{exact:true});
 const snapshot=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8')) as Project;
 };
 await expect(mass).toHaveValue('15');await expect(angular).toBeChecked();
 await reset.focus();await page.keyboard.press('Enter');
 await expect(reset).toBeFocused();await expect(reset).toBeDisabled();
 await expect(mass).toHaveValue('1');await expect(angular).not.toBeChecked();
 await page.keyboard.press('Space');
 expect((await snapshot()).entities).toEqual([{...target,body:defaultBody},neighbor]);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(mass).toHaveValue('15');await expect(angular).toBeChecked();
 expect((await snapshot()).entities).toEqual(fixture.entities);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 await expect(reset).toBeDisabled();
 expect((await snapshot()).entities).toEqual([{...target,body:defaultBody},neighbor]);
});
