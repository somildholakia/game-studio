import {test,expect} from '@playwright/test';
import {skyTransitTemplate} from '../src/core/templates';
test('attach, simulate, undo and persist a two-action flow',async({page})=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const open=page.getByText('Visual event flow',{exact:true});
 await open.click();
 const flow=page.locator('.event-flow');
 const source=flow.getByLabel('Flow source');
 await source.selectOption({index:1});
 await flow.getByLabel('Action preset').selectOption('Reward with sound');
 const cards=flow.locator('.flow-track button');
 const before=await cards.count();
 await flow.getByText('Attach actions').click();
 await expect(cards).toHaveCount(before+2);
 await flow.getByText('Test collect',{exact:true}).click();
 await expect(cards.last()).toContainText('Ran');
 await source.selectOption({index:2});
 await flow.getByText('Test collect',{exact:true}).click();
 await expect(cards.last()).toContainText('Different object');
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(cards).toHaveCount(before);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(cards).toHaveCount(before+2);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await open.click();
 await expect(cards).toHaveCount(before+2);
 const reward=cards.nth(before);
 await expect(reward).toContainText('Score +10');
 await cards.last().dragTo(reward);
 await expect(reward).toContainText('Play collect');
 await reward.press('Alt+ArrowDown');
 await expect(cards.last()).toContainText('Play collect');
 await expect(cards.last()).toBeFocused();
 await cards.last().click();
 await expect(page.getByRole('group',{name:'Rule '+(before+2),exact:true})).toBeFocused();
});

test('build a key-and-exit objective and simulate both events',async({page})=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:/Gem A/}).click();
 await page.getByText('Visual event flow',{exact:true}).click();
 const flow=page.locator('.event-flow');
 await flow.getByText('Build a key-and-exit objective',{exact:true}).click();
 await flow.getByLabel('Every collectible (2)').check();
 await flow.getByLabel('Exit to unlock').selectOption({label:'Exit'});
 await flow.getByRole('button',{name:'Create objective'}).click();
 await expect(page.getByLabel('Win at goal after collecting everything')).not.toBeChecked();
 await expect(page.getByLabel('Show named counters')).toBeChecked();
 const event=flow.getByLabel('Flow event');
 await event.selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test goal'}).click();
 await expect(flow.locator('.flow-track button').last()).toContainText('Counter condition unmet');
 await event.selectOption('collect');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test collect'}).click();
 await expect(flow.locator('.flow-outcome')).toContainText('keys 1');
 await event.selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test goal'}).click();
 await expect(flow.locator('.flow-track button').last()).toContainText('Counter condition unmet');
 await event.selectOption('collect');
 await flow.getByLabel('Flow source').selectOption({index:2});
 await flow.getByRole('button',{name:'Test collect'}).click();
 await expect(flow.locator('.flow-outcome')).toContainText('keys 2');
 await event.selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test goal'}).click();
 await expect(flow.locator('.flow-outcome')).toContainText('Won');
 const history=flow.getByRole('list',{name:'Event test history'});
 await expect(history.locator('li')).toHaveCount(5);
 await expect(history.locator('li')).toContainText([
  /Step 1 · goal.*Counter condition unmet/,
  /Step 2 · collect.*Gem A.*keys 1/,
  /Step 3 · goal.*Counter condition unmet.*keys 1/,
  /Step 4 · collect.*Gem B.*keys 2/,
  /Step 5 · goal.*keys 2.*Won/,
 ]);
 await flow.getByRole('button',{name:'Reset test'}).click();
 await expect(history).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(flow.getByText('No actions for this event yet.')).toBeVisible();
 await expect(page.getByLabel('Win at goal after collecting everything')).toBeChecked();
 await expect(page.getByLabel('Show named counters')).not.toBeChecked();
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 await expect(page.getByLabel('Win at goal after collecting everything')).not.toBeChecked();
 await expect(page.getByLabel('Show named counters')).toBeChecked();
 await event.selectOption('collect');
 await expect(flow.locator('.flow-track button')).toHaveCount(2);
 await expect(page.locator('footer')).toContainText('Saved on this device');
 await page.reload();
 await expect(page.getByLabel('Show named counters')).toBeChecked();
 await page.getByText('Visual event flow',{exact:true}).click();
 const reopened=page.locator('.event-flow');
 await reopened.getByText('Build a key-and-exit objective',{exact:true}).click();
 await expect(reopened.locator('.flow-track button')).toHaveCount(2);
 await reopened.getByLabel('Flow event').selectOption('goal');
 await expect(reopened.locator('.flow-track button')).toHaveCount(1);
 await expect(reopened.locator('.flow-track button').first()).toContainText('keys ≥ 2');
});

test('build a single-key objective and keep its counter visible',async({page})=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 await page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:/Gem A/}).click();
 await page.getByText('Visual event flow',{exact:true}).click();
 const flow=page.locator('.event-flow');
 await flow.getByText('Build a key-and-exit objective',{exact:true}).click();
 await flow.getByLabel('Key collectible').selectOption({label:'Gem B'});
 await flow.getByLabel('Exit to unlock').selectOption({label:'Exit'});
 await flow.getByRole('button',{name:'Create objective'}).click();
 await expect(page.getByLabel('Show named counters')).toBeChecked();
 await expect(flow.locator('span[aria-live="polite"]')).toContainText('named-counter HUD is on');
 await expect(flow.locator('.flow-track button')).toHaveCount(1);
 const event=flow.getByLabel('Flow event');
 await event.selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test goal'}).click();
 await expect(flow.locator('.flow-track button').first()).toContainText('Counter condition unmet');
 await event.selectOption('collect');
 const source=flow.getByLabel('Flow source');
 await source.selectOption({index:1});
 await flow.getByRole('button',{name:'Test collect'}).click();
 await expect(flow.locator('.flow-track button').first()).toContainText('Different object');
 await source.selectOption({index:2});
 await flow.getByRole('button',{name:'Test collect'}).click();
 await expect(flow.locator('.flow-outcome')).toContainText('keys 1');
 await event.selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await flow.getByRole('button',{name:'Test goal'}).click();
 await expect(flow.locator('.flow-outcome')).toContainText('Won');
});

test('stale guided-objective targets must be replaced before creating rules',async({page})=>{
 await page.goto('/?advanced');
 await page.getByRole('button',{name:'Load Treasure Run'}).click();
 const objects=page.getByRole('toolbar',{name:'Scene objects'});
 await objects.getByRole('button',{name:/Gem A/}).click();
 await page.getByText('Visual event flow',{exact:true}).click();
 const flow=page.locator('.event-flow');
 await flow.getByText('Build a key-and-exit objective',{exact:true}).click();
 await flow.getByLabel('Key collectible').selectOption({label:'Gem B'});
 await flow.getByLabel('Exit to unlock').selectOption({label:'Exit'});
 const sections=page.getByRole('toolbar',{name:'Inspector sections'});
 await objects.getByRole('button',{name:/Gem B/}).click();
 await sections.getByRole('button',{name:'Object',exact:true}).click();
 await page.getByRole('button',{name:'Delete entity',exact:true}).click();
 await sections.getByRole('button',{name:'Gameplay',exact:true}).click();
 await expect(flow.getByLabel('Key collectible').locator('option', {hasText:'Deleted collectible'})).toHaveCount(1);
 await expect(flow.getByRole('button',{name:'Create objective'})).toBeDisabled();
 await objects.getByRole('button',{name:/Exit/}).click();
 await sections.getByRole('button',{name:'Object',exact:true}).click();
 await page.getByRole('button',{name:'Delete entity',exact:true}).click();
 await sections.getByRole('button',{name:'Gameplay',exact:true}).click();
 await expect(flow.getByLabel('Exit to unlock').locator('option', {hasText:'Deleted exit'})).toHaveCount(1);
 await expect(flow.getByRole('button',{name:'Create objective'})).toBeDisabled();
});

test('guided objective choices remain touch-sized at a compact viewport',async({browser,browserName})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,...(browserName==='firefox'?{}:{isMobile:true})});
 try{
  const page=await context.newPage();
  await page.goto('/?advanced');
  await page.getByRole('button',{name:'Load Treasure Run'}).click();
  await page.getByText('Visual event flow',{exact:true}).click();
  const flow=page.locator('.event-flow');
  await flow.getByText('Build a key-and-exit objective',{exact:true}).click();
  const choice=flow.locator('label.objective-choice').nth(1);
  expect((await choice.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await choice.tap();
  await expect(choice.getByRole('radio')).toBeChecked();
 }finally{await context.close();}
});

test('guided objective avoids reusing a counter referenced only by an existing gate',async({page})=>{
 const project=skyTransitTemplate();project.logic={autoWin:true,rules:[]};
 await page.goto('/?advanced');
 await page.locator('header input[type=file]').setInputFiles({name:'gate-only-counter.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.getByRole('toolbar',{name:'Scene objects'}).getByRole('button',{name:/Transit key/}).click();
 await page.getByText('Visual event flow',{exact:true}).click();
 const flow=page.locator('.event-flow');
 await flow.getByText('Build a key-and-exit objective',{exact:true}).click();
 await flow.getByLabel('Key collectible').selectOption({label:'Transit key'});
 await flow.getByLabel('Exit to unlock').selectOption({label:'Arrival'});
 await flow.getByRole('button',{name:'Create objective'}).click();
 await expect(flow.locator('.flow-track button').first()).toContainText('keys2 · add 1');
 await flow.getByLabel('Flow event').selectOption('goal');
 await flow.getByLabel('Flow source').selectOption({index:1});
 await expect(flow.locator('.flow-track button').last()).toContainText('keys2 ≥ 1');
});
