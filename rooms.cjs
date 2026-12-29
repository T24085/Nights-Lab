'use strict'
const {DatabaseSync}=require('node:sqlite')
const {randomUUID,randomBytes,randomInt,createHash}=require('node:crypto')
const {Chess}=require('chess.js')
const db=new DatabaseSync(process.env.KNIGHT_DB||__dirname+'/knightlab.sqlite')
db.exec(`
  PRAGMA busy_timeout=3000;
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS knight_rooms(
    id TEXT PRIMARY KEY, data TEXT NOT NULL,
    deadline INTEGER, pending INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS room_deadlines ON knight_rooms(deadline);
  CREATE INDEX IF NOT EXISTS room_reports ON knight_rooms(pending);
`)
const read=db.prepare('SELECT data,pending FROM knight_rooms WHERE id=?')
const write=db.prepare(`INSERT INTO knight_rooms(id,data,deadline,pending) VALUES(?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET data=excluded.data,deadline=excluded.deadline,pending=excluded.pending`)
const due=db.prepare('SELECT id FROM knight_rooms WHERE deadline<=? OR pending=1')
const reported=db.prepare('UPDATE knight_rooms SET pending=0 WHERE id=?')
const other=s=>s==='w'?'b':'w'
const secret=()=>randomBytes(32).toString('base64url')
const digest=t=>createHash('sha256').update(t).digest('hex')
const reporting=new Set()

class RoomError extends Error {
  constructor(status,message){super(message);this.status=status}
}
function requireThat(ok,status,message){
  if(!ok)throw new RoomError(status,message)
}
function playerName(name){
  const value=typeof name==='string'?name.trim():''
  requireThat(/^[\p{L}\p{M}\p{N} _.'’\-]{1,32}$/u.test(value),400,'Use 1–32 letters, numbers, spaces or simple punctuation for your name.')
  return value
}
function seat(room,token,login){
  requireThat(typeof token==='string'&&token.length===43,401,'A player token is required.')
  const key=digest(token)
  const side=['w','b'].find(s=>room.keys[s]===key&&room.logins[s]===login)
  requireThat(side,401,'This player token is invalid.')
  return side
}
function create(x,login,token){
  const {minutes=0,increment=0,color='random'}=x
  requireThat(['w','b','random'].includes(color),400,'Choose White, Black or random.')
  requireThat(Number.isInteger(minutes)&&minutes>=0&&minutes<=180&&
    Number.isInteger(increment)&&increment>=0&&increment<=60&&(!increment||minutes),
    400,'Invalid time control.')
  const side=color==='random'?['w','b'][randomInt(2)]:color
  const initial=minutes*60000
  return {id:randomUUID(),players:{w:null,b:null,[side]:playerName(x.name)},
    logins:{[side]:login},keys:{[side]:digest(token)},moves:[],fen:new Chess().fen(),
    turn:'w',minutes,increment,clocks:minutes?{w:initial,b:initial}:null,
    status:'waiting',winner:null,reason:'Waiting for opponent',offer:null,started:null,ended:null,tick:null}
}
// The stored clock is a snapshot at the last move. Polls never reset it.
function deadline(room){
  return room.status==='playing'&&room.clocks?room.tick+room.clocks[room.turn]:null
}
function snapshot(room,side,now,token){
  const {logins,keys,tick,...view}=room
  const end=deadline(room)
  if(end!==null)view.clocks={...room.clocks,[room.turn]:Math.max(0,end-Math.max(now,tick))}
  return {...view,side,now,token}
}
function finish(room,now,winner,reason){
  if(room.status==='playing'&&room.clocks){
    room.clocks[room.turn]=Math.max(0,deadline(room)-Math.max(now,room.tick))
  }
  Object.assign(room,{status:'ended',winner,reason,offer:null,ended:now})
}
function noMatingMaterial(fen,side){
  const pieces=new Chess(fen).board().flat().filter(p=>p&&p.type!=='k')
  const own=pieces.filter(p=>p.color===side)
  if(!own.length)return true
  if(own.length===1&&own[0].type==='n')
    return pieces.every(p=>p.color===side||p.type==='q')
  if(!own.every(p=>p.type==='b')||pieces.some(p=>'np'.includes(p.type)))return false
  const complex=p=>(p.square.charCodeAt(0)+Number(p.square[1]))%2
  return pieces.filter(p=>p.type==='b').every(p=>complex(p)===complex(own[0]))
}
function flag(room,now){
  const end=deadline(room)
  if(end===null||now<end)return false
  const winner=other(room.turn)
  if(noMatingMaterial(room.fen,winner))finish(room,end,null,'Timeout · insufficient material')
  else finish(room,end,winner,'Timeout')
  return true
}
function move(room,side,x,now){
  requireThat(x.ply===room.moves.length,409,'The board has changed. Refresh the position.')
  requireThat(room.turn===side,409,'Wait for your turn.')
  requireThat(typeof x.move==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x.move),400,'Invalid move format.')
  // Replay the whole line for repetition, castling rights and en passant.
  const game=new Chess()
  for(const san of room.moves)game.move(san,{strict:true})
  let played
  try{played=game.move(x.move)}catch{throw new RoomError(409,'Illegal move.')}
  requireThat(played.lan===x.move,409,'Illegal move.')
  if(room.clocks)room.clocks[side]=deadline(room)-now+room.increment*1000
  room.moves.push(played.san)
  room.fen=game.fen()
  room.turn=game.turn()
  room.tick=now
  if(room.offer===other(side))room.offer=null
  if(game.isCheckmate())finish(room,now,side,'Checkmate')
  else if(game.isDraw())finish(room,now,null,game.isStalemate()?'Stalemate':
    game.isThreefoldRepetition()?'Threefold repetition':game.isInsufficientMaterial()?'Insufficient material':'50-move rule')
}
function act(room,side,x,now){
  if(x.action==='cancel'){
    requireThat(room.status==='waiting',409,'This game has already started.')
    finish(room,now,null,'Canceled')
    return
  }
  requireThat(room.status==='playing',409,'This game is not in progress.')
  switch(x.action){
    case 'move': move(room,side,x,now);break
    case 'resign': finish(room,now,other(side),'Resigned');break
    case 'offer':
      requireThat(!room.offer,409,'There is already a draw offer.')
      room.offer=side
      break
    case 'accept':
    case 'decline':
      requireThat(room.offer===other(side),409,'There is no draw offer from your opponent.')
      if(x.action==='accept')finish(room,now,null,'Draw agreed')
      else room.offer=null
      break
    default:throw new RoomError(400,'Invalid action.')
  }
}
function record(room){
  const pending=room.status==='ended'&&room.started!==null
  write.run(room.id,JSON.stringify(room),deadline(room),Number(pending))
  return pending
}
async function report(room){
  if(!module.exports.onFinish||reporting.has(room.id))return
  reporting.add(room.id)
  try{
    const result=await module.exports.onFinish(snapshot(room,null,Date.now()),room.logins)
    if(result!==false)reported.run(room.id)
  }catch(err){console.warn('Game archive will retry:',err.message)}
  finally{reporting.delete(room.id)}
}
// One synchronous transition per HTTP request. No await between the read,
// legality check and SQLite write. A disconnected clock is still adjudicated.
function handle(x,login){
  const now=Date.now()
  if(x.action==='create'){
    const token=secret(),room=create(x,login,token)
    record(room)
    return snapshot(room,seat(room,token,login),now,token)
  }
  requireThat(typeof x.id==='string'&&/^[0-9a-f-]{36}$/.test(x.id),400,'Invalid invite link.')
  const row=read.get(x.id)
  requireThat(row,404,'Invite not found.')
  const room=JSON.parse(row.data)
  if(x.action==='join'){
    requireThat(room.status==='waiting',409,'This invite is no longer open.')
    const side=room.players.w?'b':'w'
    const token=secret()
    room.players[side]=playerName(x.name)
    room.keys[side]=digest(token)
    room.logins[side]=login
    Object.assign(room,{status:'playing',reason:'In progress',started:now,tick:now})
    record(room)
    return snapshot(room,side,now,token)
  }
  const side=x.action==='state'&&!x.token?null:seat(room,x.token,login)
  const stamp=Math.max(now,room.tick||0)
  let pending=row.pending
  if(flag(room,stamp))pending=record(room)
  else if(x.action!=='state'){
    act(room,side,x,stamp)
    pending=record(room)
  }
  if(pending)void report(room)
  return snapshot(room,side,stamp)
}
setInterval(()=>{
  try{
    const now=Date.now()
    for(const {id} of due.all(now)){
      const row=read.get(id),room=JSON.parse(row.data)
      if(flag(room,now))record(room)
      if(room.status==='ended')void report(room)
    }
  }catch(err){console.warn('Room timer will retry:',err.message)}
},5000).unref()

module.exports=async function rooms(req,res){
  const send=(status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
  try{
    requireThat(req.method==='POST',405,'POST required.')
    const login=req.headers['tailscale-user-login']
    requireThat(login||!req.headers['x-forwarded-for'],403,'Tailscale identity required.')
    requireThat(req.headers['x-knightlab']==='1'&&req.headers['content-type']?.split(';')[0]==='application/json',400,'JSON required.')
    const bytes=[]
    let size=0
    for await(const part of req){
      size+=part.length
      requireThat(size<=4096,413,'Request too large.')
      bytes.push(part)
    }
    let x
    try{x=JSON.parse(Buffer.concat(bytes).toString('utf8'))}catch{throw new RoomError(400,'Invalid JSON.')}
    requireThat(x&&typeof x==='object'&&!Array.isArray(x),400,'Invalid request.')
    send(200,handle(x,login||'local'))
  }catch(err){
    if(err instanceof RoomError)return send(err.status,{error:err.message})
    console.error('Room request failed:',err.message)
    send(500,{error:'Could not update your game. Please retry.'})
  }
}
