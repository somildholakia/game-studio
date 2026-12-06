import {expect,it} from 'vitest';
import {frameEditorBounds} from './editorFraming';

it('centers on distant bounds and increases the fit for a narrow viewport',()=>{
 const wide=frameEditorBounds([796,10,-1802],[804,14,-1798],.8,1.8,1000)!;
 const narrow=frameEditorBounds([796,10,-1802],[804,14,-1798],.8,.6,1000)!;
 expect(wide.target).toEqual([800,12,-1800]);
 expect(narrow.target).toEqual(wide.target);expect(narrow.distance).toBeGreaterThan(wide.distance);
 expect(narrow.farPlane).toBe(1000);
});
it('sets sensible tiny-object distance and a bounded far plane for large objects',()=>{
 const tiny=frameEditorBounds([0,0,0],[0,0,0],.8,1,1000)!;expect(tiny.distance).toBe(1.5);
 const large=frameEditorBounds([-1000,-1000,-1000],[1000,1000,1000],.8,1,1000)!;
 expect(large.farPlane).toBeGreaterThan(large.distance+1000);
 expect(frameEditorBounds([0,0,0],[1e8,1e8,1e8],.8,1,1000)).toBeNull();
 expect(frameEditorBounds([0,0,0],[1,1,1],.8,0,1000)).toBeNull();
 expect(frameEditorBounds([1,0,0],[0,1,1],.8,1,1000)).toBeNull();
});
