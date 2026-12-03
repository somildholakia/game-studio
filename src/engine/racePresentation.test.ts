import {describe,it,expect} from 'vitest';
import {createRacePresentation} from './racePresentation';

describe('shared race presentation',()=>{
 it('interpolates only between authoritative positions and holds when packets stop',()=>{
  const view=createRacePresentation();
  view.receive({tick:20,respawns:0,position:[1,2,3]},1000);
  expect(view.at(1000)).toEqual([1,2,3]);
  const next:[number,number,number]=[3,4,1];
  view.receive({tick:26,respawns:0,position:next},1100);
  expect(view.at(1100)).toEqual([1,2,3]);
  expect(view.at(1150)).toEqual([2,3,2]);
  expect(view.at(1200)).toEqual([3,4,1]);
  expect(view.at(3000)).toEqual([3,4,1]);
  expect(next).toEqual([3,4,1]);
 });

 it('retargets from what was already drawn, without restarting an identical tick',()=>{
  const view=createRacePresentation();
  view.receive({tick:1,respawns:0,position:[0,0,0]},0);
  view.receive({tick:7,respawns:0,position:[2,0,0]},100);
  view.receive({tick:7,respawns:0,position:[2,0,0]},140);
  expect(view.at(150)).toEqual([1,0,0]);
  view.receive({tick:13,respawns:0,position:[3,0,0]},150);
  expect(view.at(150)).toEqual([1,0,0]);
  expect(view.at(200)).toEqual([2,0,0]);
  expect(view.at(250)).toEqual([3,0,0]);
 });

 it('bounds display delay and snaps on a respawn, large gap, reset or reduced motion',()=>{
  const view=createRacePresentation();
  view.receive({tick:1,respawns:0,position:[0,0,0]},0);
  view.receive({tick:17,respawns:0,position:[4,0,0]},100);
  expect(view.at(249)[0]).toBeLessThan(4);
  expect(view.at(250)).toEqual([4,0,0]);
  view.receive({tick:23,respawns:1,position:[0,1,0]},260);
  expect(view.at(260)).toEqual([0,1,0]);
  view.receive({tick:54,respawns:1,position:[2,1,0]},1000);
  expect(view.at(1000)).toEqual([2,1,0]);
  view.receive({tick:60,respawns:1,position:[12,1,0]},1100);
  expect(view.at(1100)).toEqual([12,1,0]);
  view.receive({tick:66,respawns:1,position:[11,1,0]},1200,true);
  expect(view.at(1200)).toEqual([11,1,0]);
  view.reset();
  view.receive({tick:72,respawns:1,position:[9,1,0]},1300);
  expect(view.at(1300)).toEqual([9,1,0]);
 });
});
