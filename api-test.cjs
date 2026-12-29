if(!process.env.LAB_TEST_PORT)throw Error('Use npm test or npm run test:browser')
const testUrl='http://127.0.0.1:'+Number(process.env.LAB_TEST_PORT)+'/'
const assert=require('node:assert/strict')
;(async()=>{
 const user='user'+Date.now()
 const api=async(path,body,other='')=>{
 const res=await fetch(testUrl+'api/'+path,{headers:{'Tailscale-User-Login':user+other,'X-Knightlab':'1','Content-Type':'application/json'},method:body?'POST':'GET',body:body&&JSON.stringify(body)})
 assert.ok(res.ok);return res.json()
 }
 const game={id:crypto.randomUUID(),rev:1,elo:1200,side:'w',moves:['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8'],tags:Array(8).fill('Good')}
 let r=await api('game',game)
 assert.equal(r.game.result,'draw');assert.equal(r.player.elo,1008)
 r=await api('game',{...game,rev:2});assert.equal(r.player.elo,1008)
 r=await api('game',{...game,rev:3,tags:Array(8).fill('Blunder')});assert.equal(r.game.accuracy,90)
 r=await api('game',{...game,id:crypto.randomUUID(),practice:true});assert.equal(r.player.elo,1008);assert.equal(r.game.rated,false)
 r=await api('game',{...game,id:crypto.randomUUID(),moves:['e4'],end:'abandon'});assert.equal(r.game.result,'abandoned');assert.equal(r.player.elo,1008)
 r=await api('game',{...game,id:crypto.randomUUID(),moves:['e4','e5'],end:'resign'},'second');assert.equal(r.player.elo,992)
 const second=await api('stats',null,'second');assert.equal(second.games.length,1)
 const mine=await api('stats');assert.equal(mine.games.length,3);assert.ok(mine.leaders.find(l=>l.me).elo>second.leaders.find(l=>l.me).elo)
 console.log('Draw, Elo, duplicate, practice, abandoned, privacy and leaderboard tests passed')
})()
