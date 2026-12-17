import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {entity,type Project,type Vec3} from '../src/core/project';
import {instantiatePrefab,type Prefab} from '../src/core/prefabs';
import {treasureTemplate} from '../src/core/templates';
import {capture} from '../src/core/animation';

test('copy a decorated linked object into the chosen same-name level without changing either level’s logic',async({page})=>{
 const sourceBase={...entity('box'),name:'Signal lamp',color:'#d0932b'};
 const prefab:Prefab={id:'lamp',name:'Lamp',source:sourceBase};
 const placed={...instantiatePrefab(prefab,true),name:'Signal lamp',position:[2,1,-3] as Vec3};
 const first=capture(placed,0),animation=capture({...placed,position:[5,2,-3],animation:first},2);
 const source={...placed,animation};
 const a=treasureTemplate(),b=treasureTemplate(),c=treasureTemplate();
 const fixture:Project={...a,sceneId:'main',sceneName:'Source',entities:[...a.entities,source],prefabs:[prefab],
  levels:[{id:'other',name:'Depot',entities:b.entities},{id:'target',name:'Depot',entities:c.entities,logic:{autoWin:true,rules:[{id:'welcome',event:'start',minScore:0,action:{kind:'score',amount:5}}]}}],
  sceneOrder:['main','other','target']};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'decoration.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:'Signal lamp',exact:true}).click();
 await page.getByText('Copy decoration to another level',{exact:true}).click();
 const target=page.getByRole('combobox',{name:'Decoration destination',exact:true});
 const copy=page.getByRole('button',{name:'Copy decoration',exact:true});
 await expect(target.locator('option')).toHaveText(['Choose a level','Depot · level 2','Depot · level 3']);
 await target.selectOption('target');await copy.focus();await page.keyboard.press('Enter');
 await expect(target).toBeFocused();await expect(copy).toBeDisabled();
 await expect(page.getByText('Copied Signal lamp into Depot.',{exact:true})).toBeVisible();
 const data=async():Promise<Project>=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 };
 const saved=await data();
 const later=saved.levels?.find(level=>level.id==='target');
 expect(saved.sceneId).toBe('main');expect(saved.entities).toEqual(fixture.entities);
 expect(saved.prefabs).toEqual([prefab]);
 expect(saved.levels?.find(level=>level.id==='other')?.entities).toEqual(b.entities);
 expect(later?.logic).toEqual(fixture.levels?.[1].logic);
 const newObject=later!.entities.at(-1)!;
 expect(newObject.id).not.toBe(source.id);
 expect(newObject).toEqual({...source,id:newObject.id});
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await data()).levels?.find(level=>level.id==='target')?.entities).toEqual(c.entities);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await page.getByRole('button',{name:'Edit level 3',exact:true}).click();
 await page.getByRole('button',{name:'Signal lamp',exact:true}).click();
 await expect(page.getByRole('group',{name:'Animation Studio · Transform timeline',exact:true}).getByRole('slider')).toHaveAttribute('max','2');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Score: 5');
});
