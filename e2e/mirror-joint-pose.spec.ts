import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultRig,neutralPose,type JointPose} from '../src/core/characterRig';
import {entity,type Project} from '../src/core/project';

test('mirror the current character pose and capture it only when requested',async({page})=>{
 const original:JointPose={head:10,leftShoulder:35,rightShoulder:-8,leftElbow:-50,rightElbow:-22,leftHip:12,rightHip:-15,leftKnee:5,rightKnee:30};
 const mirrored:JointPose={head:10,leftShoulder:-8,rightShoulder:35,leftElbow:-22,rightElbow:-50,leftHip:-15,rightHip:12,leftKnee:30,rightKnee:5};
 const clip={loop:false,keys:[{time:0,pose:original}]};
 const character={...entity('character'),name:'Mirror rehearsal',rig:{...defaultRig,pose:original,clip}};
 const fixture:Project={version:1,name:'Mirror authoring fixture',entities:[character]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'mirror-pose.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:character.name,exact:true});await object.click();
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints',exact:true});
 const mirror=rig.getByRole('button',{name:'Mirror current pose',exact:true});
 await mirror.focus({timeout:5000});await page.keyboard.press('Enter');
 await expect(mirror).toBeFocused();
 const left=rig.getByRole('slider',{name:/^leftShoulder/});
 const head=rig.getByRole('slider',{name:/^head ·/});
 await expect(left).toHaveValue('-8');await expect(head).toHaveValue('10');
 const exportProject=async():Promise<Project>=>{
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await download).path())!,'utf8'));
 };
 expect((await exportProject()).entities[0].rig).toEqual({...character.rig,pose:mirrored});
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(left).toHaveValue('35');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(left).toHaveValue('-8');
 await rig.getByRole('button',{name:'Capture joint pose',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await object.click();await expect(left).toHaveValue('-8');
 expect((await exportProject()).entities[0].rig).toEqual({...character.rig,pose:mirrored,clip:{...clip,keys:[...clip.keys,{time:1,pose:mirrored}]}});
});

test('mirror all saved primary keys as one edit without changing base pose or secondary blend',async({page})=>{
 const base={...neutralPose,head:12,leftElbow:44,rightElbow:-8};
 const first={...neutralPose,head:6,leftShoulder:60,rightShoulder:13};
 const second={...neutralPose,head:14,leftShoulder:35,rightShoulder:-23};
 const clip={loop:true,keys:[{time:0,pose:first},{time:2.5,pose:second}]};
 const blend={weight:.25,speed:1,clip:{loop:false,keys:[{time:0,pose:base},{time:1,pose:first}]}};
 const model={...entity('character'),name:'Gesture rehearsal',rig:{...defaultRig,pose:base,clip,blend}};
 const fixture:Project={version:1,name:'Mirror key authoring',entities:[model]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'joint-keys.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const object=page.getByRole('button',{name:model.name,exact:true});await object.click();
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints',exact:true});
 const panel=rig.getByRole('group',{name:'Joint animation timeline',exact:true});
 const mirror=panel.getByRole('button',{name:'Mirror joint animation',exact:true});
 const exportRig=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  const saved:Project=JSON.parse(await readFile((await (await pending).path())!,'utf8'));
  return saved.entities[0].rig;
 };
 await mirror.focus();await page.keyboard.press('Enter');await expect(mirror).toBeFocused();
 const expected={...model.rig,clip:{...clip,keys:[
  {time:0,pose:{...first,leftShoulder:13,rightShoulder:60}},
  {time:2.5,pose:{...second,leftShoulder:-23,rightShoulder:35}},
 ]}};
 expect(await exportRig()).toEqual(expected);
 await page.getByRole('button',{name:'Undo',exact:true}).click();expect(await exportRig()).toEqual(model.rig);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await object.click();
 expect(await exportRig()).toEqual(expected);
 await panel.getByRole('button',{name:'Load joints',exact:true}).last().click();
 await expect(rig.getByRole('slider',{name:/^rightShoulder/})).toHaveValue('35');
 await expect(rig.getByRole('slider',{name:/^head ·/})).toHaveValue('14');
});

test('reverse a decorative joint clip in the viewport and export without changing its base pose or blend',async({page})=>{
 const base={...neutralPose,head:10,leftElbow:35};
 const first={...neutralPose,leftShoulder:65,rightShoulder:10};
 const middle={...neutralPose,leftShoulder:20,rightShoulder:-30};
 const last={...neutralPose,leftShoulder:-50,rightShoulder:75};
 const clip={loop:false,keys:[{time:0,pose:first},{time:.25,pose:middle},{time:2,pose:last}]};
 const blend={weight:.2,speed:1,clip:{loop:false,keys:[{time:0,pose:base}]}};
 const character={...entity('character'),name:'Reversible gesture',rig:{...defaultRig,pose:base,clip,blend}};
 const fixture:Project={version:1,name:'Reverse gesture',entities:[character]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'reverse-gesture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const model=page.getByRole('button',{name:character.name,exact:true}); await model.click();
 const panel=page.getByRole('group',{name:'Joint animation timeline',exact:true});
 const slider=panel.getByRole('slider',{name:'Joint preview',exact:true});
 const reverse=panel.getByRole('button',{name:'Reverse joint animation',exact:true});
 const canvas=page.getByLabel('3D game viewport',{exact:true});
 const frame=async()=>(await canvas.screenshot()).toString('base64');
 await slider.fill('2');
 const originalEnd=await frame();
 await slider.fill('0');
 await expect.poll(frame).not.toBe(originalEnd);
 await reverse.focus();await page.keyboard.press('Enter');
 await expect(reverse).toBeFocused();
 await panel.getByRole('button',{name:'Preview joints',exact:true}).click();
 await expect.poll(frame).toBe(originalEnd);
 const exportRig=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return (JSON.parse(await readFile((await (await pending).path())!,'utf8')) as Project).entities[0].rig;
 };
 const expected={...character.rig,clip:{loop:false,keys:[{time:0,pose:last},{time:1.75,pose:middle},{time:2,pose:first}]}};
 expect(await exportRig()).toEqual(expected);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect(await exportRig()).toEqual(character.rig);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await model.click();
 expect(await exportRig()).toEqual(expected);
});
