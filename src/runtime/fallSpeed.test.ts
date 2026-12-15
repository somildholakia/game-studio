import {expect,it} from 'vitest';
import {defaults,readPhysics} from './physicsSettings';
import {begin,step} from './simulation';
import {entity,parseProject,type Project} from '../core/project';

it('caps downward player velocity but leaves upward velocity and old projects unchanged',()=>{
 const base:Project={version:1,name:'Fall speed',entities:[{...entity('box'),role:'player',position:[0,14,0]}]};
 const capped={...base,physics:{...defaults,maxFallSpeed:2}};
 let a=begin(base),b=begin(capped);
 for(let i=0;i<20;i++){a=step(base,a,{x:0,z:0},.05);b=step(capped,b,{x:0,z:0},.05);}
 expect(b.velocityY).toBe(-2);expect(a.velocityY).toBeLessThan(-2);
 expect(b.position[1]).toBeGreaterThan(a.position[1]);
 const up={...begin(base),velocityY:7};
 expect(step(capped,up,{x:0,z:0},.05).velocityY).toBe(step(base,up,{x:0,z:0},.05).velocityY);
 expect(parseProject(JSON.stringify(capped)).physics?.maxFallSpeed).toBe(2);
 expect(readPhysics({...defaults,maxFallSpeed:0})).toEqual(defaults);
 for(const maxFallSpeed of [-1,.1,101,Infinity,'2'])expect(()=>readPhysics({...defaults,maxFallSpeed})).toThrow('maxFallSpeed');
});
