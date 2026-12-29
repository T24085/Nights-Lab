import {markSelection} from './selection.js'
import { Chess } from './chess.js'
import { clickPiece } from './sound.js'

const color = side => side === 'w' ? 'White' : 'Black'
const other = side => side === 'w' ? 'b' : 'w'
const validID = id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
const urlFor = id => location.origin + location.pathname + (id ? '?room=' + id : '')
const key = id => 'chess.seat.' + id
const nameInput = '<label for="kr-name">Display name</label><input id="kr-name" autocomplete="nickname" maxlength="32" required pattern=".*\\S.*" placeholder="Your name">'
const duration = ({minutes,increment}) => minutes ? minutes + ' min' + (increment ? ' + ' + increment + 's' : '') : 'Untimed'
function clockText(ms){
 if(ms == null)return '∞'
 if(ms < 10000)return (Math.ceil(ms / 100)/10).toFixed(1)
 const seconds = Math.ceil(ms/1000)
 return Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0')
}
async function request(payload,signal){
 const res = await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json','X-Knightlab':'1'},body:JSON.stringify(payload),signal})
 const data = await res.json()
 if(!res.ok)throw Object.assign(new Error(data.error || 'Unable to reach game.'),{status:res.status})
 return data
}

export function initRoom(el){
 let id = new URL(location.href).searchParams.get('room')
 let token = validID(id) ? localStorage.getItem(key(id)) : null
 let state, game = new Chess(), perspective='w', selected, drag, busy=false, poll, anchor=0, timer, controller
 let lastMove, signature, disconnected=false
 const $ = selector => el.querySelector(selector)
 el.classList.add('kr-room','kr-setup')
 const playerBar = role => '<div class="row kr-player" data-player="'+role+'"><img alt=""><b></b><small></small><time></time></div>'
 el.innerHTML = '<section>'+playerBar('away')+'<div id="board" aria-label="Chess board"></div>'+playerBar('home')+'</section>'+
 '<aside class="kr-sidebar"><article class="kr-panel"><div class="kr-top"><label>FRIEND MATCH</label><a class="kr-home">Back to solo</a></div>'+
 '<div class="kr-content"></div><p class="kr-error" role="alert"></p></article>'+
 '<article class="kr-record" hidden><div class="kr-top"><label>MOVES</label><button class="kr-pgn">Save PGN</button></div><div class="kr-moves"></div></article></aside>'+
 '<dialog class="kr-dialog"></dialog>'
 const panel = $('.kr-content'), board = $('#board'), modal = $('.kr-dialog')
 $('.kr-home').href=urlFor()
 if(document.getElementById('homeLink')?.hidden===false)$('.kr-home').hidden=true
 const note = message => $('.kr-error').textContent=message
 const ownTurn = () => !busy && !disconnected && state?.status==='playing' && state.side===state.turn && !modal.open
 function paint(){
   const legal = selected ? game.moves({square:selected,verbose:true}) : []
   board.classList.toggle('kr-locked',!ownTurn())
   const positionKey=perspective+' '+game.fen()
   if(board.dataset.position===positionKey){
     markSelection(board,selected,legal.map(m=>m.to),drag?.img)
     return
   }
   board.dataset.position=positionKey
   let html=''
   for(let i=0;i<64;i++){
     const j=perspective==='w'?i:63-i
     const square='abcdefgh'[j%8]+(8-Math.floor(j/8)), piece=game.get(square)
     const classes=[(i%8+Math.floor(i/8))%2?'dark':'',lastMove&&[lastMove.from,lastMove.to].includes(square)?'last':'',selected===square?'active':'',legal.some(m=>m.to===square)?'target':'',piece?'capture':'']
     const description = piece ? ' '+color(piece.color)+' '+({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'})[piece.type] : ''
     html+='<button type="button" data-s="'+square+'" aria-label="'+square+description+'" class="'+classes.join(' ')+'">'+
       (piece?'<img draggable="false" alt="" src="'+piece.color+piece.type.toUpperCase()+'.svg">':'')+
       (i%8?'':'<i>'+square[1]+'</i>')+(i<56?'':'<u>'+square[0]+'</u>')+'</button>'
   }
   board.innerHTML=html
 }
 function choose(square){
   if(!ownTurn()||!square)return
   if(game.get(square)?.color===perspective){selected=square;paint();return}
   const moves=selected ? game.moves({square:selected,verbose:true}).filter(m=>m.to===square) : []
   selected=null
   if(moves.length>1){
     const ply=state.moves.length
     confirmChoice('Promote pawn',['Queen','Rook','Bishop','Knight'],i=>{
       const m=moves.find(m=>m.promotion==='qrbn'[i])
       if(m&&ownTurn()&&state.moves.length===ply)send('move',{move:m.lan})
     })
   }else if(moves.length)send('move',{move:moves[0].lan})
   paint()
 }
 board.onpointerdown=e=>{
   if(!ownTurn()||!e.isPrimary||e.button!==0)return
   const square=e.target.closest('[data-s]')?.dataset.s
   if(!square)return
   choose(square)
   if(selected===square){
     const img=board.querySelector('.active img')
     drag={id:e.pointerId,img,x:e.clientX,y:e.clientY}
     board.setPointerCapture(e.pointerId)
   }
 }
 board.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return
   drag.img.parentNode.style.zIndex='4'
   drag.img.style.transform='translate('+(e.clientX-drag.x)+'px,'+(e.clientY-drag.y)+'px)'
 }
 board.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return
   drag=null
   const square=document.elementFromPoint(e.clientX,e.clientY)?.closest('#board [data-s]')?.dataset.s
   if(square&&square!==selected)choose(square)
   paint()
 }
 board.onlostpointercapture=()=>{if(drag){drag=null;paint()}}
 board.onclick=e=>{
   if(e.detail!==0)return
   const square=e.target.closest('[data-s]')?.dataset.s
   choose(square)
   if(square)board.querySelector('[data-s="'+square+'"]')?.focus()
 }
 function confirmChoice(title,options,callback){
   modal.innerHTML='<h3></h3>'
   modal.querySelector('h3').textContent=title
   ;[...options,'Cancel'].forEach((name,i)=>{
     const b=document.createElement('button')
     b.textContent=name
     b.onclick=()=>{modal.close();if(i<options.length)callback(i)}
     modal.append(b)
   })
   modal.showModal()
 }
 function updateBars(){
   for(const role of ['away','home']){
     const side=role==='home'?perspective:other(perspective)
     const bar=$('[data-player="'+role+'"]')
     const owner=state?.players[side]
     bar.querySelector('img').src=side+'K.svg'
     bar.querySelector('b').textContent=owner || (role==='home'?'You':'Opponent')
     bar.querySelector('small').textContent=color(side)+(state?.side===side?' · You':'')
     bar.dataset.side=side
     bar.classList.toggle('kr-current',state?.status==='playing'&&state.turn===side)
   }
   tick()
 }
 function tick(){
   for(const clock of el.querySelectorAll('.kr-player time')){
     const side=clock.parentNode.dataset.side
     const running=state?.status==='playing'&&state.turn===side
     const ms=state?.clocks ? Math.max(0,state.clocks[side]-(running?performance.now()-anchor:0)) : null
     clock.hidden=!state
     clock.textContent=clockText(ms)
     clock.classList.toggle('kr-low',ms!=null&&ms<10000)
   }
 }
 function setup(){
   panel.innerHTML='<h2>Invite a friend</h2><p>Create a private game and share the link with a friend who can reach this site on Tailscale.</p>'+
     '<form class="kr-create">'+nameInput+
     '<label for="kr-time">Time per player</label><select id="kr-time">'+
     '<option value="0,0">Untimed</option><option value="1,0">Bullet · 1 min</option><option value="3,0">Blitz · 3 min</option><option value="3,2">Blitz · 3 min + 2s</option><option value="5,0">Blitz · 5 min</option><option value="5,3">Blitz · 5 min + 3s</option><option value="10,0">Rapid · 10 min</option><option value="15,10">Rapid · 15 min + 10s</option><option value="30,0">Rapid · 30 min</option><option value="60,30">Classical · 60 min + 30s</option></select>'+
     '<label for="kr-color">Play as</label><select id="kr-color"><option value="random">Random color</option><option value="w">White</option><option value="b">Black</option></select>'+
     '<button class="primary">Create invite link</button></form>'+
     '<details><summary>Have an invite?</summary><form class="kr-paste"><label for="kr-invite">Invite link</label><input id="kr-invite" required placeholder="Paste your invite"><button>Open invite</button></form></details>'
   $('#kr-name').value=localStorage.getItem('chess.roomName')||''
   $('#kr-time').value=localStorage.getItem('chess.roomTime')||'0,0'
   $('#kr-color').onchange=()=>{perspective=$('#kr-color').value==='b'?'b':'w';paint();updateBars()}
   $('.kr-create').onsubmit=e=>{
     e.preventDefault()
     const [minutes,increment]=$('#kr-time').value.split(',').map(Number)
     localStorage.setItem('chess.roomTime',$('#kr-time').value)
     send('create',{name:$('#kr-name').value.trim(),minutes,increment,color:$('#kr-color').value})
   }
   $('.kr-paste').onsubmit=e=>{
     e.preventDefault()
     const raw=$('#kr-invite').value.trim()
     let room=raw
     try{room=new URL(raw,location.href).searchParams.get('room')||raw}catch{}
     if(!validID(room))return note('Paste an invite link or game ID.')
     location.assign(urlFor(room))
   }
   const last=localStorage.getItem('chess.lastRoom')
   if(validID(last)&&localStorage.getItem(key(last))){
     const a=document.createElement('a')
     a.className='kr-recent';a.href=urlFor(last);a.textContent='Reopen your last friend game'
     panel.append(a)
   }
 }
 function share(){
   const link=urlFor(id)
   $('#kr-link').value=link
   $('#kr-link').onclick=e=>e.target.select()
   $('.kr-copy').onclick=async e=>{
     const button=e.currentTarget
     try{await navigator.clipboard.writeText(link);button.textContent='Copied!'}
     catch{$('#kr-link').select();button.textContent='Copy selected link manually'}
   }
 }
 function renderPanel(){
   const {side,players,status,offer,winner,reason}=state
   const preview=!side&&status==='waiting', playing=status==='playing'&&side
   el.classList.toggle('kr-setup',status==='waiting'||!side)
   panel.innerHTML='<h2 role="status"></h2><p class="kr-caption"></p><div class="kr-actions"></div>'
   const title=$('.kr-content h2'),caption=$('.kr-caption'),actions=$('.kr-actions')
   if(preview){
     title.textContent='Join '+players[other(perspective)]+'?'
     caption.textContent=duration(state)+' · You play '+color(perspective)+'. The game starts when you join.'
     actions.innerHTML='<form class="kr-join">'+nameInput+'<button class="primary">Join game</button></form>'
     $('#kr-name').value=localStorage.getItem('chess.roomName')||''
     $('.kr-join').onsubmit=e=>{e.preventDefault();send('join',{name:$('#kr-name').value.trim()})}
   }else if(status==='waiting'){
     title.textContent='Waiting for your friend'
     caption.textContent=duration(state)+' · You play '+color(side)+'. Send this link to one friend on Tailscale. The game starts when they join.'
     actions.innerHTML='<input id="kr-link" aria-label="Invite link" readonly><button class="kr-copy primary">Copy invite link</button><button data-action="cancel">Cancel invite</button>'
     share()
   }else if(playing){
     title.textContent=(game.inCheck()?'Check · ':'')+(state.turn===side?'Your move':players[other(side)]+' to move')
     caption.textContent=duration(state)+' · '+color(state.turn)+' to play'
     if(offer===side)actions.innerHTML='<p>Draw offered. Waiting for a response.</p>'
     else if(offer)actions.innerHTML='<p>Your opponent offers a draw.</p><button class="primary" data-action="accept">Accept draw</button><button data-action="decline">Decline</button>'
     else actions.innerHTML='<button data-action="offer">Offer draw</button>'
     const resign=document.createElement('button')
     resign.textContent='Resign';resign.className='kr-resign'
     resign.onclick=()=>confirmChoice('Resign this game?',['Resign'],()=>send('resign'))
     actions.append(resign)
   }else{
     title.textContent=status!=='ended'?'Both seats are taken':winner?color(winner)+' wins':state.started?'Draw':'Invite closed'
     caption.textContent=status!=='ended'?'Return in the browser where you joined to reconnect.':reason
     const a=document.createElement('a')
     a.href=urlFor('new');a.className='kr-recent';a.textContent='Create a new invite';actions.append(a)
   }
   actions.onclick=e=>{const action=e.target.dataset.action;if(action)send(action)}
 }
 function renderMoves(){
   const list=$('.kr-moves')
   $('.kr-record').hidden=!state.moves.length
   list.replaceChildren()
   for(let i=0;i<state.moves.length;i++){
     if(i%2===0){
       const n=document.createElement('small');n.textContent=(i/2+1)+'.';list.append(n)
     }
     const m=document.createElement('div');m.textContent=state.moves[i];list.append(m)
   }
   list.scrollTop=list.scrollHeight
 }
 $('.kr-pgn').onclick=()=>{
   const chess=new Chess()
   for(const side of ['w','b'])chess.setHeader(color(side),(state.players[side]||'?').replace(/[\\"]/g,''))
   chess.setHeader('Event','Friend game')
   if(state.started)chess.setHeader('Date',new Date(state.started).toISOString().slice(0,10).replaceAll('-','.'))
   chess.setHeader('TimeControl',state.minutes?state.minutes*60+(state.increment?'+'+state.increment:''):'-')
   chess.setHeader('Result',state.status!=='ended'?'*':state.winner==='w'?'1-0':state.winner==='b'?'0-1':'1/2-1/2')
   for(const m of state.moves)chess.move(m)
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([chess.pgn()],{type:'application/x-chess-pgn'}))
   a.download='friend-'+id+'.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 function apply(next){
   const previous=state
   state=next
   anchor=performance.now()
   if(next.token){
     id=next.id;token=next.token
     localStorage.setItem(key(id),token)
     localStorage.setItem('chess.lastRoom',id)
     localStorage.setItem('chess.roomName',next.players[next.side])
     history.replaceState(null,'',urlFor(id))
   }
   const nextSignature=[next.status,next.moves.length,next.offer,next.side].join('/')
   if(signature===nextSignature){tick();return}
   note('')
   signature=nextSignature
   perspective=next.side||(!next.players.w?'w':'b')
   if(!previous||next.side!==previous.side||next.moves.length!==previous.moves.length||next.status!==previous.status){
     if(modal.open)modal.close()
     selected=drag=null
     game=new Chess()
     for(const m of next.moves)lastMove=game.move(m)
     if(previous&&next.moves.length>previous.moves.length&&document.getElementById('piecesVolume'))clickPiece(lastMove)
     renderMoves();paint()
   }
   renderPanel();updateBars()
 }
 function schedule(){
   clearTimeout(poll)
   if(validID(id)&&state?.status!=='ended'){
     const interval=state?.minutes&&state.minutes<=3?420:700
     poll=setTimeout(()=>send('state'),disconnected?2400:state?.status==='playing'?interval:1200)
   }
 }
 async function send(action,extra={}){
   if(busy)return
   const passive=action==='state'
   controller?.abort()
   const current=controller=new AbortController()
   const timeout=setTimeout(()=>current.abort(),9000)
   clearTimeout(poll)
   if(!passive){
     busy=true;note('')
     panel.querySelectorAll('button').forEach(b=>b.disabled=true)
   }
   try{
     const data=await request({action,id:action==='create'?undefined:id,token:token||undefined,ply:state?.moves.length,...extra},current.signal)
     if(controller!==current)return
     busy=false
     if(disconnected||!passive)note('')
     disconnected=false
     apply(data)
   }catch(e){
     if(controller!==current)return
     if(e.status===401||e.status===403||e.status===404){
       token=null
       panel.innerHTML='<h2>Invite unavailable</h2><a class="kr-recent" href="?room=new">Create a new invite</a>'
       state={status:'ended'}
       selected=drag=null
       if(modal.open)modal.close()
       paint()
     }
     if(!e.status){
       disconnected=true
       note(validID(id)?'Connection lost. Reconnecting…':'Unable to connect. Try again.')
     }else note(e.message)
   }finally{
     clearTimeout(timeout)
     if(controller===current){
       if(!passive)panel.querySelectorAll('button').forEach(b=>b.disabled=false)
       busy=false;schedule()
     }
   }
 }
 paint();updateBars()
 if(document.getElementById('piecesVolume'))document.getElementById('piecesVolume').value=localStorage.piecesVolume??65
 if(id==='new')setup()
 else if(validID(id)){
   panel.innerHTML='<h2>Connecting…</h2>'
   send('state')
 }else panel.innerHTML='<h2>Invalid link</h2><a class="kr-recent" href="?room=new">Create a new invite</a>'
 timer=setInterval(tick,100)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&validID(id)&&state?.status!=='ended'&&!busy)send('state')})
 window.addEventListener('pagehide',()=>{clearTimeout(poll);clearInterval(timer);controller?.abort()})
 window.addEventListener('pageshow',e=>{if(e.persisted){timer=setInterval(tick,100);schedule()}})
}
