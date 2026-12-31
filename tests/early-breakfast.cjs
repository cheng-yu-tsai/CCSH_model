const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:800,height:600}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  // The app's mini-map translates by the live walking position each frame.
  // Read that public rendering state to stop inside the narrow east corridor.
  await page.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,translate=proto.translate
   proto.translate=function(x,y){
    if(this.canvas.id==='map')window.breakfastTestPosition=[x,y]
    return translate.call(this,x,y)
   }
  })
  await page.goto(pathToFileURL(path.join(process.cwd(),'index.html')).href,{timeout:90000})

  const start=page.locator('#startBreakfast')
  const hud=page.locator('#breakfast-game')
  const action=hud.locator('[data-action]')
  assert.ok(await start.isVisible(),'game entry must be visible on desktop')
  await start.click()
  await hud.waitFor({state:'visible'})
  assert.equal(await start.isVisible(),false,'entry hides during game')
  assert.match(await hud.innerText(),/早餐/)
  assert.equal(await hud.getAttribute('data-alert-level'),'white')
  await page.waitForTimeout(1250)
  assert.equal(await hud.getAttribute('data-alert-level'),'white','spawn point stays unnoticed while idle')

  // The opening view faces the side-gate handoff. Walk into interaction range
  // through the live collision system; do not inject the player's position.
  const collect=async()=>{
   await page.keyboard.down('w')
   try{
    await page.waitForFunction(()=>{
     const button=document.querySelector('#breakfast-game [data-action]')
     return button&&!button.disabled
    },null,{timeout:15000})
   }finally{await page.keyboard.up('w')}
   assert.ok(await action.isEnabled(),'breakfast can be collected at the gate')
   await page.keyboard.press('f')
   await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.phase==='carry')
   assert.equal(await action.isVisible(),false,'breakfast cannot be collected twice')
  }
  await collect()
  assert.equal(await hud.getAttribute('data-alert-level'),'yellow')
  assert.match(await hud.innerText(),/同學，等一下/)
  assert.match(await hud.locator('[data-routes]').innerText(),/紅磚步道.*有頂寬坡/)

  // The player can keep moving after the warning and reach a genuine mapped
  // escape route before the red alert. Running back north follows the wide ramp.
  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  try{
   await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.phase==='won',null,{timeout:6000})
  }finally{
   await page.keyboard.up('s')
   await page.keyboard.up('Shift')
  }
  assert.equal(await hud.getAttribute('data-detected'),'false')
  assert.match(await hud.innerText(),/主線成功/)

  // The east choice is a separate, narrow path at z≈53.43 that joins the
  // red-brick bike route. Test it with the same walking/collision code.
  const runEast=async expected=>{
   await page.keyboard.down('w')
   try{
    await page.waitForFunction(()=>window.breakfastTestPosition?.[1]>=53.25,null,{timeout:15000})
   }finally{await page.keyboard.up('w')}
   await page.keyboard.down('Shift')
   await page.keyboard.down('a')
   try{
    await page.waitForFunction(phase=>document.querySelector('#breakfast-game')?.dataset.phase===phase,expected,{timeout:15000})
   }finally{
    await page.keyboard.up('a')
    await page.keyboard.up('Shift')
   }
  }
  const restart=async()=>{
   await hud.locator('[data-restart]').click()
   await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.phase==='seek')
   assert.ok(await hud.isVisible(),'restart keeps the encounter active')
  }
  const waitForRed=async()=>{
   try{
    await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.alertLevel==='red',null,{timeout:25000})
   }catch(error){
    console.error('Red-alert state',await page.evaluate(()=>{
     const hud=document.querySelector('#breakfast-game')
     return {phase:hud?.dataset.phase,alert:hud?.dataset.alertLevel,visible:hud?.dataset.visible,
      clock:hud?.querySelector('[data-clock]')?.textContent,position:window.breakfastTestPosition,
      title:hud?.querySelector('[data-title]')?.textContent}
    }))
    throw error
   }
  }
  await restart()
  await collect()
  await runEast('won')
  assert.equal(await hud.getAttribute('data-detected'),'false','east route preserves the stealth win')

  // Let the guard see the player, then use the east exit. This is a distinct
  // outcome from the unseen win even if the player gets clear of the guard.
  await restart()
  await collect()
  await waitForRed()
  assert.equal(await hud.getAttribute('data-detected'),'true')
  await runEast('escaped')
  assert.match(await hud.innerText(),/甩開追兵/)
  assert.equal(await hud.getAttribute('data-detected'),'true')

  await restart()
  await collect()
  await waitForRed()
  await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.phase==='caught',null,{timeout:25000})
  assert.equal(await hud.getAttribute('data-detected'),'true')
  const plead=hud.locator('[data-plead]')
  assert.ok(await plead.isVisible(),'the excuse appears only after capture')
  await plead.click()
  await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.phase==='pleaded')
  assert.match(await hud.innerText(),/隱藏任務/)

  // With no breakfast in hand, an idle standing player is eventually seen as
  // the white-state patrol reaches the starting fork. Crouching at the same
  // spot must stay hidden through that patrol pass. Use the in-game clock,
  // which tracks simulated time even when software rendering is slow.
  await restart()
  await page.waitForFunction(()=>document.querySelector('#breakfast-game')?.dataset.alertLevel==='yellow',null,{timeout:45000})
  assert.equal(await hud.getAttribute('data-visible'),'true','standing player enters patrol sight')
  await restart()
  await page.keyboard.press('c')
  assert.equal(await hud.locator('[data-crouch]').getAttribute('aria-pressed'),'true')
  await page.waitForFunction(()=>{
   const clock=document.querySelector('#breakfast-game [data-clock]')?.textContent
   return clock&&clock>='07:55:32'
  },null,{timeout:45000})
  assert.equal(await hud.getAttribute('data-alert-level'),'white','crouch hides through the patrol pass')

  await hud.locator('[data-exit]').click()
  await hud.waitFor({state:'hidden'})
  assert.ok(await start.isVisible(),'exit restores the game entry')

  await page.setViewportSize({width:390,height:844})
  assert.ok(await start.isVisible(),'game entry must remain visible on mobile')
  await start.click()
  await hud.waitFor({state:'visible'})
  await hud.locator('[data-exit]').click()
  assert.deepEqual(errors,[])
  console.log('Early breakfast patrol stealth, both exits, red escape, capture, excuse and mobile entry passed')
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
