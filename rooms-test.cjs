'use strict'
// Run standalone, always against a fresh in-memory DB and an ephemeral loopback port.
process.env.KNIGHT_DB=':memory:'
const http=require('node:http')
const assert=require('node:assert/strict')
const rooms=require('./rooms.cjs')
const server=http.createServer(rooms)
const host='host@example.test',guest='guest@example.test'
const stamp=Date.now
let now=stamp()
Date.now=()=>now
let reports=[]
rooms.onFinish=(room,logins)=>{reports.push({room,logins})}

async function api(body,login=host,status=200){
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/room',{
    method:'POST',headers:{'Content-Type':'application/json','X-Knightlab':'1','Tailscale-User-Login':login},
    body:JSON.stringify(body)
  })
  const value=await response.json()
  assert.equal(response.status,status,value.error||'Unexpected response')
  for(const hidden of ['logins','keys','tick'])assert.equal(hidden in value,false)
  if(!['create','join'].includes(body.action))assert.equal('token'in value,false)
  if(status!==200)assert.ok(value.error)
  return value
}
const create=(options={})=>api({action:'create',name:'Taylor',color:'w',...options})
const join=(id,login=guest,status=200)=>api({action:'join',id,name:'Alex'},login,status)
function playAs(player,login){
  return (action='state',params={},expected=200)=>api({action,token:player.token,id:player.id,...params},login,expected)
}
async function game(options={}){
  const a=await create(options)
  const b=await join(a.id)
  return {id:a.id,w:playAs(a,host),b:playAs(b,guest)}
}
async function line(room,moves){
  let state,ply=0
  for(const move of moves.split(' ')){
    state=await room[ply%2?'b':'w']('move',{move,ply})
    ply++
  }
  return state
}
async function test(){
  await api({action:'create',name:'<script>'},host,400)
  await api({action:'create',name:'a',minutes:-1},host,400)
  await api({action:'create',name:'a',minutes:0,increment:5},host,400)
  const a=await create({color:'b',minutes:3,increment:2})
  assert.equal(a.status,'waiting')
  assert.equal(a.side,'b')
  const {id}=a
  const black=playAs(a,host)
  await black('move',{ply:0,move:'e2e4'},409)
  now+=90000
  const preview=await api({action:'state',id},guest)
  assert.equal(preview.side,null)
  assert.deepEqual(preview.clocks,{w:180000,b:180000})
  const b=await join(id)
  assert.equal(b.side,'w')
  assert.equal(b.started,now)
  const white=playAs(b,guest)
  await join(id,host,409)
  await api({action:'state',id,token:a.token},guest,401)
  await api({action:'move',id,move:'e2e4',ply:0},host,401)
  await api({action:'move',id,token:'z'.repeat(43),move:'e2e4',ply:0},host,401)
  await black('move',{move:'e7e5',ply:0},409)
  await white('move',{move:'e2e5',ply:0},409)
  await white('move',{move:'e2e4q',ply:0},409)
  await white('move',{move:'e2e4',ply:1},409)
  now+=15500
  assert.equal((await white()).clocks.w,164500)
  now+=1500
  const position=await white('move',{move:'e2e4',ply:0})
  assert.deepEqual(position.moves,['e4'])
  assert.deepEqual(position.clocks,{w:165000,b:180000})
  now+=1000
  assert.deepEqual((await black()).clocks,{w:165000,b:179000})
  await black('offer')
  await black('accept',{},409)
  await white('decline')
  await white('offer')
  now+=5900
  const answer=await black('move',{move:'e7e5',ply:1})
  assert.equal(answer.offer,null)
  assert.equal(answer.clocks.b,175100)
  now+=165100
  const flag=await white('move',{move:'g1f3',ply:2})
  assert.equal(flag.reason,'Timeout')
  assert.equal(flag.winner,'b')
  assert.equal(flag.ended,now-100)
  assert.equal(flag.clocks.w,0)
  assert.equal(flag.moves.length,2)
  assert.deepEqual((await black()).clocks,flag.clocks)
  assert.equal(reports.length,1)
  assert.deepEqual(reports[0].logins,{w:guest,b:host})
  assert.equal(reports[0].room.side,null)
  assert.equal(reports[0].room.token,undefined)
  const pending=await create()
  const canceled=await playAs(pending,host)('cancel')
  assert.equal(canceled.reason,'Canceled')
  await join(pending.id,guest,409)
  assert.equal(reports.length,1)
  const draw=await game()
  await draw.w('offer')
  assert.equal((await draw.b('accept')).reason,'Draw agreed')
  const checkmate=await game()
  const result=await line(checkmate,'f2f3 e7e5 g2g4 d8h4')
  assert.equal(result.reason,'Checkmate')
  assert.equal(result.winner,'b')
  assert.deepEqual(result.moves,['f3','e5','g4','Qh4#'])
  assert.equal(result.clocks,null)
  await checkmate.w('resign',{},409)
  const repetition=await line(await game(),'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')
  assert.equal(repetition.reason,'Threefold repetition')
  assert.equal(repetition.winner,null)
  const enPassant=await line(await game(),'e2e4 a7a6 e4e5 d7d5 e5d6')
  assert.equal(enPassant.moves.at(-1),'exd6')
  const castled=await line(await game(),'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1')
  assert.equal(castled.moves.at(-1),'O-O')
  const promoted=await line(await game(),'a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2 b7a8n')
  assert.equal(promoted.moves.at(-1),'bxa8=N')
  const same=await create()
  const sameOther=await join(same.id,host)
  assert.notEqual(same.token,sameOther.token)
  assert.equal((await playAs(sameOther,host)()).side,'b')
  let attempts=0
  rooms.onFinish=()=>++attempts>1
  const resigned=await playAs(sameOther,host)('resign')
  assert.equal(resigned.winner,'w')
  assert.equal(resigned.reason,'Resigned')
  await playAs(same,host)()
  await playAs(same,host)()
  assert.equal(attempts,2)
  console.log('Rooms passed: private seats, same-account invites, reconnect, clocks and increment, move legality, timeout, draw offers, repetition, resignation, mate, castling, promotion, en passant and result retries.')
}
server.listen(0,'127.0.0.1',async()=>{
  try{await test()}catch(error){console.error(error);process.exitCode=1}
  finally{Date.now=stamp;server.close()}
})
