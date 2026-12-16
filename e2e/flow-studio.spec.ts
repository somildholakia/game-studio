import {expect,test} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import {copyFile} from 'node:fs/promises'

test('drag into the flow, reorder, undo, reload, and finish the exported game offline',async({page},info)=>{
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/')
 const steps=page.locator('[data-row]')
 await expect(steps).toHaveCount(3)
 await page.getByRole('button',{name:'Show a sign',exact:true}).dragTo(page.getByLabel('Insert at position 3'))
 await expect(steps.nth(2)).toContainText('Show a sign')
 await steps.nth(2).dragTo(page.getByLabel('Insert at position 1'))
 await expect(steps.first()).toContainText('Show a sign')
 await page.getByLabel('Undo',{exact:true}).click()
 await expect(steps.nth(2)).toContainText('Show a sign')
 await page.reload()
 await expect(steps).toHaveCount(4)
 await page.getByRole('button',{name:'Game rules'}).click()
 await expect(steps).toContainText('Give points')
 await page.getByLabel('Export game').click()
 const pending=page.waitForEvent('download')
 await page.getByText('Download playable game').click()
 const file=info.outputPath('flow.html')
 await copyFile((await (await pending).path())!,file)
 await page.context().setOffline(true)
 await page.goto(pathToFileURL(file).href)
 await expect(page.getByText('Collect 3 gems and reach the portal.')).toBeVisible()
 await page.keyboard.down('w')
 try{await expect(page.getByText('You won!')).toBeVisible({timeout:20000})}
 finally{await page.keyboard.up('w')}
 await expect(page.getByText(/30 pts/)).toBeVisible()
 expect(errors).toEqual([])
})
test('tap to insert and configure steps at phone width',async({page})=>{
 await page.setViewportSize({width:390,height:800})
 await page.goto('/')
 await page.getByLabel('Insert at position 2').click()
 await page.getByRole('button',{name:'Jump a hurdle',exact:true}).click()
 await page.locator('[data-row]').nth(1).click()
 await page.getByRole('slider',{name:'Height'}).press('End')
 await page.getByLabel('Close settings').click()
 await expect(page.locator('[data-row]').nth(1)).toContainText('High hurdle')
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
