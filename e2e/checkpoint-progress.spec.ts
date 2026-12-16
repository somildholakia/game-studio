import {test,expect,type Locator} from '@playwright/test';
import {copyFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

test('preserve checkpoint pickups, score and keys in editor and downloaded game',async({page},testInfo)=>{
 test.setTimeout(90000);
 const object=(id:string,role:string,position:number[],scale=[1,1,1])=>({id,name:id,kind:'box',position,scale,role,rotation:[0,0,0],color:'#6699cc'});
 const project={version:1,name:'Camp checkpoint',entities:[
  object('player','player',[0,.75,0]),object('early key','collectible',[2,.75,0],[.25,.3,.25]),
  object('camp','checkpoint',[4,.2,0],[.3,.2,.45]),object('late key','collectible',[8,.75,0],[.25,.3,.25]),
  object('trap','hazard',[14,.75,0],[.5,1,.8]),
 ],presentation:{camera:'follow',distance:12,hudColor:'#e6eaf2',hudTitle:'Camp checkpoint',showScore:true,showCollectibles:true,showMessages:true,showCounters:true},
 logic:{autoWin:false,maxLives:3,rules:[
  {id:'score',event:'collect',minScore:0,action:{kind:'score',amount:10}},
  {id:'keys',event:'collect',minScore:0,action:{kind:'counter',mode:'add',key:'keys',amount:1}},
  {id:'camp',event:'checkpoint',once:true,minScore:0,action:{kind:'score',amount:5}},
  {id:'respawn',event:'respawn',minScore:15,condition:{key:'keys',comparison:'eq',value:1},action:{kind:'message',text:'Back to camp'}},
 ]}};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'checkpoint.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('header')).toContainText('Camp checkpoint');
 const keep=page.getByLabel('Keep progress at checkpoints',{exact:true});
 await keep.check();
 const packs=page.getByRole('group',{name:'Extension packs',exact:true});
 const pack={format:'game-studio-pack',version:1,name:'Camp visitor notice',assets:[],prefabs:[],rules:[
  {id:'notice',event:'start',minScore:0,action:{kind:'message',text:'Welcome to camp'}},
 ]};
 await packs.locator('input[type=file]').setInputFiles({name:'camp-pack.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
 await expect(packs.getByText(pack.name,{exact:true})).toBeVisible();
 await packs.getByRole('button',{name:'Install as one undoable edit',exact:true}).click();
 await expect(keep).toBeChecked();
 const authored=page.waitForEvent('download');await page.getByRole('button',{name:'Export project',exact:true}).click();
 const downloaded=JSON.parse(await readFile((await (await authored).path())!,'utf8'));
 expect(downloaded.logic).toMatchObject({autoWin:false,maxLives:3,preserveCheckpointProgress:true,rules:[...project.logic.rules,expect.objectContaining({event:'start',action:pack.rules[0].action})]});
 expect(downloaded.logic.rules.at(-1).id).not.toBe('notice');
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();await expect(keep).toBeChecked();
 const walkUntil=async(hud:Locator,text:string)=>{
  await page.keyboard.down('d');
  try{await expect(hud).toContainText(text,{timeout:16000});}finally{await page.keyboard.up('d');}
 };
 const verifyJourney=async(hud:Locator,canvas:Locator)=>{
  await expect(hud).toContainText('Collectibles 0 / 2');await expect(hud).toContainText('Welcome to camp');await expect(canvas).toBeFocused();
  await walkUntil(hud,'Collectibles 2 / 2');
  await expect(hud).toContainText('Score: 25');await expect(hud).toContainText('keys: 2');
  await walkUntil(hud,'Back to camp');
  await expect(hud).toContainText('Lives: 2');
  await expect(hud).toContainText('Collectibles 1 / 2');
  await expect(hud).toContainText('Score: 15');await expect(hud).toContainText('keys: 1');
  await walkUntil(hud,'Collectibles 2 / 2');
  await expect(hud).toContainText('Score: 25');
  await expect(hud).toContainText('keys: 2');
 };
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await verifyJourney(page.locator('.game-hud'),page.locator('canvas'));
 await page.getByRole('button',{name:'■ Stop',exact:true}).click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export playable HTML',exact:true}).click();
 const path=testInfo.outputPath('checkpoint.html');await copyFile((await (await pending).path())!,path);
 await page.goto(pathToFileURL(path).href);
 await verifyJourney(page.locator('#hud'),page.locator('#game'));
 await page.getByRole('button',{name:'Restart',exact:true}).click();
 await expect(page.locator('#hud')).toContainText('Collectibles 0 / 2');
 await expect(page.locator('#hud')).toContainText('Score: 0');
 await expect(page.locator('#hud')).toContainText('Lives: 3');
 await expect(page.locator('#hud')).not.toContainText('Back to camp');
});
