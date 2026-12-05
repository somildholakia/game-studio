import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {defaultRig,type JointPose} from '../src/core/characterRig';
import {entity,type Project} from '../src/core/project';

test('mirror the current character pose and capture it only when requested',async({page})=>{
 const original:JointPose={head:10,leftShoulder:35,rightShoulder:-8,leftElbow:-50,rightElbow:-22,leftHip:12,rightHip:-15,leftKnee:5,rightKnee:30};
 const mirrored:JointPose={head:10,leftShoulder:-8,rightShoulder:35,leftElbow:-22,rightElbow:-50,leftHip:-15,rightHip:12,leftKnee:30,rightKnee:5};
 const clip={loop:false,keys:[{time:0,pose:original}]};
 const character={...entity('character'),name:'Mirror rehearsal',rig:{...defaultRig,pose:original,clip}};
 const fixture:Project={version:1,name:'Mirror authoring fixture',entities:[character]};
 await page.goto('/');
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
