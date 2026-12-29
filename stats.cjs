const {DatabaseSync}=require('node:sqlite')
const {Chess}=require('chess.js')
const {createHash}=require('node:crypto')
const db=new DatabaseSync(process.env.KNIGHT_DB||__dirname+'/knightlab.sqlite')
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS players(uid TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,elo INTEGER DEFAULT 1000);
CREATE TABLE IF NOT EXISTS games(uid TEXT,id TEXT,rev INTEGER,doc TEXT,PRIMARY KEY(uid,id));
CREATE INDEX IF NOT EXISTS byplayer ON games(uid);`)
const run=(sql,...args)=>db.prepare(sql).run(...args)
const get=(sql,...args)=>db.prepare(sql).get(...args)
const all=(sql,...args)=>db.prepare(sql).all(...args)
const hash=x=>createHash('sha256').update(x).digest('hex')
const tags=['Best','Good','Inaccuracy','Mistake','Blunder']
function check(ok){if(!ok)throw Error('Invalid request')}
function save(uid,x,grading=false){
 check(/^[a-f0-9-]{36}$/.test(x.id)&&Number.isSafeInteger(x.rev)&&x.rev>0)
 const row=get('SELECT * FROM games WHERE uid=? AND id=?',uid,x.id)
 const old=row&&JSON.parse(row.doc)
 if(grading){
   check(old&&old.result!=='active')
   x={...old,tags:old.tags.map((t,i)=>t||x.tags[i]),rev:row.rev}
 }else if(row&&row.rev>=x.rev)return old
 check(['w','b'].includes(x.side)&&(grading&&old.mode==='Friend'||Number.isInteger(x.elo)&&x.elo>=400&&x.elo<=3100))
 check(Array.isArray(x.moves)&&x.moves.length<=1800&&Array.isArray(x.tags))
 const board=new Chess()
 for(const move of x.moves){
  check(typeof move==='string'&&move.length<=10&&!board.isGameOver())
  check(board.move(move,{strict:true}).san===move)
 }
 const same=old&&JSON.stringify(old.moves)===JSON.stringify(x.moves)
 if(old&&old.result!=='active'&&!same)return old
 const now=Date.now(),finished=old&&old.result!=='active'
 let result='active',reason='In progress'
 if(board.isCheckmate()){result=board.turn()===x.side?'loss':'win';reason='Checkmate'}
 else if(board.isDraw()){result='draw';reason=board.isStalemate()?'Stalemate':board.isThreefoldRepetition()?'Repetition':board.isInsufficientMaterial()?'Insufficient material':'50-move rule'}
 else if(x.end==='timeout'&&x.clock){
  const pieces=board.board().flat().filter(p=>p&&p.type!=='k')
  const other=pieces.filter(p=>p.color!==board.turn())
  const draw=!other.length||(pieces.length===1&&'bn'.includes(other[0].type))
  result=draw?'draw':board.turn()===x.side?'loss':'win'
  reason=draw?'Timeout · insufficient material':'Timeout'
 }
 else if(x.end==='resign'&&(x.moves.length||x.clock||x.cup)){result='loss';reason='Resigned'}
 else if(x.end==='abandon'){result='abandoned';reason='Unfinished'}
 const elo=old?Math.min(old.elo,x.elo):x.elo
 const practice=!!(old?.practice||x.practice)
 const assisted=!!(old?.assisted||x.assisted)
 const rated=!practice&&['win','loss','draw'].includes(result)
 const before=get('SELECT elo FROM players WHERE uid=?',uid).elo
 const expected=1/(1+10**((elo-before)/400))
 const delta=rated?Math.round(32*(({win:1,loss:0,draw:.5})[result]-expected)):0
 const after=before+delta
 const grades=x.moves.map((m,i)=>finished&&old.tags[i]?old.tags[i]:tags.includes(x.tags[i])?x.tags[i]:same?old.tags[i]:null)
 const counts=Object.fromEntries(tags.map(t=>[t,0]))
 const own=grades.filter((t,i)=>i%2===((finished?old.side:x.side)==='w'?0:1))
 let points=0
 for(const t of own)if(t){counts[t]++;points+=[100,90,65,35,0][tags.indexOf(t)]}
 const accuracy=own.length&&own.every(Boolean)?Math.round(points/own.length):null
 const doc=finished?{...old,tags:grades,counts,accuracy}:{id:x.id,mode:['Tournament','Bullet','Blitz','Rapid','Classical','Training'].includes(x.mode)?x.mode:'Training',round:x.cup?.round||null,tc:String(x.tc||'0+0').slice(0,8),side:x.side,moves:x.moves,elo,result,reason,assisted,practice,rated,before,after,tags:grades,counts,accuracy,opening:String(x.opening||'Free play').slice(0,75),started:old?.started||Math.min(now,Number(x.started)||now),ended:result==='active'?null:now}
 db.exec('BEGIN IMMEDIATE')
 try{
  if(!finished&&rated)run('UPDATE players SET elo=? WHERE uid=?',after,uid)
  run('INSERT OR REPLACE INTO games VALUES(?,?,?,?)',uid,x.id,x.rev,JSON.stringify(doc))
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 return doc
}
module.exports=async(req,res,path)=>{
 const send=(data,status=200)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
 try{
 const login=req.headers['tailscale-user-login']
 const uid=hash(login||'local')
 if(!login&&req.headers['x-forwarded-for'])return send({error:'Tailscale user identity required.'},403)
 if(!get('SELECT uid FROM players WHERE uid=?',uid))run('INSERT OR IGNORE INTO players(uid,name) VALUES(?,?)',uid,'Player '+uid.slice(0,8))
 const player=()=>get('SELECT name,elo FROM players WHERE uid=?',uid)
 if(req.method==='GET'&&path==='api/stats'){
 const games=all('SELECT doc FROM games WHERE uid=? ORDER BY rowid',uid).map(r=>JSON.parse(r.doc)).sort((a,b)=>(a.ended||Infinity)-(b.ended||Infinity))
 const leaders=all(`SELECT p.uid,p.name,p.elo,count(*) games,sum(json_extract(g.doc,'$.result')='win') wins FROM players p JOIN games g ON p.uid=g.uid WHERE json_extract(g.doc,'$.rated')=1 GROUP BY p.uid ORDER BY p.elo DESC,games DESC,p.name`).map(({uid:key,...r})=>({...r,me:uid===key}))
 return send({player:player(),games,leaders})
 }
 check(req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers['x-knightlab']==='1')
 let body=''
 for await(const part of req){body+=part;check(body.length<100000)}
 const x=JSON.parse(body)
 if(path==='api/name'){
 const name=String(x.name||'').trim()
 check(/^[\p{L}\p{N} _.-]{2,24}$/u.test(name))
 if(get('SELECT uid FROM players WHERE name=? AND uid<>?',name,uid))return send({error:'That name is taken.'},409)
 run('UPDATE players SET name=? WHERE uid=?',name,uid)
 return send(player())
 }
 if(path==='api/grades')return send(save(uid,{...x,rev:1},true))
 if(path==='api/game'){const game=save(uid,x);return send({player:player(),game})}
 return send({},404)
 }catch(e){console.error(e.message);send({error:'Could not save. Check the entry and try again.'},400)}
}

// Friend games are archived separately from the Stockfish rating pool.
module.exports.archiveRoom=(room,logins)=>{
 const seen=new Set()
 for(const side of ['w','b']){
  const uid=hash(logins[side])
  if(seen.has(uid))continue
  seen.add(uid)
  if(!get('SELECT uid FROM players WHERE uid=?',uid))run('INSERT OR IGNORE INTO players(uid,name) VALUES(?,?)',uid,'Player '+uid.slice(0,8))
  const before=get('SELECT elo FROM players WHERE uid=?',uid).elo
  const game={id:room.id,side,mode:'Friend',opponent:room.players[side==='w'?'b':'w'],tc:room.minutes+'+'+room.increment,
    moves:room.moves,elo:null,result:!room.winner?'draw':room.winner===side?'win':'loss',reason:room.reason,
    assisted:false,practice:false,rated:false,before,after:before,tags:room.moves.map(()=>null),
    counts:Object.fromEntries(tags.map(t=>[t,0])),accuracy:null,opening:'Friend match',started:room.started,ended:room.ended}
  run('INSERT OR IGNORE INTO games VALUES(?,?,?,?)',uid,room.id,1,JSON.stringify(game))
 }
}
