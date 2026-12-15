import {expect,it} from 'vitest';
import {linkExistingPrefab,type Prefab} from './prefabs';
import {entity,type Project} from './project';

it('links only a compatible unlinked object in the current level and preserves its authored gameplay',()=>{
 const source={...entity('box'),id:'prefab-source',color:'#123456',role:'decoration' as const};
 const current={...entity('box'),id:'current',color:'#654321',role:'collectible' as const};
 const wrong=entity('sphere');
 const prefab:Prefab={id:'example',name:'Example',source};
 const fixture:Project={version:1,name:'Link',entities:[current,wrong],prefabs:[prefab],levels:[{id:'other',name:'Other',entities:[{...current,id:'inactive'}]}]};
 const next=linkExistingPrefab(fixture,prefab.id,current.id);
 expect(next.entities[0]).toMatchObject({...current,color:source.color,prefabId:prefab.id});
 expect(next.levels?.[0].entities[0]).toMatchObject({color:current.color});
 expect(next.prefabs?.[0].source).toMatchObject(source);
 for(const id of [wrong.id,'inactive','missing'])expect(()=>linkExistingPrefab(fixture,prefab.id,id)).toThrow('compatible');
 expect(()=>linkExistingPrefab(next,prefab.id,current.id)).toThrow('Detach');
 expect(fixture.entities[0]).toBe(current);
});
