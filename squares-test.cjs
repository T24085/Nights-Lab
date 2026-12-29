if(!process.env.LAB_TEST_PORT)throw Error('Run via node suite.cjs --browser')
const base='http://127.0.0.1:'+Number(process.env.LAB_TEST_PORT)+'/'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
async function geometry(page){
 return page.locator('#board button[data-s]').evaluateAll(squares=>squares.map(el=>{
  const {x,y,width,height}=el.getBoundingClientRect()
  return [el.dataset.s,x+scrollX,y+scrollY,width,height]
 }))
}
async function stable(page,source,target,touch){
 const before=await geometry(page)
 const first=await page.locator('#board [data-s]').first().elementHandle()
 assert.equal(before.length,64)
 const selector='[data-s='+source+']'
 if(touch)await page.tap(selector)
 else{
  await page.hover(selector)
  await page.mouse.down()
  assert.deepEqual(await geometry(page),before)
  await page.mouse.up()
 }
 assert.ok(await first.evaluate(el=>el.isConnected))
 await page.waitForSelector(selector+'.active')
 if(target)await page.waitForSelector('[data-s='+target+'].capture.target')
 assert.deepEqual(await geometry(page),before)
}
module.exports=stable
if(require.main===module)(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({hasTouch:true})
  p.setDefaultTimeout(5000)
  await p.route(base+'api/**',r=>r.continue({headers:{...r.request().headers(),'tailscale-user-login':'tile-test'}}))
  await p.route('**/www.youtube-nocookie.com/**',r=>r.fulfill({body:'video'}))
  await p.addInitScript(()=>{localStorage.knight=JSON.stringify({moves:['a4','h6','a5','h5','a6','h4'],side:'w',lesson:-1});localStorage.autoTalk='false'})
  await p.goto(base)
  await p.waitForSelector('#board .arrows')
  for(const width of [1440,1181,840,390,320]){
   await p.setViewportSize({width,height:900})
   await stable(p,'a6','b7',width<840)
   await stable(p,'g1',null,width<840)
   console.log('No selection movement at',width,'px')
  }
 }finally{await b.close()}
})()
