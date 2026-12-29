import {markSelection} from './selection.js'
import {tempo,showSetup,clock,format,left,outcome} from './time.js'
import {startCup,currentCup,finishRound,renderCup} from './cup.js'
import {initStats,queue} from './stats.js'
import {clickPiece,say,hush,setupAudio} from './sound.js'
let commentary=''
import {voiceControl} from './voice.js'
import {arrows} from './arrows.js'
import {explain} from './explain.js'
let comparing=false
import {Chess} from './chess.js'
import {search} from './engine.js'
import {book} from './book.js'
const $=id=>document.getElementById(id), el=id=>$(id)
const board=$('board'),level=$('level'),modal=$('modal')
for(let n of [400,600,800,1000,1200,1320,...Array.from({length:18},(_,i)=>1400+i*100)])
 level.add(new Option((n<1320?'≈ ':'')+n+' Elo',n))
level.value=localStorage.level||1000
let {moves=[],side='w',lesson=-1}=JSON.parse(localStorage.knight||'{}')
let g,pos=moves.length,selected,show=false,run=0,analysis,drag,warning=''
function freshMeta(practice=false){
 return {id:crypto.randomUUID(),started:Date.now(),rev:0,elo:+level.value,practice,assisted:false,tags:[],end:''}
}
const saved=JSON.parse(localStorage.knight||'{}')
let meta=saved.meta||freshMeta(lesson>=0)
if(meta.cup||meta.clock)level.value=meta.elo
const competitive=()=>Boolean(meta.clock||meta.cup)&&!meta.end
function tick(){
 const timer=meta.clock
 if(!timer)return false
 const now=Date.now()
 for(const color of ['w','b']){
  const display=$(color===side?'meTime':'oppTime')
  const remaining=left(timer,g.turn(),color,now)
  display.textContent=format(remaining)
  display.classList.toggle('running',!meta.end&&color===g.turn())
  display.classList.toggle('low',remaining<=10000)
 }
 if(!meta.end&&left(timer,g.turn(),g.turn(),now)<=0){
  meta.end='timeout'
  if(modal.open)modal.close()
  refresh()
  return true
 }
 return false
}
function leaveCurrent(){
 if(!competitive())return true
 if(!confirm('Resign your current game and continue? This counts as a loss.'))return false
 if(!tick()){
  meta.end='resign'
  refresh()
 }
 return true
}
function launch(opts){
 if(!leaveCurrent())return
 replace()
 const round=opts.cup?startCup(opts.elo,opts.tc):opts.id?opts:null
 if(!round)localStorage.level=opts.elo
 level.value=round?.elo||opts.elo
 side=round?.side||opts.side
 lesson=-1
 const tc=round?.tc||opts.tc
 meta={...freshMeta(),tc,clock:clock(tc),cup:round,mode:round?'Tournament':tempo(tc)}
 notes.length=0
 cut(0)
 $('playArea').scrollIntoView({block:'nearest'})
}
function updateMatch(){
 const timed=!!meta.clock
 const active=competitive()
 const outcomeNow=live()?outcome(g,meta,side):null
 if(meta.cup&&meta.end&&outcomeNow)finishRound(meta.cup.id,meta.cup.round,outcomeNow)
 $('playArea').classList.toggle('competition',active)
 $('oppTime').hidden=$('meTime').hidden=!timed||!live()
 level.disabled=active
 $('matchState').hidden=!active
 if(active){
  $('matchState').innerHTML='<strong>'+(meta.cup?'Tournament · Round '+meta.cup.round:tempo(meta.tc))+' · '+(timed?meta.tc:'Untimed')+'</strong><h3>'+ (g.inCheck()?'Check · ':'')+(opponent()?'Stockfish to move':'Your move')+'</h3><p>Analysis and hints unlock after the game.'+(timed?' The clock keeps running if you leave.':'')+'</p>'
 }
 renderCup($('cupPanel'),launch,()=>{
  if(competitive()&&meta.cup){meta.end='resign';refresh()}
 })
 if(meta.end==='timeout'&&live())$('status').textContent='Time · '+({win:'You win',loss:'You lose',draw:'Draw'})[outcomeNow]
 if(active){
  $('resign').hidden=false
  $('undo').disabled=true
  $('resume').hidden=true
 }
}
function opening(){
 if(book[lesson])return book[lesson].name
 let lines=book
 for(let i=0;i<moves.length;i++){
  lines=lines.filter(b=>b.moves[i]===moves[i])
  if(lines.length===1&&i>=2)return lines[0].name
 }
 return ({e4:'King’s pawn',d4:'Queen’s pawn',c4:'English opening',Nf3:'Réti opening'})[moves[0]]||'Free play'
}
function persist(){
 meta.rev++
 meta.tags.length=moves.length
 localStorage.knight=JSON.stringify({moves,side,lesson,meta,id:meta.id})
 if(moves.length||meta.rev>1&&meta.hadMoves||meta.end==='timeout'||meta.end==='resign')queue({...meta,side,moves,opening:opening()})
}
function replace(){
 if((moves.length||meta.hadMoves)&&!meta.end){meta.end='abandon';persist()}
 $('resultCard').textContent=''
}
function assisted(){if(!meta.end&&!meta.assisted){meta.assisted=true;persist()}}
const position=n=>{let c=new Chess();moves.slice(0,n).forEach(m=>c.move(m));return c}
const live=()=>pos===moves.length
const closed=()=>!!meta.end&&live()
const course=()=>book[lesson]
const expected=()=>course()?.moves[pos]
const opponent=()=>live()&&!closed()&&!g.isGameOver()&&side!==g.turn()
const arrowToggle=$('arrowToggle')
let guides=localStorage.guides!=='off'
function guideMove(){
 if(competitive()||closed()||opponent()||g.isGameOver()||!(show||guides))return null
 return expected()?new Chess(g.fen()).move(expected()).lan:analysis?.move
}
arrowToggle.onclick=()=>{
 guides=!guides
 localStorage.guides=guides?'on':'off'
 if(!guides){show=false;hush()}
 paint();coach()
}
const voice=voiceControl(()=>!$('setup').open&&!modal.open&&!comparing&&live()&&!closed()&&!opponent()&&!g.isGameOver()?g:null,m=>{
 if(expected()&&expected()!==m.san){
   warning='You tried '+m.san+'. For this line, try '+expected()+'.'
   voice.stop(warning);show=false;coach();paint();say(warning);return
 }
 play(m.san)
})
function paint(){
 const guide=comparing?comparing.best.move:guideMove()
 arrowToggle.disabled=!!comparing
 arrowToggle.setAttribute('aria-pressed',String(guides))
 arrowToggle.textContent='↗ Arrows '+(guides?'on':'off')
 arrowToggle.title=guides?'Hide automatic suggestions':'Show the next suggested move on your board'
 if(guide&&!comparing&&live()&&!meta.practice)meta.assisted=true
 const view=comparing?new Chess(comparing.fen):g
 board.classList.toggle('comparing',Boolean(comparing))
 const targets=selected?g.moves({square:selected,verbose:true}).map(m=>m.to):[]
 const positionKey=side+' '+view.fen()+' '+Boolean(comparing)
 if(board.dataset.position===positionKey){
  markSelection(board,selected,targets,drag?.img)
  if(board.dataset.guide!==(guide||'')){
   board.dataset.guide=guide||''
   for(const tile of board.querySelectorAll('button[data-s]'))
    tile.classList.toggle('best',Boolean(!comparing&&guide?.includes(tile.dataset.s)))
   board.querySelector('.arrows')?.remove()
   board.insertAdjacentHTML('beforeend',arrows(side,guide,comparing?.actual))
  }
  return
 }
 board.dataset.position=positionKey
 board.dataset.guide=guide||''
 const last=view.history({verbose:true}).at(-1)
 let html=''
 for(let i=0;i<64;i++){
 let j=side==='w'?i:63-i,s='abcdefgh'[j%8]+(8-Math.floor(j/8)),p=view.get(s)
 let cls=[(i%8+Math.floor(i/8))%2?'dark':'',last&&[last.from,last.to].includes(s)?'last':'',selected===s?'active':'',targets.includes(s)?'target':'',p?'capture':'',!comparing&&guide?.includes(s)?'best':''].join(' ')
 html+='<button data-s="'+s+'" aria-label="'+s+'" class="'+cls+'">'+(p?'<img src="'+p.color+p.type.toUpperCase()+'.svg">':'')+(i%8?'':'<i>'+s[1]+'</i>')+(i>=56?'<u>'+s[0]+'</u>':'')+'</button>'
 }
 board.innerHTML=html+arrows(side,guide,comparing?.actual)
}
function play(m){
 if(closed()||!live()||tick())return
 if(meta.clock){
  const now=Date.now(),player=g.turn()
  meta.clock[player]=left(meta.clock,player,player,now)+meta.clock.inc
  meta.clock.since=now
 }
 const played=g.move(m);clickPiece(played);const san=played.san
 meta.hadMoves=true;moves.push(san);pos++;refresh(true)
}
function choose(s){
 voice.stop()
 if(comparing||!live()||closed()||opponent()||g.isGameOver())return
 let p=g.get(s)
 if(p?.color===side){selected=s;paint();return}
 let m=g.moves({verbose:true}).find(m=>m.from===selected&&m.to===s)
 selected=null
 if(!m)return paint()
 if(expected()&&m.san!==expected()){
 warning='You tried '+m.san+'. For this line, try '+expected()+'.'
 show=false;paint();coach();say(warning);return
 }
 if(m.promotion)return popup('Promote to',['Queen','Rook','Bishop','Knight'],i=>play({from:m.from,to:s,promotion:'qrbn'[i]}))
 play(m.san)
}
board.onpointerdown=e=>{
 let s=e.target.closest("[data-s]")?.dataset.s
 if(comparing||!s)return
 if(g.get(s)?.color===side&&live()&&!closed()&&!opponent()){
 choose(s);drag={s,x:e.clientX,y:e.clientY,img:board.querySelector('[data-s="'+s+'"] img')}
 }else choose(s)
}
window.onpointermove=e=>{
 if(!drag?.img)return
 drag.img.parentNode.style.zIndex='4'
 drag.img.style.cssText='z-index:5;transform:translate('+(e.clientX-drag.x)+'px,'+(e.clientY-drag.y)+'px)'
}
window.onpointerup=e=>{
 if(!drag)return
 let s=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-s]")?.dataset.s
 if(s&&s!==drag.s)choose(s)
 drag=null;paint()
}
window.onpointercancel=()=>{drag=null;paint()}
board.onclick=e=>{if(e.detail===0&&e.target.dataset.s)choose(e.target.dataset.s)}
function line(fen,a){
 let c=new Chess(fen),out=[]
 for(let m of a.line.slice(0,5)){try{out.push(c.move(m).san)}catch(err){console.error(err.message,fen,m);break}}
 return out.join('  ')
}
const notes=[]
function record(n,b,a){
 const before=position(n-1),fen=before.fen()
 const loss=(b.score-a.score)*(before.turn()==='w'?1:-1)
 const played=moves[n-1],actual=before.move(played).lan,best=new Chess(fen).move(b.move).san
 const tag=meta.tags[n-1]||(best===played?'Best':loss>=200?'Blunder':loss>=100?'Mistake':loss>=50?'Inaccuracy':'Good')
 const mine=(n%2===1)===(side==='w')
 meta.tags[n-1]=tag
 notes[n]={fen,actual,best:b,played,san:best,mine,tag,title:played+' · '+tag,
 body:explain(fen,b,played,a,loss)}
}
function currentNote(){
 const idx=live()&&pos&&g.turn()===side?pos-1:pos
 return notes[idx]||notes[pos]
}
function evaluation(a){
 $('evalTitle').textContent=comparing?'BEFORE THE MOVE':'LIVE EVALUATION'
 $('score').textContent=Math.abs(a.score)>=10000?(a.score>0?'White':'Black')+' mate':(a.score>0?'+':'')+(a.score/100).toFixed(2)
 $('bar').style.width=50+50*Math.tanh(a.score/500)+'%'
}
function coach(){
 const c=course()
 let info=currentNote(),title='Control the center',body='Try e4 or d4 to claim space and open a path for a bishop. Then develop your knights and castle early.'
 if(!pos&&side==='b'){title='Playing Black';body='Watch how White opens, then challenge the center and develop your pieces.'}
 if(pos){title='Analyzing…';body='Checking the strongest continuation.'}
 if(analysis&&!info&&pos){title='Your turn';body='Check for threats before choosing a move.'} if(info){title=info.title;body=info.body}
 if(c&&pos<=c.moves.length){
 title=expected()?c.name+' · '+(pos+1)+'/'+c.moves.length:'Line complete · Play on'
 body=(warning|| (expected()?'Next in this line: '+expected()+'. ':''))+' '+c.tip
 }
 if(show&&expected()){
 const lineMove=new Chess(g.fen()).move(expected())
 title='Opening move · '+expected()
 body=explain(g.fen(),{move:lineMove.lan,line:[lineMove.lan]})+'<br>'+c.tip
 }else if(show&&analysis?.move){title='Best move · '+new Chess(g.fen()).move(analysis.move).san;body=explain(g.fen(),analysis)+'<br>Stockfish line: '+line(g.fen(),analysis)+(c&&expected()?' · Book move: '+expected():'')}
 if(g.isGameOver()||closed()){
  title=$('status').textContent
  if(!pos)body='No moves were played. Start a new game when you’re ready.'
 }
 if(comparing){
 title='<span>↗ Best · '+info.san+'</span>'+(info.san===info.played?'': ' &nbsp; <em>⇢ Played · '+info.played+'</em>')
 body=info.body+'<br>Best line: '+line(info.fen,info.best)
 }
 const spoken=body.split('<br>')[0]
 const status=g.isCheckmate()?(g.turn()===side?'Checkmate. Stockfish wins. ':'Checkmate. You win! '):g.isDraw()?'Draw. ':g.inCheck()?'You’re in check. ':''
 const grade={Best:'That was the best move.',Good:'Good move.',Inaccuracy:'A small inaccuracy.',Mistake:'That was a mistake.',Blunder:'Watch out. That was a blunder.'}
 if(comparing)commentary=info.played===info.san?'That was the best move. '+spoken:'Instead of '+info.played+', consider '+info.san+'. '+spoken
 else if(show)commentary=spoken
 else if(c&&pos<=c.moves.length)commentary=status+spoken
 else if(info?.mine)commentary=status+'You played '+info.played+'. '+grade[info.tag]+' '+(!['Best','Good'].includes(info.tag)?'Try '+info.san+' instead. ':'')+spoken
 else if(info&&live())commentary=status+'Stockfish played '+info.played+'.'
 else commentary=status+spoken
 $('compare').hidden=!info||!analysis||opponent()
 $('compare').textContent=comparing?'← Return to board':info?.actual===info?.best.move?'Review best move':'Compare moves'
 $('compare').setAttribute('aria-pressed',String(Boolean(comparing)))
 $('feedback').innerHTML='<h3>'+title+'</h3><p>'+body+'</p>'
 $('hint').textContent=show?'Hide explanation':guides?'Explain arrow':expected()?'Show book move':'Show best move'
 $('hint').disabled=!!comparing||(!analysis?.move&&!expected())||opponent()||closed()||g.isGameOver()
}
function renderList(){
 $('historyList').innerHTML=moves.map((m,i)=>(i%2?'':'<small>'+(i/2+1)+'.</small>')+'<button class="'+(i+1===pos?'current':'')+'" data-n="'+(i+1)+'">'+m+' <small>'+(notes[i+1]?.tag||meta.tags[i]||'')+'</small></button>').join('')||'<small style="grid-column:1/4">Your moves will appear here.</small>'
 let list=$('historyList'),active=list.querySelector('.current')
 list.scrollTop=active?active.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop-list.clientHeight/2:0
}
async function refresh(announce=false){
 hush()
 const token=++run
 comparing=false
 $('evalTitle').textContent='LIVE EVALUATION'
 selected=drag=analysis=null;show=false;warning=''
 g=position(pos)
 voice.sync()
 if(live()&&g.isGameOver())meta.end='complete'
 if(live()&&moves.length)meta.hadMoves=true
 if(live()&&meta.end&&meta.clock&&meta.clock.since){meta.clock[g.turn()]=left(meta.clock,g.turn(),g.turn());meta.clock.since=0}
 if(live())persist()
 $('resign').disabled=false
 $('resign').hidden=!live()||closed()||!pos||opponent()
 $('resultCard').hidden=!live()
 $('practiceNote').hidden=!meta.practice

 $('opp').src=(side==='w'?'b':'w')+'K.svg';$('me').src=side+'K.svg'
 $('color').textContent=side==='w'?'White':'Black'
 $('status').textContent=live()&&meta.end==='resign'?'Resigned':g.isCheckmate()?'Checkmate · '+(g.turn()==='w'?'Black':'White')+' wins':g.isDraw()?'Draw':!live()?'Review · '+pos+'/'+moves.length:opponent()?'Stockfish to move':g.inCheck()?'Check · Your move':'Your move'
 $('thinking').textContent=opponent()?'Thinking…':''
 $('resume').hidden=live();$('undo').disabled=!!meta.end||!pos||!live()||(side==='b'&&pos===1)
 $('score').textContent='…'
 let matches=book.filter(b=>moves.slice(0,pos).every((m,i)=>m===b.moves[i]))
 $('opening').textContent=course()?.name||(!pos?'Starting position':matches.length===1?matches[0].name:matches.length?'Opening · '+matches.length+' lines':'Free play')
 updateMatch()
 if(tick())return
 paint();coach();renderList()
 try{
 if(competitive()){
  if(opponent()){
   const reply=await search(g.fen(),meta.elo)
   if(token===run)play(reply.move)
  }
  return
 }
 const before=pos?position(pos-1):null
 const [a,b]=await Promise.all([g.isDraw()?{score:0,line:[]}:search(g.fen()),before&&search(before.fen())])
 if(token!==run)return
 analysis=a
 evaluation(a)
 if(b)record(pos,b,a)
 if(live()&&pos>1&&g.turn()===side&&!notes[pos-1]){
 const earlier=await search(position(pos-2).fen())
 if(token!==run)return
 record(pos-1,earlier,b)
 }
 if(pos&&live())persist()
 renderList();coach();paint()
 if(announce===true&&!meta.cup&&!meta.clock&&!opponent()&&!modal.open&&!$('statsPanel').open)say(commentary)
 if(opponent()){
 let m=expected()
 if(m)await new Promise(r=>setTimeout(r,430))
 else m=(await search(g.fen(),+level.value)).move
 if(token===run)play(m)
 }
 }catch(e){if(token!==run)return;console.error(e);(competitive()?$('matchState'):$('feedback')).innerHTML='<p>Analysis interrupted.</p><button id="retry">Retry</button>';$('retry').onclick=refresh}
}
function jump(n){if(competitive()&&moves.length&&pos===moves.length)return;pos=Math.max(0,Math.min(n,moves.length));refresh()}
function cut(n){meta.tags.length=n;moves=moves.slice(0,n);notes.length=n+1;pos=n;refresh()}
$('historyList').onclick=e=>{let b=e.target.closest('button');if(b)jump(+b.dataset.n)}
$('start').onclick=()=>jump(0);$('back').onclick=()=>jump(pos-1);$('next').onclick=()=>jump(pos+1);$('end').onclick=()=>jump(moves.length)
$('resume').onclick=()=>{replace();meta={...freshMeta(true),tags:meta.tags.slice(0,pos)};lesson=-1;side=g.turn();notes.length=0;cut(pos)}
$('undo').onclick=()=>{assisted();cut(Math.max(0,pos-(opponent()?1:2)))}
$('compare').onclick=()=>{
 selected=drag=null;show=false
 if(!comparing){
 if(!currentNote())return
 assisted()
 comparing=currentNote()
 comparing.status=$('status').textContent
 $('status').textContent='Review · Before '+comparing.played
 }else{
 $('status').textContent=comparing.status
 comparing=false
 }
 voice.sync()
 evaluation(comparing?comparing.best:analysis)
 $('resign').disabled=!!comparing
 $('resume').hidden=live()||!!comparing
 paint();coach()
}
$('hint').onclick=()=>{if($('hint').disabled||opponent())return;show=!show;if(show)assisted();coach();paint()}
level.onchange=()=>{localStorage.level=level.value;if(!meta.end)meta.elo=moves.length?Math.min(meta.elo,+level.value):+level.value;refresh()}
function popup(title,options,fn){
 hush()
 voice.stop()
 modal.innerHTML='<h3>'+title+'</h3>'
 for(let [i,label] of [...options,'Cancel'].entries()){
 let b=document.createElement('button');b.innerHTML=label;b.onclick=()=>{modal.close();if(i<options.length)fn(i)};modal.append(b)
 }
 modal.showModal();modal.scrollTop=0
}
modal.onclose=()=>voice.sync()
function begin(i){
 voice.stop()
 popup((book[i]?.name||'New game')+' · '+level.value+' Elo<p>Choose a side to replace this game. Ratings are estimates. Below 1320, Stockfish mixes in random moves.</p>',['Play White','Play Black'],n=>{if(!leaveCurrent())return;replace();level.value=localStorage.level||1000;meta=freshMeta(i>=0);lesson=i;side=n?'b':'w';notes.length=0;cut(0)})
}
function setupMode(mode){
 hush();voice.stop()
 if(mode==='cup'&&currentCup()){
  $('cupPanel').scrollIntoView({block:'center',behavior:'smooth'})
  return
 }
 showSetup(mode,launch)
}
$('fresh').onclick=()=>setupMode('solo')
$('blitz').onclick=()=>setupMode('blitz')
$('tournament').onclick=()=>setupMode('cup')
$('setup').onclose=()=>voice.sync()
$('invite').onclick=event=>{
 if(competitive()&&meta.clock&&!confirm('Your current clock will keep running. Go to friend games?'))event.preventDefault()
}
setInterval(()=>{if(meta.clock&&!meta.end)tick()},100)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
$('library').onclick=()=>popup('Practice an opening',book.map(b=>b.name+'<p>'+b.moves.join(' ')+'</p><p>'+b.tip+'</p>'),begin)
$('resign').onclick=()=>popup(meta.practice?'End practice?<p>This stays in Practice and won’t affect your stats.</p>':'Resign this game?<p>This records a loss in your history.</p>',['Resign'],()=>{if(!meta.end&&!tick()){meta.end='resign';refresh()}})
window.addEventListener('graded',e=>{
 if(e.detail.id===meta.id){
  meta.tags=e.detail.tags.slice()
  for(const [i,note] of notes.entries())if(note&&meta.tags[i-1]){
   note.tag=meta.tags[i-1];note.title=note.played+' · '+note.tag
  }
  renderList()
 }
})
initStats(()=>{hush();voice.stop()})
refresh()
setupAudio(()=>commentary)
$('audioButton').addEventListener('click',()=>voice.stop())
$('hint').addEventListener('click',()=>show?say(commentary):hush())
$('compare').addEventListener('click',()=>comparing?say(commentary):hush())
function revealBoard(){if(board.getBoundingClientRect().top<0)board.scrollIntoView({block:'start'})}
$('hint').addEventListener('click',revealBoard)
$('compare').addEventListener('click',revealBoard)
