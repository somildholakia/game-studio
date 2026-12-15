import {expect,it} from 'vitest';
import {mirrorJointClip,neutralPose,sampleJointClip,type JointClip} from './characterRig';

it('mirrors interpolated limb angles through the primary clip without changing timing or head',()=>{
 const clip:JointClip={loop:true,keys:[
  {time:0,pose:{...neutralPose,head:7,leftShoulder:30,rightShoulder:-5,leftKnee:18,rightKnee:7}},
  {time:.75,pose:{...neutralPose,head:10,leftHip:16,rightHip:12}},
  {time:3,pose:{...neutralPose,head:15,leftShoulder:60,rightShoulder:-30}},
 ]};
 const snapshot=structuredClone(clip),mirrored=mirrorJointClip(clip);
 expect(mirrored.keys.map(k=>k.time)).toEqual([0,.75,3]);expect(mirrored.loop).toBe(true);
 for(const time of [0,.375,.75,1.5,2.9,3,3.5]){
  const before=sampleJointClip(clip,time),after=sampleJointClip(mirrored,time);
  expect(after).toMatchObject({head:before.head,leftShoulder:before.rightShoulder,rightShoulder:before.leftShoulder,leftHip:before.rightHip,rightHip:before.leftHip,leftKnee:before.rightKnee,rightKnee:before.leftKnee});
 }
 expect(clip).toEqual(snapshot);expect(mirrorJointClip(mirrored)).toEqual(clip);
 const symmetric={loop:false,keys:[{time:0,pose:neutralPose}]};
 expect(mirrorJointClip(symmetric)).toBe(symmetric);
});
