import {expect,it} from 'vitest';
import {entity,initialProject} from './project';
import {duplicatePrefab,type Prefab} from './prefabs';

it('copies the exact asset source without retaining mutable references or changing the scene',()=>{
 const source=entity('box');
 const prefab:Prefab={id:'original',name:'X'.repeat(200),source};
 const project={...initialProject(),prefabs:[prefab]};
 const next=duplicatePrefab(project,prefab.id);
 expect(next.entities).toBe(project.entities);
 expect(next.prefabs[0]).toBe(prefab);
 expect(next.prefabs[1].id).not.toBe(prefab.id);
 expect(next.prefabs[1].name).toBe('X'.repeat(193)+' (copy)');
 expect(next.prefabs[1].source).toEqual(source);
 expect(next.prefabs[1].source.position).not.toBe(source.position);
 expect(project.prefabs).toEqual([prefab]);
});

it('rejects an unknown prefab or a full library without modifying the input',()=>{
 const original={id:'0',name:'original',source:entity('box')};
 const project={...initialProject(),prefabs:Array.from({length:1000},(_,i)=>({...original,id:String(i)}))};
 expect(()=>duplicatePrefab(project,'unknown')).toThrow('Prefab not found');
 expect(()=>duplicatePrefab(project,'0')).toThrow('Prefab limit reached');
 expect(project.prefabs).toHaveLength(1000);
});
