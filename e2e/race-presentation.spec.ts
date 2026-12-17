import {test,expect,type Page} from '@playwright/test';

async function markerX(page:Page,clip:{x:number;y:number;width:number;height:number}){
 const image=(await page.screenshot({clip,timeout:6000})).toString('base64');
 return page.evaluate(async encoded=>{
  const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);
  let sum=0,count=0;
  const pixels=ctx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<pixels.length;i+=4){
   if(pixels[i]>=180&&pixels[i+1]<100&&pixels[i+2]>=180){sum+=(i/4)%c.width;count++;}
  }
  return count>=25?sum/count:null;
 },image);
}

test('render shared-race camera motion between snapshots without delaying the server HUD',async({page})=>{
 test.setTimeout(75000);
 const id='a'.repeat(16),member={id,code:'1234abcd',token:'b'.repeat(48)};
 const object=(id:string,role:string,position:number[],color='#55aacc')=>({id,name:id,kind:'box',role,position,rotation:[0,0,0],scale:[1,1,1],color});
 const project={
  version:1,name:'Race camera proof',entities:[
   object('spawn','player',[0,.75,0]),object('gem','collectible',[2,.75,1]),object('exit','goal',[8,.75,0]),
   {...object('marker','decoration',[.6,1.3,1.5],'#ff00ff'),material:{metallic:0,roughness:.65,emissive:'#ff00ff'}},
  ],
 };
 const pose=(moved:boolean)=>({tick:moved?9:0,mode:'shared',phase:'running',hostId:id,winnerId:null,collectedIds:moved?['gem']:[],racers:[
  {id,name:'Driver',position:[moved?2.5:0,.75,0],ack:moved?0:-1,score:moved?10:0,collected:moved?1:0,claimed:moved?1:0,won:false,lost:false,elapsed:moved?.15:0,respawns:0},
 ]});
 let allow!:()=>void,first=false;
 const hold=new Promise<void>(resolve=>{allow=resolve;});
 await page.route('**/api/race',async route=>{
  const {action}=route.request().postDataJSON();
  if(action==='create'){await route.fulfill({json:{...member,project:JSON.stringify(project),snapshot:pose(false)}});return;}
  if(action==='leave'){await route.fulfill({json:{left:true}});return;}
  first=true;await hold;await route.fulfill({json:{snapshot:pose(true)}});
 });
 try{
  await page.clock.install();
  await page.goto('/?advanced');
  await page.locator('header input[type=file]').setInputFiles({name:'race-camera.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(page.locator('header')).toContainText('Race camera proof');
  await page.getByRole('button',{name:'▶ Play',exact:true}).click();
  await page.getByRole('button',{name:'Use shared race tools'}).click();
  await page.getByRole('button',{name:'Create shared race'}).click();
  const race=page.getByRole('group',{name:'Shared local race'});
  await expect(race.getByRole('status')).toHaveText('Race running');
  await expect.poll(()=>first).toBe(true);
  const canvas=page.locator('canvas');await canvas.scrollIntoViewIfNeeded();
  const bounds=await canvas.boundingBox();expect(bounds).not.toBeNull();
  const clip={x:Math.ceil(bounds!.x),y:Math.ceil(bounds!.y),width:Math.floor(bounds!.width)-2,height:Math.floor(bounds!.height)-2};
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+100));
  const before=await markerX(page,clip);expect(before).not.toBeNull();
  const hud=page.locator('.game-hud');
  await expect(hud).toContainText('Collectibles 0 / 1');
  allow();
  // First render after packet acceptance must show the new score even while
  // the actual camera image has not yet covered the entire known movement.
  await expect.poll(async()=>{await page.clock.runFor(16);return hud.textContent();},{intervals:[25],timeout:4500}).toContain('Collectibles 1 / 1');
  await page.clock.runFor(65);
  const middle=await markerX(page,clip);expect(middle).not.toBeNull();
  await page.clock.runFor(180);
  const end=await markerX(page,clip);expect(end).not.toBeNull();
  const leftToRight=end!>before!?1:-1;
  expect((middle!-before!)*leftToRight).toBeGreaterThan(4);
  expect((end!-middle!)*leftToRight).toBeGreaterThan(4);
  await page.clock.runFor(250);
  expect(await markerX(page,clip)).toBeCloseTo(end!,0);
  await page.clock.resume();
  await race.getByRole('button',{name:'Leave shared race'}).click();
  await expect(hud).toContainText('Collectibles 0 / 1');
 }finally{allow();}
});
