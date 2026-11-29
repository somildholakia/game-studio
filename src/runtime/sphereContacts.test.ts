import {it,expect} from 'vitest';
import {spherePenetration,sweepSphereAxis,sphereContactNormal} from './sphereContacts';
it('does not confuse overlapping diagonal AABBs with sphere contact',()=>{
 expect(spherePenetration([0,0,0],[1.2,1.2,0],1.5)).toBeNull();
 expect(sweepSphereAxis([0,1.2,1.2],[2,0,0],1.5,0,4)).toEqual({position:4,hit:false});
});
it('computes the actual swept contact and radial normal',()=>{
 const result=sweepSphereAxis([-2,.9,0],[0,0,0],1.5,0,3);expect(result.hit).toBe(true);expect(result.position).toBeCloseTo(-1.2);
 expect(sphereContactNormal([result.position,.9,0],[0,0,0])).toEqual([expect.closeTo(-.8),expect.closeTo(.6),0]);
 const reverse=sweepSphereAxis([2,.9,0],[0,0,0],1.5,0,-3);expect(reverse.position).toBeCloseTo(1.2);
});
it('returns finite overlap depth and deterministic direction for coincident centers',()=>{
 expect(spherePenetration([0,0,0],[0,0,0],1.5)).toEqual({normal:[-1,0,0],depth:1.5});
 expect(spherePenetration([0,0,0],[1,0,0],1.5)?.depth).toBeCloseTo(.5);
});
