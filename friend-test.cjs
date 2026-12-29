if(!process.env.LAB_TEST_PORT)throw Error('Use npm test or npm run test:browser')
const testUrl='http://127.0.0.1:'+Number(process.env.LAB_TEST_PORT)+'/'
const {chromium}=require('playwright'),a=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const base=testUrl
 const id='pair'+Date.now()
 const make=async(name,width)=>{
 const p=await b.newPage({viewport:{width,height:844},hasTouch:true})
 await p.route(testUrl+'api/**',r=>r.continue({headers:{...r.request().headers(),'tailscale-user-login':id+name}}))
 await p.route('**/www.youtube-nocookie.com/**',r=>r.fulfill({body:'video'}))
 p.on('pageerror',console.error)
 p.setDefaultTimeout(8500)
 return p
 }
 const w=await make('host',1400),g=await make('guest',390)
 await w.goto(base+'?room=new')
 await w.fill('#kr-name','Host')
 await w.selectOption('#kr-color','w')
 await w.click('.kr-create button')
 await w.waitForSelector('#kr-link')
 await g.goto(await w.inputValue('#kr-link'))
 await g.fill('#kr-name','Guest')
 await g.click('.kr-join button')
 await w.waitForSelector('.kr-resign')
 await require('./squares-test.cjs')(w,'e2',null,true);await w.tap('[data-s=e4]')
 await g.waitForSelector('[data-s=e4] img')
 await require('./squares-test.cjs')(g,'e7',null,true);await g.tap('[data-s=e5]')
 await w.waitForSelector('[data-s=e5] img')
 await g.reload();await g.waitForSelector('.kr-resign')
 await w.click('[data-action=offer]')
 await g.click('[data-action=accept]')
 await w.waitForSelector('text=Draw',{state:'visible'})
 for(const p of [w,g]){
 const read=async path=>p.evaluate(async path=>(await fetch('/api/'+path)).json(),path)
 const {games}=await read('stats')
 a.equal(games.length,1);a.equal(games[0].mode,'Friend');a.equal(games[0].result,'draw')
 a.equal(games[0].rated,false);a.deepEqual(games[0].moves,['e4','e5'])
 console.log(games[0].side,games[0].opponent,games[0].result)
 await p.goto(base)
 await p.waitForFunction(async()=>Number.isFinite((await(await fetch('/api/stats')).json()).games[0].accuracy))
 }
 }finally{await b.close()}
})()
