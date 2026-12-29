if(!process.env.LAB_TEST_PORT)throw Error('Run via node suite.cjs --browser')
const {chromium}=require('playwright'),assert=require('node:assert/strict')
async function check(){
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(8000)
  const base='http://127.0.0.1:'+Number(process.env.LAB_TEST_PORT)+'/'
  const uid='practice'+Date.now()
  await p.route(base+'api/**',r=>r.continue({headers:{...r.request().headers(),'tailscale-user-login':uid}}))
  await p.route('**/www.youtube-nocookie.com/**',r=>r.fulfill({body:'Video tested separately'}))
  await p.goto(base)
  await p.evaluate(()=>{localStorage.autoTalk='false';localStorage.knight=JSON.stringify({moves:['f3','e5','g4','Qh4#'],side:'b',lesson:-1})})
  await p.reload()
  await p.waitForSelector('#resultCard:not(:empty)')
  for(let i=0;i<2;i++){
   await p.click('#back')
   await p.click('#resume')
   await p.waitForSelector('#resign:visible')
   await p.click('#resign')
   await p.click('#modal button:first-of-type')
   await p.waitForFunction(()=>document.querySelector('#status').textContent==='Resigned')
  }
  await p.reload()
  await p.waitForSelector('#resultCard:not(:empty)')
  await p.click('#progress')
  await p.waitForSelector('.statGrid')
  const cards=await p.locator('.statGrid b').allTextContents()
  console.log('Main stats after repeated branches',cards)
  assert.equal(cards[0],'1');assert.equal(cards[1],'+16');assert.equal(cards[2],'100%');assert.equal(cards[4],'1')
  assert.equal(await p.innerText('#ratingNow'),'1016')
  await p.click('[data-tab=archive]');assert.equal(await p.locator('.ka-entry').count(),1)
  await p.click('[data-tab=practice]');assert.equal(await p.locator('.ka-entry').count(),2)
  await p.waitForFunction(async()=> (await (await fetch('/api/stats')).json()).games.every(g=>g.accuracy!=null))
  await p.click('#closeStats');await p.click('#progress');await p.waitForSelector('.ka-entry')
  await p.click('[data-tab=leaders]');assert.equal(await p.locator('#statContent article:nth-child(2) tbody tr').count(),1)
 }finally{await b.close()}
}
check()
