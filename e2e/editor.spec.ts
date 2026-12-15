import {test,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {copyFile,readFile} from 'node:fs/promises';
test('author, save, play and export a browser game',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await expect(page.getByRole('button',{name:'Load Treasure Run'})).toBeVisible();
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(page.locator('header')).toContainText('Treasure Run');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Collectibles 0 / 2');
 await expect(page.locator('canvas')).toBeFocused();
 await page.keyboard.down('w');await page.waitForTimeout(250);await page.keyboard.up('w');
 await page.getByRole('button',{name:'■ Stop',exact:true}).focus();
 await page.keyboard.press('Space');
 await expect(page.getByRole('button',{name:'▶ Play',exact:true})).toBeVisible();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await download;const path=testInfo.outputPath('game.html');await copyFile((await file.path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2',{timeout:30000});
 await expect(page.locator('#game')).toBeFocused();
 await page.getByRole('button',{name:'Restart',exact:true}).focus();
 await page.keyboard.press('Space');
 await expect(page.locator('#game')).toBeFocused();
 expect(errors).toEqual([]);
});
test('configure a gameplay rule and see it in play mode',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByRole('button',{name:'+ Add event rule'}).click();
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});await rule.getByLabel('When').selectOption('start');
 await rule.getByLabel('Do').selectOption('message');await rule.getByLabel('Message',{exact:true}).fill('Ready to explore');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await expect(page.getByRole('status')).toContainText('Ready to explore');
});

test('edit topology and capture animation poses',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const model=page.getByRole('group',{name:'Model Studio · Mesh topology',exact:true});const stats=model.getByTestId('mesh-topology-stats');await expect(stats).toContainText('8 vertices · 12 triangles');
 await model.getByRole('button',{name:'Subdivide triangle',exact:true}).click();await expect(stats).toContainText('9 vertices · 14 triangles');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(stats).toContainText('8 vertices · 12 triangles');
 await model.getByRole('button',{name:'Duplicate vertex',exact:true}).click();await expect(stats).toContainText('9 vertices · 12 triangles');
 await model.getByRole('button',{name:'Clean mesh',exact:true}).click();await expect(stats).toContainText('8 vertices · 12 triangles');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(stats).toContainText('9 vertices · 12 triangles');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(stats).toContainText('8 vertices · 12 triangles');
 await page.getByRole('button',{name:'Create animation at 0s'}).click();
 await page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true}).fill('2');
 await page.getByRole('button',{name:'Capture pose'}).click();await expect(page.getByText('1.00s',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Preview pose'}).click();await expect(page.getByRole('button',{name:'Stop preview'})).toBeVisible();
});

test('preview, approve and undo a declarative AI edit',async({page})=>{
 await page.goto('/');
 const ai=page.getByRole('group',{name:'AI Studio · Command preview',exact:true});
 await ai.getByLabel('JSON edit plan').fill(JSON.stringify({version:1,summary:'Add a wall',commands:[{op:'add',kind:'box',ref:'wall',patch:{name:'Draft wall',role:'solid',position:[2,1,0]}},{op:'edit',id:'@wall',patch:{name:'AI test wall'}}]}));
 await ai.getByRole('button',{name:'Validate and preview'}).click();
 await expect(ai.getByText('Add: AI test wall (box)',{exact:true})).toBeVisible();
 const wall=page.getByRole('button',{name:'AI test wall solid',exact:true});
 await expect(wall).toHaveCount(0);
 await ai.getByRole('button',{name:'Apply as one undoable edit'}).click();
 await expect(wall).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(wall).toHaveCount(0);
});

test('generate terrain and edit environment settings',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Meadow Explorer'}).click();
 await page.getByRole('button',{name:'Rolling meadow',exact:true}).click();
 const terrain=page.getByRole('group',{name:'Terrain Studio · Procedural heightfield',exact:true});
 await expect(terrain.getByLabel('Grid resolution')).toHaveValue('32');
 await terrain.getByLabel('Height amplitude').fill('0.8');
 await expect(terrain.getByLabel('Height amplitude')).toHaveValue('0.8');
 const environment=page.getByRole('group',{name:'Environment Studio',exact:true});
 await environment.getByRole('button',{name:'Sunset',exact:true}).click();
 await expect(environment.getByLabel('Enable fog')).toBeChecked();
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 2');
});
test('customize character appearance and preserve the rig on reload',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ character',exact:true}).click();
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints',exact:true});
 await rig.getByLabel('Hair style').selectOption('cap');
 await rig.getByLabel('Automatic walk and jump poses').uncheck();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await page.getByRole('button',{name:'character',exact:true}).click();
 await expect(rig.getByLabel('Hair style')).toHaveValue('cap');
 await expect(rig.getByLabel('Automatic walk and jump poses')).not.toBeChecked();
});

test('create and reorder levels in the authoring workspace',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const levels=page.getByRole('group',{name:'Level Manager',exact:true});
 await levels.getByLabel('Level name').fill('Forest');await levels.getByRole('button',{name:'Add level',exact:true}).click();
 await expect(levels.getByText('2. Forest (editing)',{exact:true})).toBeVisible();
 await levels.getByRole('button',{name:'Move level 2 up',exact:true}).click();
 await expect(levels.getByText('1. Forest (editing)',{exact:true})).toBeVisible();
 await levels.getByRole('button',{name:'Edit level 2',exact:true}).click();
 await expect(page.getByRole('button',{name:'Gem A collectible',exact:true})).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(levels.getByText('1. Forest',{exact:true})).toBeVisible();
});
test('play and export an ordered multi-level campaign',async({page},testInfo)=>{
 const player=(id:string)=>({id,name:'Player',kind:'box',position:[0,1,0],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'});
 const logic={autoWin:false,rules:[{id:'win',event:'start',minScore:0,action:{kind:'win'}}]};
 const fixture={version:1,name:'Campaign test',sceneId:'a',sceneName:'First stage',sceneOrder:['a','b'],entities:[player('p1')],logic,levels:[{id:'b',name:'Second stage',entities:[player('p2')],logic}]};
 await page.goto('/');await page.locator('header input[type=file]').setInputFiles({name:'campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText('Campaign test');
 await page.getByRole('button',{name:'Play campaign',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('First stage');
 await page.getByRole('button',{name:'Next level',exact:true}).click();
 await expect(page.locator('.game-hud')).toContainText('Game complete!');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await download;const path=testInfo.outputPath('campaign.html');await copyFile((await file.path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('First stage');
 await page.getByRole('button',{name:'Next level',exact:true}).click();
 await expect(page.locator('#hud')).toContainText('Second stage');
 const progressDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Save progress',exact:true}).click();const progressFile=await progressDownload;const progressPath=testInfo.outputPath('progress.json');await copyFile((await progressFile.path())!,progressPath);
 await page.reload();await expect(page.locator('#hud')).toContainText('First stage');await page.getByLabel('Load progress').setInputFiles(progressPath);await expect(page.locator('#hud')).toContainText('Second stage');
 await expect(page.locator('#hud')).toContainText('Game complete!');
});
test('filter workspace and configure a custom HUD',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const navigation=page.getByRole('toolbar',{name:'Workspace sections'});
 await navigation.getByRole('button',{name:'Scene',exact:true}).click();await page.getByLabel('Find scene objects').fill('Gem A');
 await expect(page.getByRole('button',{name:'Gem A collectible',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Gem B collectible',exact:true})).toHaveCount(0);
 await page.getByRole('toolbar',{name:'Inspector sections'}).getByRole('button',{name:'Gameplay',exact:true}).click();
 const ui=page.getByRole('group',{name:'Game UI and camera',exact:true});await ui.getByLabel('HUD title').fill('Quest mode');await ui.getByLabel('Show score').uncheck();await ui.getByLabel('Camera mode').selectOption('overhead');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await expect(page.locator('.game-hud')).toContainText('Quest mode');await expect(page.locator('.game-hud')).not.toContainText('Score:');
});

test('adjust graphics quality and see renderer diagnostics',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByRole('toolbar',{name:'Inspector sections'}).getByRole('button',{name:'World',exact:true}).click();
 const graphics=page.getByRole('group',{name:'Graphics and performance',exact:true});
 await expect(graphics.getByText('Frame rate',{exact:true})).toBeVisible({timeout:15000});
 await graphics.getByRole('slider',{name:/Render resolution/}).fill('0.75');
 await graphics.getByLabel('Enable directional shadows').check();
 await graphics.getByLabel('Shadow resolution').selectOption('512');
 await expect(graphics.getByLabel('Shadow resolution')).toHaveValue('512');
 await graphics.getByLabel('Enable directional shadows').uncheck();
 await expect(page.locator('footer')).toContainText('Saved on this device');
 expect(errors).toEqual([]);
});

test('extrude a mesh and undo the edit',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const model=page.getByRole('group',{name:'Model Studio · Mesh topology',exact:true});
 await model.getByRole('button',{name:'Extrude triangle',exact:true}).click();
 await expect(model.getByTestId('mesh-topology-stats')).toContainText('11 vertices · 18 triangles');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(model.getByTestId('mesh-topology-stats')).toContainText('8 vertices · 12 triangles');
 await model.getByRole('button',{name:'Pick vertex in viewport',exact:true}).click();
 await expect(model.getByRole('button',{name:'Exit vertex picking',exact:true})).toBeVisible();
 await model.getByRole('button',{name:'Exit vertex picking',exact:true}).click();
});
test('update and detach linked prefab appearances',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'box',exact:true}).click();
 const prefabs=page.getByRole('group',{name:'Reusable prefabs',exact:true});
 await prefabs.getByRole('button',{name:'Save selected as prefab'}).click();
 await prefabs.getByRole('button',{name:'Place linked',exact:true}).click();
 await expect(prefabs.getByText('box · 1 linked',{exact:true})).toBeVisible();
 page.once('dialog',d=>d.accept());await prefabs.getByRole('button',{name:'Update from selected',exact:true}).click();
 await prefabs.getByRole('button',{name:'Detach selected instance',exact:true}).click();
 await expect(prefabs.getByText('box · 0 linked',{exact:true})).toBeVisible();
});

test('configure dynamic body and moving trigger, then play and restore scene',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.getByRole('button',{name:'Load Physics Playground',exact:true}).click();
 await page.getByRole('button',{name:'Pushable crate dynamic',exact:true}).click();
 const body=page.getByRole('group',{name:'Dynamic body',exact:true});await body.getByLabel('Mass',{exact:true}).fill('2');await expect(body.getByLabel('Mass',{exact:true})).toHaveValue('2');
 await page.getByRole('button',{name:'Moving obstacle hazard',exact:true}).click();
 const patrol=page.getByRole('group',{name:'Moving gameplay object',exact:true});await patrol.getByLabel('Round trip (seconds)').fill('8');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await expect(page.locator('.game-hud')).toContainText('Collectibles 0 / 1');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();await expect(patrol.getByLabel('Round trip (seconds)')).toHaveValue('8');
 await expect(page.locator('footer')).toContainText('Saved on this device');expect(errors).toEqual([]);
});

test('sculpt a mesh, change its texture and retain material settings on reload',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const sculpt=page.getByRole('group',{name:'Sculpt brush',exact:true});
 await sculpt.getByLabel('Brush mode').selectOption('smooth');await sculpt.getByRole('button',{name:'Apply brush stroke'}).click();
 await page.getByLabel('UV projection').selectOption('xz');
 const texture=page.getByRole('group',{name:'Procedural texture',exact:true});
 await texture.getByLabel('Enable texture').check();await texture.getByLabel('Pattern',{exact:true}).selectOption('brick');await texture.getByLabel('Horizontal repeat').fill('3');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await page.getByRole('button',{name:'mesh',exact:true}).click();
 await expect(page.getByLabel('UV projection')).toHaveValue('xz');await expect(texture.getByLabel('Pattern',{exact:true})).toHaveValue('brick');await expect(texture.getByLabel('Horizontal repeat')).toHaveValue('3');expect(errors).toEqual([]);
});
test('author a named counter rule and display it during play',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'+ Add event rule'}).click();
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});await rule.getByLabel('When').selectOption('start');await rule.getByLabel('Do').selectOption('counter');
 await rule.getByLabel('Counter name').fill('keys');await rule.getByLabel('Counter amount').fill('3');
 await page.getByLabel('Show named counters').check();await page.getByRole('button',{name:'▶ Play',exact:true}).click();await expect(page.locator('.game-hud')).toContainText('keys: 3');
});

test('export a custom GLB and reuse it in the asset library',async({page},testInfo)=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export mesh GLB (solid material)',exact:true}).click();
 const file=await download;const path=testInfo.outputPath('model.glb');await file.saveAs(path);
 await page.locator('input[accept=".glb"]').setInputFiles(path);
 const models=page.getByRole('group',{name:'3D models',exact:true});await expect(models.getByText('model.glb',{exact:true})).toBeVisible();
 await models.getByRole('button',{name:'Place',exact:true}).click();await expect(page.getByRole('button',{name:'model.glb',exact:true})).toBeVisible();
});

test('preview and undo a multi-level AI plan',async({page})=>{
 await page.goto('/');
 const ai=page.getByRole('group',{name:'AI Studio · Command preview',exact:true});
 await ai.getByLabel('JSON edit plan').fill(JSON.stringify({version:1,summary:'Create a second level',commands:[{op:'add-level',name:'Forest'},{op:'add',kind:'box',patch:{name:'Forest exit',role:'goal'}}]}));
 await ai.getByRole('button',{name:'Validate and preview'}).click();
 await expect(ai.getByText('Add level: Forest',{exact:true})).toBeVisible();
 await expect(ai.getByText('[Forest] Add: Forest exit (box)',{exact:true})).toBeVisible();
 await ai.getByRole('button',{name:'Apply as one undoable edit'}).click();
 await expect(page.getByRole('button',{name:'Forest exit goal',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByRole('button',{name:'Forest exit goal',exact:true})).toHaveCount(0);
});

test('subdivide entire mesh, undo and redo shared topology',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const stats=page.getByTestId('mesh-topology-stats');
 await expect(stats).toContainText('8 vertices · 12 triangles');
 await page.getByRole('button',{name:'Subdivide entire mesh',exact:true}).click();
 await expect(stats).toContainText('26 vertices · 48 triangles');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(stats).toContainText('8 vertices · 12 triangles');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(stats).toContainText('26 vertices · 48 triangles');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await page.getByRole('button',{name:'mesh',exact:true}).click();
 await expect(stats).toContainText('26 vertices · 48 triangles');expect(errors).toEqual([]);
});

test('a stale editor tab cannot silently overwrite the active saved workspace',async({page,context})=>{
 await page.goto('/');await expect(page.locator('footer')).toContainText('Saved on this device');
 const other=await context.newPage();
 try{
  await other.goto('/');await expect(other.locator('footer')).toContainText('Saved on this device');
  await page.getByRole('button',{name:'+ cylinder',exact:true}).click();
  await expect(page.locator('footer')).toContainText('Saved on this device');
  await other.getByRole('button',{name:'+ sphere',exact:true}).click();
  await expect(other.locator('footer')).toContainText('Autosave disabled');
  await expect(other.getByRole('alert')).toContainText('Another Game Studio tab');
  await expect(other.getByRole('button',{name:'sphere',exact:true})).toBeVisible();
  await other.reload();
  await expect(other.getByRole('button',{name:'cylinder',exact:true})).toBeVisible();
  await expect(other.getByRole('button',{name:'sphere',exact:true})).toHaveCount(0);
 }finally{await other.close();}
});

test('publish a self-contained HTML game with an escaped project title',async({page},testInfo)=>{
 const name='Game </title><script>window.injected=true</script> & adventure';
 const player={id:'player',name:'Player',kind:'box',position:[0,1,0],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'player'};
 const fixture={version:1,name,entities:[player],logic:{autoWin:false,rules:[{id:'win',event:'start',minScore:0,action:{kind:'win'}}]}};
 await page.goto('/');await page.locator('header input[type=file]').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('header')).toContainText(name);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await download;const path=testInfo.outputPath('published.html');await file.saveAs(path);
 await page.goto(pathToFileURL(path).href);
 await expect(page).toHaveTitle(name);
 await expect(page.locator('#hud')).toContainText('Level complete!',{timeout:30000});
 await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content',/connect-src data: blob:/);
 expect(await page.evaluate(()=>Reflect.get(window,'injected'))).toBeUndefined();
 expect(await page.locator('script').count()).toBe(2);
});

test('review and apply AI lighting, audio and game presentation settings as one edit',async({page})=>{
 await page.goto('/');const ai=page.getByRole('group',{name:'AI Studio · Command preview',exact:true});
 await ai.getByLabel('JSON edit plan').fill(JSON.stringify({version:1,summary:'Night atmosphere',commands:[
  {op:'environment',patch:{sky:'#101828',fogEnabled:true}},
  {op:'audio',patch:{enabled:true,volume:.3,tones:{collect:{frequency:660}}}},
  {op:'presentation',patch:{hudTitle:'Night adventure',showCounters:true}}
 ]}));
 await ai.getByRole('button',{name:'Validate and preview'}).click();
 await expect(ai.getByText('Update environment',{exact:true})).toBeVisible();
 await expect(ai.getByText('Update game audio',{exact:true})).toBeVisible();
 await expect(ai.getByText('Update game presentation',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Enable fog')).not.toBeChecked();
 await ai.getByRole('button',{name:'Apply as one undoable edit'}).click();
 await expect(page.getByLabel('Sky color')).toHaveValue('#101828');
 await expect(page.getByLabel('Enable fog')).toBeChecked();await expect(page.getByLabel('Enable game sounds')).toBeChecked();
 await expect(page.getByLabel('HUD title')).toHaveValue('Night adventure');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByLabel('Enable fog')).not.toBeChecked();await expect(page.getByLabel('Enable game sounds')).not.toBeChecked();
 await expect(page.getByLabel('HUD title')).toHaveValue('');
});

test('configure an object-specific collectible event and persist its source',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 await page.getByRole('button',{name:'+ Add event rule',exact:true}).click();
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});
 const source=rule.getByLabel('Event object',{exact:true});
 const target=source.locator('option').filter({hasText:'Gem A'});
 const id=await target.getAttribute('value');expect(id).toBeTruthy();
 await source.selectOption(id!);await expect(source).toHaveValue(id!);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(source).toHaveValue(id!);
 await rule.getByLabel('When').selectOption('start');await expect(source).toHaveCount(0);
 await rule.getByLabel('When').selectOption('collect');await expect(source).toHaveValue('');
});
test('persist animation interpolation and ping-pong loop options',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 await page.getByRole('button',{name:'Create animation at 0s',exact:true}).click();
 await page.getByLabel('Interpolation',{exact:true}).selectOption('smooth');
 await page.getByLabel('Ping-pong loop',{exact:true}).check();
 await page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true}).fill('3');
 await page.getByRole('button',{name:'Capture pose',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await page.getByRole('button',{name:'mesh',exact:true}).click();
 await expect(page.getByLabel('Interpolation',{exact:true})).toHaveValue('smooth');
 await expect(page.getByLabel('Ping-pong loop',{exact:true})).toBeChecked();
});

test('duplicate a level with independent objects and undo the duplication',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run',exact:true}).click();
 const levels=page.getByRole('group',{name:'Level Manager',exact:true});
 await levels.getByRole('button',{name:'Duplicate level 1',exact:true}).click();
 await expect(levels.getByText('2. Level 1 copy (editing)',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Gem A collectible',exact:true}).click();
 await page.getByLabel('Name',{exact:true}).fill('Copied gem');
 await levels.getByRole('button',{name:'Edit level 1',exact:true}).click();
 await expect(page.getByRole('button',{name:'Gem A collectible',exact:true})).toBeVisible();
 await levels.getByRole('button',{name:'Edit level 2',exact:true}).click();
 await expect(page.getByRole('button',{name:'Copied gem collectible',exact:true})).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();
 await expect(levels.getByText('2. Level 1 copy (editing)',{exact:true})).toBeVisible();
 await levels.getByRole('button',{name:'Duplicate level 2',exact:true}).click();
 await expect(levels.getByText('3. Level 1 copy copy (editing)',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(levels.getByText('3. Level 1 copy copy (editing)',{exact:true})).toHaveCount(0);
});

test('author, duplicate, reorder and play a timed no-code rule',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByRole('button',{name:'+ Add event rule'}).click();
 const first=page.getByRole('group',{name:'Rule 1',exact:true});
 await first.getByLabel('When').selectOption('second');
 await first.getByLabel('Custom event timing').check();
 await first.getByLabel('First second').fill('1');
 await page.getByLabel('Show level timer').check();
 await first.getByLabel('Do').selectOption('message');
 await first.getByLabel('Message',{exact:true}).fill('Timed message');
 await first.getByRole('button',{name:'Duplicate rule',exact:true}).click();
 const second=page.getByRole('group',{name:'Rule 2',exact:true});
 await second.getByLabel('Message',{exact:true}).fill('Second timed message');
 await second.getByRole('button',{name:'Move up',exact:true}).click();
 await expect(first.getByLabel('Message',{exact:true})).toHaveValue('Second timed message');
 await expect(second.getByLabel('Message',{exact:true})).toHaveValue('Timed message');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Timed message',{timeout:20000});
 await expect(page.getByRole('timer')).toHaveText(/Time: 0:0[1-9]/);
});

test('author a timed loss with limited lives and restart the exported game',async({page},testInfo)=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByLabel('Limit player lives').check();await page.getByLabel('Starting lives').fill('2');
 await page.getByRole('button',{name:'+ Add event rule'}).click();
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});
 await rule.getByLabel('When').selectOption('second');await rule.getByLabel('Custom event timing').check();
 await rule.getByLabel('First second').fill('1');await rule.getByLabel('Do').selectOption('lose');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Game over!',{timeout:20000});
 await expect(page.getByRole('status')).toContainText('Lives: 2');await expect(page.getByRole('button',{name:'Next level',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Restart',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Collectibles 0 / 2');
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await pending,path=testInfo.outputPath('loss.html');await copyFile((await file.path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Game over!',{timeout:30000});
 await expect(page.locator('#next-level')).toBeHidden();await page.getByRole('button',{name:'Restart',exact:true}).click();
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
});

test('smoothly subdivide mesh topology and undo the operation',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const stats=page.getByTestId('mesh-topology-stats');
 await page.getByRole('button',{name:'Smooth subdivision',exact:true}).click();
 await expect(stats).toContainText('26 vertices · 48 triangles');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(stats).toContainText('8 vertices · 12 triangles');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(stats).toContainText('26 vertices · 48 triangles');
});

test('pause and resume the simulation clock in editor and exported play',async({page},testInfo)=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByLabel('Show level timer').check();
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const timer=page.getByRole('timer'),canvas=page.getByLabel('3D game viewport',{exact:true});
 const pause=page.getByRole('button',{name:'Pause',exact:true});
 await expect(pause).toHaveAttribute('aria-keyshortcuts','P');
 await expect(canvas).toBeFocused();
 await page.keyboard.press('Shift+p');await expect(pause).toBeVisible();
 await expect(timer).toHaveText('Time: 0:00');
 await page.keyboard.down('p');await page.keyboard.down('p');await page.keyboard.up('p'); // held P cannot resume
 await expect(canvas).toBeFocused();
 await expect(page.getByRole('status')).toContainText('Paused');const frozen=await timer.textContent();
 await page.waitForTimeout(1300);await expect(timer).toHaveText(frozen!);
 const resume=page.getByRole('button',{name:'Resume',exact:true});
 await resume.focus();await page.keyboard.press('p');await expect(resume).toBeVisible();
 await canvas.focus();await page.keyboard.press('p');
 await expect(canvas).toBeFocused();await expect(timer).not.toHaveText(frozen!,{timeout:10000});
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();
 const file=await pending,path=testInfo.outputPath('pause.html');await copyFile((await file.path())!,path);await page.context().setOffline(true);await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2',{timeout:30000});
 await expect(canvas).toBeFocused();await page.keyboard.press('p');const exported=await page.locator('#timer').textContent();
 await expect(page.locator('#pause-notice')).toBeVisible();await page.waitForTimeout(1300);await expect(page.locator('#timer')).toHaveText(exported!);
 await page.getByRole('button',{name:'Resume',exact:true}).click();await expect(page.locator('#timer')).not.toHaveText(exported!,{timeout:10000});
});

test('create an invisible trigger zone and fire its scoped entry event',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.getByLabel('Name',{exact:true}).last().fill('Welcome zone');
 await page.getByLabel('Gameplay role').selectOption('trigger');
 const position=page.getByRole('group',{name:'position',exact:true});
 await position.getByLabel('Z',{exact:true}).fill('-6');
 await page.getByRole('button',{name:'+ Add event rule'}).click();
 const rule=page.getByRole('group',{name:'Rule 1',exact:true});
 await rule.getByLabel('When').selectOption('zone-enter');
 await rule.getByLabel('Event object').selectOption({label:await rule.getByLabel('Event object').locator('option').nth(1).textContent()??''});
 await rule.getByLabel('Do').selectOption('message');await rule.getByLabel('Message',{exact:true}).fill('Welcome to the zone');
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();await expect(page.getByRole('status')).toContainText('Welcome to the zone');
});

test('capture decorative character joint animation and preserve it across reload',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ character',exact:true}).click();
 const timeline=page.getByRole('group',{name:'Joint animation timeline',exact:true});
 await timeline.getByRole('button',{name:'Create joint animation',exact:true}).click();
 await page.getByRole('slider',{name:/leftShoulder/}).fill('45');await timeline.getByRole('button',{name:'Capture joint pose',exact:true}).click();
 await expect(timeline.getByText('1.00s',{exact:true})).toBeVisible();
 await timeline.getByRole('button',{name:'Preview joints',exact:true}).click();
 await expect(timeline.getByRole('button',{name:'Stop joint preview',exact:true})).toBeVisible();
 await timeline.getByRole('button',{name:'Stop joint preview',exact:true}).click();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await page.getByRole('button',{name:'character',exact:true}).click();
 await expect(page.getByRole('group',{name:'Joint animation timeline',exact:true}).getByText('1.00s',{exact:true})).toBeVisible();
});

test('import an embedded image texture and restore it after reload',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ box',exact:true}).click();
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d')!;x.fillStyle='#33aa77';x.fillRect(0,0,8,8);return c.toDataURL('image/png').split(',')[1];});
 const panel=page.getByRole('group',{name:'Image texture',exact:true});
 await panel.locator('input[type=file]').setInputFiles({name:'paint.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(panel.getByText('paint.png',{exact:true})).toBeVisible();
 await panel.getByLabel('Image horizontal repeat').fill('2');await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await page.getByRole('button',{name:'box',exact:true}).last().click();
 await expect(page.getByRole('group',{name:'Image texture',exact:true}).getByText('paint.png',{exact:true})).toBeVisible();
});

test('author a counter-controlled gate and undo its settings',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.getByLabel('Gameplay role').selectOption('solid');
 const gate=page.getByRole('group',{name:'Counter gate',exact:true});await gate.getByLabel('Open using a counter').check();
 await expect(gate.getByLabel('Gate threshold')).toHaveValue('1');await gate.getByLabel('Gate threshold').fill('3');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(gate.getByLabel('Gate threshold')).toHaveValue('1');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(gate.getByLabel('Gate threshold')).toHaveValue('3');
});

test('import a bounded WAV effect and restore it after reload',async({page})=>{
 await page.goto('/');const audio=page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true});
 const wav=Buffer.alloc(44+1600);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(1600,40);
 await audio.locator('input[type=file]').setInputFiles({name:'collect.wav',mimeType:'audio/wav',buffer:wav});await expect(audio.getByText('collect.wav',{exact:true})).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await expect(page.getByRole('group',{name:'Audio Studio · Event sounds',exact:true}).getByText('collect.wav',{exact:true})).toBeVisible();
});

test('run a parameterized creator tool as an undoable edit',async({page})=>{
 await page.goto('/');const tool=page.getByRole('group',{name:'Creator tools · Declarative extensions',exact:true});
 await tool.getByLabel('Platform name').fill('Tool platform');await tool.getByLabel('Height',{exact:true}).fill('4');
 await tool.getByRole('button',{name:'Preview tool changes'}).click();await expect(tool.getByText('Add: Tool platform (box)',{exact:true})).toBeVisible();
 await tool.getByRole('button',{name:'Apply creator tool'}).click();await expect(page.getByRole('button',{name:'Tool platform solid'})).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByRole('button',{name:'Tool platform solid'})).toHaveCount(0);
});

test('suspend simulation during WebGL context loss and resume after recovery',async({page,browserName})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'+ box',exact:true}).click();
 await page.getByRole('group',{name:'box',exact:true}).getByLabel('Name',{exact:true}).fill('Recovery marker');await page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true}).fill('12');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.getByLabel('Show level timer').check();await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await expect(page.getByRole('timer')).toHaveText(/Time: 0:0[0-9]/);
 const supported=await page.locator('canvas').evaluate(canvas=>{const c=canvas as HTMLCanvasElement;const gl=c.getContext('webgl2')??c.getContext('webgl');const ext=gl?.getExtension('WEBGL_lose_context');if(!ext)return false;Reflect.set(c,'testContextLoss',ext);return true;});
 if(browserName==='chromium')expect(supported,'Chromium software graphics must support the recovery test').toBe(true);
 test.skip(!supported,'WEBGL_lose_context is unavailable in this browser configuration');
 await page.locator('canvas').evaluate(c=>(Reflect.get(c,'testContextLoss') as WEBGL_lose_context).loseContext());
 await expect(page.getByTestId('graphics-recovery')).toBeVisible({timeout:15000});
 const frozen=await page.getByRole('timer').textContent();await page.waitForTimeout(1300);await expect(page.getByRole('timer')).toHaveText(frozen!);
 const backup=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();const file=await backup;const saved=JSON.parse(await readFile((await file.path())!,'utf8'));
 expect(saved.entities.find((item:{name:string})=>item.name==='Recovery marker')?.position[0]).toBe(12);
 await page.locator('canvas').evaluate(c=>(Reflect.get(c,'testContextLoss') as WEBGL_lose_context).restoreContext());
 await expect(page.getByTestId('graphics-recovery')).toHaveCount(0,{timeout:30000});await expect(page.getByRole('timer')).not.toHaveText(frozen!,{timeout:15000});
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();await expect(page.getByRole('button',{name:'Recovery marker',exact:true})).toBeVisible();
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await page.getByRole('button',{name:'Recovery marker',exact:true}).click();
 await expect(page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true})).toHaveValue('12');
});

test('local multiplayer room UI exchanges presence through its validated transport',async({page})=>{
 const code='abcdef12',id='0123456789abcdef',token='a'.repeat(48);let updates=0;
 await page.route('**/api/rooms',async route=>{const p=route.request().postDataJSON();if(p.action==='create')await route.fulfill({json:{code,id,token,peers:[]}});else if(p.action==='update'){updates++;await route.fulfill({json:{peers:[{id:'fedcba9876543210',name:'Peer',position:[1,1,1]}]}});}else await route.fulfill({json:{left:true}});});
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 const room=page.getByRole('group',{name:'Local multiplayer preview',exact:true});await room.getByRole('button',{name:'Create local room'}).click();await expect(room.getByText(code,{exact:true})).toBeVisible();await expect(room.getByText('Peer',{exact:true})).toBeVisible();expect(updates).toBeGreaterThan(0);
 await room.getByRole('button',{name:'Leave room'}).click();await expect(room.getByRole('button',{name:'Create local room'})).toBeVisible();
});

test('save and reuse materials with undo and reload',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ box',exact:true}).click();
 const library=page.getByRole('group',{name:'Material library',exact:true});
 await library.getByRole('button',{name:'Apply Brushed steel',exact:true}).click();
 await library.getByLabel('Preset name').fill('My steel');
 await library.getByRole('button',{name:'Save current material'}).click();
 await expect(library.getByRole('button',{name:'Apply saved My steel'})).toBeVisible();
 await page.getByRole('button',{name:'+ sphere',exact:true}).click();
 await library.getByRole('button',{name:'Apply saved My steel'}).click();
 await expect(page.getByLabel('Color',{exact:true})).toHaveValue('#a4adb6');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByLabel('Color',{exact:true})).not.toHaveValue('#a4adb6');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.getByLabel('Color',{exact:true})).toHaveValue('#a4adb6');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await page.getByRole('button',{name:'+ box',exact:true}).click();
 await expect(library.getByRole('button',{name:'Apply saved My steel'})).toBeVisible();
});

test('keyboard navigation reaches authoring controls and exposes selection',async({page})=>{
 await page.goto('/');
 const workspace=page.getByRole('heading',{name:'Workspace',exact:true});
 await expect(workspace).toBeVisible();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('button',{name:'Focus workspace'})).toBeFocused();
 await page.keyboard.press('Enter');await expect(workspace).toBeFocused();
 const workspaceFilters=page.getByRole('toolbar',{name:'Workspace sections'});
 const workspaceAll=workspaceFilters.getByRole('button',{name:'All',exact:true});
 const workspaceScene=workspaceFilters.getByRole('button',{name:'Scene',exact:true});
 const workspaceAssets=workspaceFilters.getByRole('button',{name:'Assets',exact:true});
 await expect(workspaceFilters.locator('button[tabindex="0"]')).toHaveCount(1);
 await page.keyboard.press('Tab');await expect(workspaceAll).toBeFocused();
 await page.keyboard.press('ArrowLeft');await expect(workspaceAssets).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(workspaceAll).toBeFocused();
 await page.keyboard.press('End');await expect(workspaceAssets).toBeFocused();
 await page.keyboard.press('Home');await expect(workspaceAll).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(workspaceScene).toBeFocused();
 await expect(workspaceAll).toHaveAttribute('aria-pressed','true');
 await expect(workspaceScene).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Enter');await expect(workspaceScene).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('group',{name:'Project library',exact:true})).toBeHidden();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('button',{name:'+ box',exact:true})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(workspaceScene).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(workspaceFilters.getByRole('button',{name:'Projects',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'+ box',exact:true})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(workspaceScene).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('button',{name:'+ box',exact:true})).toBeFocused();await page.keyboard.press('Enter');
 await expect(page.locator('.entity[aria-pressed=true]')).toHaveCount(1);
 await expect(page.getByRole('group',{name:'box',exact:true}).getByLabel('Name',{exact:true})).toHaveValue('box');
 const name=page.getByRole('group',{name:'box',exact:true}).getByLabel('Name',{exact:true});await name.focus();await page.keyboard.press('End');await page.keyboard.type(' keyboard');await expect(name).toHaveValue('box keyboard');
 const x=page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true});await x.focus();await page.keyboard.press('ArrowUp');await expect(x).not.toHaveValue('0');
 const changed=await x.inputValue();await page.getByRole('button',{name:'Undo',exact:true}).focus();await page.keyboard.press('Enter');await expect(x).toHaveValue('0');
 await page.getByRole('button',{name:'Redo',exact:true}).focus();await page.keyboard.press('Enter');await expect(x).toHaveValue(changed);
 const backup=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).focus();await page.keyboard.press('Enter');const file=await backup;
 const saved=JSON.parse(await readFile((await file.path())!,'utf8'));expect(saved.entities.find((item:{name:string})=>item.name==='box keyboard')?.position[0]).toBe(Number(changed));
 await page.getByRole('button',{name:'Focus inspector'}).focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Inspector',exact:true})).toBeFocused();
 const inspectorFilters=page.getByRole('toolbar',{name:'Inspector sections'});
 const inspectorAll=inspectorFilters.getByRole('button',{name:'All',exact:true});
 const inspectorWorld=inspectorFilters.getByRole('button',{name:'World',exact:true});
 await expect(inspectorFilters.locator('button[tabindex="0"]')).toHaveCount(1);
 await page.keyboard.press('Tab');await expect(inspectorAll).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(inspectorFilters.getByRole('button',{name:'Object',exact:true})).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(inspectorWorld).toBeFocused();
 await expect(inspectorAll).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Space');await expect(inspectorWorld).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('group',{name:'Graphics and performance',exact:true})).toBeVisible();
 await expect(page.getByLabel('Gameplay role',{exact:true})).toBeHidden();
 const gravity=page.getByRole('spinbutton',{name:'Gravity',exact:true});
 await gravity.focus();const savedGravity=Number(await gravity.inputValue());
 await page.keyboard.press('ArrowUp');await expect(gravity).not.toHaveValue(String(savedGravity));
 const updatedGravity=await gravity.inputValue();await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await expect(page.getByRole('spinbutton',{name:'Gravity',exact:true})).toHaveValue(updatedGravity);
 await page.getByRole('button',{name:'Focus viewport'}).focus();await page.keyboard.press('Enter');await expect(page.locator('canvas')).toBeFocused();
 await page.getByRole('button',{name:'Import project',exact:true}).focus();const chooser=page.waitForEvent('filechooser');await page.keyboard.press('Enter');await chooser;
});

test('solve a character limb target and capture the pose',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ character',exact:true}).click();
 const ik=page.getByRole('group',{name:'Inverse kinematics · limb target'});await ik.getByRole('button',{name:'Solve limb pose'}).click();
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints'});
 await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('90');
 await rig.getByRole('button',{name:'Create joint animation',exact:true}).click();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('0');await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('90');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await page.locator('.entity').filter({hasText:'character'}).click();await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('90');
 await ik.getByLabel('Target down').fill('2');await ik.getByLabel('Target forward').fill('2');await ik.getByRole('button',{name:'Solve limb pose'}).click();await expect(ik.getByRole('alert')).toContainText('outside');
});

test('author a bounded GPU shader, persist it and use it in exported play',async({page},testInfo)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|compilation/i.test(m.text()))errors.push(m.text());});
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();await page.getByRole('button',{name:'+ box',exact:true}).click();
 const graph=page.getByRole('group',{name:'Shader Studio · GPU surface graph'});
 await graph.getByRole('button',{name:'Bands example'}).click();await graph.getByRole('button',{name:'Apply shader graph'}).click();
 await expect(graph.getByText('GPU graph active · 3 nodes')).toBeVisible();await expect(page.locator('footer')).toContainText('Saved on this device');
 await graph.getByLabel('Shader graph JSON').fill('{"version":1,"nodes":[{"kind":"raw","source":"bad"}]}');await graph.getByRole('button',{name:'Apply shader graph'}).click();await expect(graph.getByRole('alert')).toBeVisible();
 await page.reload();await page.locator('.entity').filter({hasText:/^box\s*$/i}).last().click();await expect(graph.getByText('GPU graph active · 3 nodes')).toBeVisible();
 await graph.getByRole('button',{name:'Restore PBR material'}).click();await expect(graph.getByText('GPU graph active · 3 nodes')).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(graph.getByText('GPU graph active · 3 nodes')).toBeVisible();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML'}).click();const file=await download;const path=testInfo.outputPath('shader.html');await copyFile((await file.path())!,path);
 await page.goto(pathToFileURL(path).href);await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');await page.waitForTimeout(500);expect(errors).toEqual([]);
});

test('edit, persist, remove and bake a non-destructive modifier stack',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const panel=page.getByRole('group',{name:'Model Studio · Non-destructive modifiers'});
 await panel.getByRole('button',{name:'Apply modifier stack'}).click();await expect(panel.getByTestId('modifier-summary')).toContainText('evaluated 26 vertices · 48 triangles');
 await expect(page.getByRole('group',{name:'Model Studio · Mesh topology'})).toHaveCount(0);
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await page.locator('.entity').filter({hasText:/^mesh\s*$/i}).last().click();await expect(panel.getByTestId('modifier-summary')).toContainText('48 triangles');
 await panel.getByRole('button',{name:'Remove modifier stack'}).click();await expect(page.getByTestId('mesh-topology-stats')).toContainText('8 vertices · 12 triangles');
 await panel.getByRole('button',{name:'Box cut example'}).click();await panel.getByRole('button',{name:'Apply modifier stack'}).click();await expect(panel.getByTestId('modifier-summary')).toBeVisible();
 await panel.getByRole('button',{name:'Bake modifier stack'}).click();await expect(page.getByTestId('mesh-topology-stats')).toBeVisible();
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(panel.getByTestId('modifier-summary')).toBeVisible();
});

test('GPU shader changes the actual rendered canvas color',async({page})=>{
 await page.goto('/');
 const fixture={version:1,name:'Shader render proof',entities:[{id:'proof',kind:'box',name:'Proof cube',position:[0,1,0],rotation:[0,0,0],scale:[2,2,2],color:'#335577',role:'decoration'}]};
 await page.locator('header input[type=file]').setInputFiles({name:'shader-proof.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:'Proof cube',exact:true}).click();
 const graph=page.getByRole('group',{name:'Shader Studio · GPU surface graph'});
 const magentaPixels=async()=>{
  const png=(await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);
   const data=ctx.getImageData(0,0,c.width,c.height).data;let count=0;for(let i=0;i<data.length;i+=4)if(data[i]>220&&data[i+1]<40&&data[i+2]>220)count++;return count;
  },png);
 };
 const before=await magentaPixels();
 await graph.getByLabel('Shader graph JSON').fill(JSON.stringify({version:1,nodes:[{kind:'color',color:'#ff00ff'}]}));
 await graph.getByRole('button',{name:'Apply shader graph'}).click();
 await expect.poll(magentaPixels,{timeout:15000}).toBeGreaterThan(before+50);
 await graph.getByRole('button',{name:'Restore PBR material'}).click();
 await expect.poll(magentaPixels,{timeout:15000}).toBeLessThan(before+50);
});

test('build shader and modifier graphs using visual controls without writing JSON',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ mesh',exact:true}).click();
 const shader=page.getByRole('group',{name:'Shader Studio · GPU surface graph'});
 await shader.getByRole('button',{name:'Add color node'}).click();
 await shader.getByLabel('Node 3 color').fill('#00ff00');
 await shader.getByRole('button',{name:'Add mix node'}).click();
 await shader.getByLabel('Node 4 blend').fill('.25');
 await shader.getByRole('button',{name:'Apply shader graph'}).click();
 await expect(shader.getByText('GPU graph active · 5 nodes')).toBeVisible();
 const mods=page.getByRole('group',{name:'Model Studio · Non-destructive modifiers'});
 await mods.getByRole('button',{name:'Add mirror step'}).click();await mods.getByLabel('Mirror axis').selectOption('2');
 await mods.getByRole('button',{name:'Apply modifier stack'}).click();await expect(mods.getByTestId('modifier-summary')).toContainText('2 active steps');
});

test('author weighted skeletal limbs and retain the skinning mode',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ character',exact:true}).click();
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints'});
 await rig.getByLabel('Limb skinning').selectOption('weighted');await rig.getByRole('slider',{name:/^leftElbow/}).fill('90');
 await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('90');await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await page.locator('.entity').filter({hasText:'character'}).click();
 await expect(rig.getByLabel('Limb skinning')).toHaveValue('weighted');await expect(rig.getByRole('slider',{name:/^leftElbow/})).toHaveValue('90');
 await rig.getByRole('button',{name:'Create joint animation'}).click();await expect(rig.getByRole('button',{name:'Preview joints'})).toBeVisible();
 await rig.getByRole('button',{name:'Preview joints'}).click();await expect(rig.getByRole('button',{name:'Stop joint preview'})).toBeVisible();
});

test('retarget another character clip and author a persistent blend',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'+ character',exact:true}).click();
 await page.getByRole('group',{name:'character',exact:true}).getByLabel('Name',{exact:true}).fill('Source rig');
 const rig=page.getByRole('group',{name:'Character Studio · Appearance and joints'});await rig.getByRole('button',{name:'Create joint animation'}).click();
 await rig.getByRole('slider',{name:/^leftElbow/}).fill('80');await rig.getByRole('button',{name:'Capture joint pose'}).click();
 await page.getByRole('button',{name:'+ character',exact:true}).click();const blend=rig.getByRole('group',{name:'Animation blending and retargeting'});
 await blend.getByLabel('Source character').selectOption({label:'Source rig'});await blend.getByRole('button',{name:'Retarget character clip'}).click();
 await expect(blend.getByText('Secondary clip · 2 keys')).toBeVisible();await blend.getByLabel('Blend weight').fill('.75');
 await expect(page.locator('footer')).toContainText('Saved on this device');await page.reload();await page.getByRole('button',{name:'character',exact:true}).click();
 await expect(blend.getByLabel('Blend weight')).toHaveValue('0.75');await rig.getByRole('button',{name:'Preview blend'}).click();await expect(rig.getByRole('button',{name:'Stop blend preview'})).toBeVisible();
});

test('choose one of two same-name retarget sources without writing duplicate history',async({page})=>{
 const {entity}=await import('../src/core/project');
 const {defaultRig,neutralPose}=await import('../src/core/characterRig');
 const clip=(angle:number)=>({loop:true,keys:[{time:0,pose:neutralPose},{time:1,pose:{...neutralPose,leftElbow:angle}}]});
 const first={...entity('character'),name:'Twin rig',rig:{...defaultRig,clip:clip(15)}};
 const middle={...entity('character'),name:'Different rig',rig:{...defaultRig,clip:clip(45)}};
 const second={...entity('character'),name:'Twin rig',rig:{...defaultRig,clip:clip(90)}};
 const target={...entity('character'),name:'Recipient rig',rig:{...defaultRig,blend:{clip:clip(30),weight:.7,speed:1.25}}};
 const fixture={version:1,name:'Retarget duplicate names',entities:[first,middle,second,target]};
 await page.goto('/');
 await page.locator('header input[type=file]').setInputFiles({name:'same-name-rigs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.getByRole('button',{name:target.name,exact:true}).click();
 const blend=page.getByRole('group',{name:'Animation blending and retargeting',exact:true});
 const source=blend.getByLabel('Source character');
 const apply=blend.getByRole('button',{name:'Retarget character clip',exact:true});
 await expect(source.getByRole('option',{name:'Twin rig (character 1)',exact:true})).toHaveCount(1);
 await source.selectOption({label:'Twin rig (character 2)'});
 await expect(source).toHaveValue(second.id);
 await apply.focus();await page.keyboard.press('Enter');
 await expect(apply).toBeFocused();await expect(apply).toBeDisabled();
 await expect(blend.getByText(/This clip is already attached/)).toBeVisible();
 await page.keyboard.press('Space');
 const snapshot=async()=>{
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
  return JSON.parse(await readFile((await (await pending).path())!,'utf8'));
 };
 const saved=await snapshot();
 expect(saved.entities[0].rig).toEqual(first.rig);
 expect(saved.entities[2].rig).toEqual(second.rig);
 expect(saved.entities[3].rig.blend).toEqual({clip:second.rig.clip,weight:.7,speed:1.25});
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await snapshot()).entities[3].rig.blend).toEqual(target.rig.blend);
});

test('review and resolve independent collaborator project changes with undo',async({page},testInfo)=>{
 await page.goto('/');
 const original={version:1,name:'Shared base',entities:[{id:'shared',kind:'box',name:'Shared cube',position:[0,1,0],rotation:[0,0,0],scale:[1,1,1],color:'#6688bb',role:'decoration'},{id:'player',kind:'box',name:'Player',position:[0,.75,0],rotation:[0,0,0],scale:[1,1,1],color:'#334455',role:'player'}],logic:{autoWin:false,rules:[] as {id:string;event:string;minScore:number;action:{kind:string;text:string}}[]}};
 const local=structuredClone(original);local.entities[0].name='Local cube';local.entities[0].color='#123456';
 const incoming=structuredClone(original);incoming.entities[0].color='#abcdef';incoming.entities[0].position[0]=4;incoming.logic.rules.push({id:'welcome',event:'start',minScore:0,action:{kind:'message',text:'Recovered collaborator revision'}});
 const file=(name:string,p:unknown)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await page.locator('header input[type=file]').setInputFiles(file('local.json',local));
 const merge=page.getByRole('group',{name:'Collaborative project merge'});await merge.getByText("Merge a teammate's project").click();
 await merge.getByLabel('Common base project').setInputFiles(file('base.json',original));await merge.getByText('Base: Shared base').waitFor();
 await merge.getByLabel('Incoming project').setInputFiles(file('incoming.json',incoming));await merge.getByText('Incoming: Shared base').waitFor();
 const review=merge.getByRole('button',{name:'Review project merge'});
 await review.click();await expect(merge.getByText('1 merge conflicts')).toBeVisible();
 await merge.getByLabel('Incoming project').setInputFiles(file('invalid-incoming.json',{}));
 await expect(merge.getByRole('alert')).toBeVisible();
 await expect(merge.getByText('Incoming: Shared base')).toHaveCount(0);
 await expect(merge.getByRole('alert')).toContainText('Incoming project:');
 await expect(merge.getByText('Base: Shared base')).toBeVisible();
 await expect(review).toBeDisabled();
 await expect(merge.getByRole('button',{name:'Apply reviewed merge'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Local cube',exact:true})).toBeVisible();
 await merge.getByLabel('Incoming project').setInputFiles(file('incoming.json',incoming));
 await expect(review).toBeEnabled();
 await merge.getByLabel('Common base project').setInputFiles(file('invalid-base.json',{}));
 await expect(merge.getByRole('alert')).toBeVisible();
 await expect(merge.getByText('Base: Shared base')).toHaveCount(0);
 await expect(merge.getByRole('alert')).toContainText('Common base project:');
 await expect(merge.getByText('Incoming: Shared base')).toBeVisible();
 await expect(review).toBeDisabled();
 await merge.getByLabel('Common base project').setInputFiles(file('base.json',original));
 await review.click();await expect(merge.getByText('1 merge conflicts')).toBeVisible();
 await expect(merge.getByRole('button',{name:'Apply reviewed merge'})).toBeDisabled();
 await merge.getByLabel('Resolve /scenes/main/entities/shared/color').selectOption('incoming');
 await merge.getByRole('button',{name:'Apply reviewed merge'}).click();
 await page.getByRole('button',{name:'Local cube',exact:true}).click();await expect(page.getByLabel('Color',{exact:true})).toHaveValue('#abcdef');
 await expect(page.getByRole('group',{name:'position',exact:true}).getByLabel('X',{exact:true})).toHaveValue('4');
 await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByLabel('Color',{exact:true})).toHaveValue('#123456');
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 const backup=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const saved=JSON.parse(await readFile((await (await backup).path())!,'utf8'));
 expect(saved.entities[0]).toMatchObject({id:'shared',name:'Local cube',position:[4,1,0],color:'#abcdef'});
 expect(saved.logic.rules).toEqual(incoming.logic.rules);
 const exportHtml=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('merged.html');await copyFile((await (await exportHtml).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await expect(page.locator('#hud')).toContainText('Recovered collaborator revision');
});

test('AI preview warns about an unplayable generated level before approval',async({page})=>{
 await page.goto('/');
 const ai=page.getByRole('group',{name:'AI Studio · Command preview',exact:true});
 await ai.getByLabel('JSON edit plan').fill(JSON.stringify({version:1,summary:'Incomplete level draft',commands:[
  {op:'add-level',name:'Draft level'},
  {op:'add',kind:'box',ref:'spawn',patch:{role:'player',name:'Temporary player'}},
  {op:'delete',id:'@spawn'}
 ]}));
 await ai.getByRole('button',{name:'Validate and preview'}).click();
 await expect(ai.getByText(/^Playability checks/)).toBeVisible();
 await expect(ai.getByText('Error · Draft level: Add a player spawn.',{exact:true})).toBeVisible();
 await expect(ai.getByRole('button',{name:'Apply as one undoable edit'})).toBeEnabled();
 await expect(ai.getByText('Add level: Draft level',{exact:true})).toBeVisible();
});

test('keyboard stop returns focus to play and allows a second play session without searching for controls',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const play=page.getByRole('button',{name:'▶ Play',exact:true});await expect(play).toBeEnabled();await play.focus();await page.keyboard.press('Enter');
 const stop=page.getByRole('button',{name:'■ Stop',exact:true});await expect(stop).toBeVisible();await stop.focus();await page.keyboard.press('Space');
 await expect(play).toBeFocused();await page.keyboard.press('Enter');await expect(stop).toBeVisible();await stop.focus();await page.keyboard.press('Enter');await expect(play).toBeFocused();
});

test('stopping a campaign restores focus to its own launcher rather than single-scene Play',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Load Adventure Campaign',exact:true}).click();
 const campaign=page.getByRole('button',{name:'Play campaign',exact:true});
 const stop=page.getByRole('button',{name:'■ Stop',exact:true});
 await expect(campaign).toBeEnabled();await campaign.focus();await page.keyboard.press('Enter');
 await expect(stop).toBeEnabled();await stop.focus();await page.keyboard.press('Enter');
 await expect(campaign).toBeFocused();
 await page.keyboard.press('Enter');await expect(stop).toBeEnabled();
});

