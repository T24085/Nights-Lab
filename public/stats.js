const $=id=>document.getElementById(id)
export async function api(path,data){
 const res=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json','X-Knightlab':'1'},body:JSON.stringify(data),keepalive:true}:{cache:'no-store'})
 const body=await res.json()
 if(!res.ok)throw Error(body.error||'Unable to sync.')
 return body
}
const key='knight.pending.'
let draining
export function flush(){
 if(draining)return draining
 draining=(async()=>{
  while(Object.keys(localStorage).some(k=>k.startsWith(key)))for(const k of Object.keys(localStorage).filter(k=>k.startsWith(key)).sort((a,b)=>JSON.parse(localStorage[a]||'{}').started-JSON.parse(localStorage[b]||'{}').started)){
   let raw
   while(raw=localStorage.getItem(k)){
    const {player,game}=await api('game',JSON.parse(raw))
    $('myRating').textContent=player.elo
    if(raw===localStorage.getItem(k))localStorage.removeItem(k)
    if(game.ended)schedule(game)
    if(game.ended&&game.id===JSON.parse(localStorage.knight||'{}').id){
     const delta=game.after-game.before
     $('resultCard').textContent=[game.reason,game.rated?game.after+' Elo ('+(delta>=0?'+':'')+delta+')':'Practice',game.accuracy!=null?game.accuracy+'% move score':''].filter(Boolean).join(' · ')
    }
   }
  }
  $('syncNote').textContent=''
 })().catch(()=>{$('syncNote').textContent='Saved in this browser. Waiting to sync.'}).finally(()=>{draining=null})
 return draining
}
export function queue(game){
 localStorage.setItem(key+game.id,JSON.stringify(game))
 flush()
}
window.addEventListener('online',flush)
setInterval(flush,30000)
// A drill or replay reuses earlier moves. Never count that history as another match.
const match=g=>!g.practice
const done=g=>['win','loss','draw'].includes(g.result)
const signed=x=>(x>0?'+':'')+x
const rate=(n,d)=>d?Math.round(n*100/d)+'%':'—'
function overview(el,games,charts){
 const list=games.filter(done),rated=list.filter(g=>g.rated),scored=list.filter(g=>g.accuracy!=null)
 const wins=list.filter(g=>g.result==='win'),botWins=wins.filter(g=>g.elo)
 let streak=0,record=0
 for(const g of list){streak=g.result==='win'?streak+1:0;record=Math.max(record,streak)}
 const cards=[
 ['Games',list.length,games.length-list.length+' unfinished'],
 ['Elo change',rated.length?signed(rated.reduce((sum,g)=>sum+(g.after-g.before),0)):'—',rated.length+' rated games'],
 ['Win rate',rate(wins.length,list.length),wins.length+' victories'],
 ['Move score',rate(scored.reduce((s,g)=>s+g.accuracy,0),100*scored.length),scored.length+' scored games'],
 ['Win streak',streak,'Best streak · '+record],
 ['Strongest win',botWins.length?Math.max(...botWins.map(g=>g.elo)):'—','Opponent Elo']]
 el.innerHTML='<div class="statGrid">'+cards.map(([title,value,sub])=>'<div><small>'+title+'</small><b>'+value+'</b><small>'+sub+'</small></div>').join('')+'</div><div id="plots"></div>'
 charts($('plots'),games)
}
function leaders(el,data){
 el.innerHTML='<article><h3>Training leaderboard</h3><p>Players on this tailnet appear after their first rated game. Only nicknames and aggregate results are shared.</p><table><thead><tr><th>#</th><th>Player</th><th>Elo</th><th>Games</th><th>Wins</th></tr></thead><tbody></tbody></table></article>'
 let rank=1
 data.leaders.forEach((r,i)=>{
  if(i&&data.leaders[i-1].elo!==r.elo)rank=i+1
  const row=el.querySelector('tbody').insertRow()
  if(r.me)row.className='self'
  for(const v of [rank,r.name+(r.me?' · You':''),r.elo,r.games,r.wins])row.insertCell().textContent=v
 })
 if(!data.leaders.length)el.querySelector('article').insertAdjacentHTML('beforeend','<p>Finish a game against Stockfish to claim the first spot.</p>')
 const personal=data.games.filter(g=>match(g)&&done(g)&&g.accuracy!=null).sort((a,b)=>b.accuracy-a.accuracy||b.elo-a.elo).slice(0,10)
 if(personal.length){
 const panel=document.createElement('article')
 panel.innerHTML='<h3>Personal best games</h3><p>Ranked by move score, then opponent strength.</p><table><thead><tr><th>#</th><th>Date</th><th>Result</th><th>Opponent</th><th>Score</th></tr></thead><tbody></tbody></table>'
 personal.forEach((g,i)=>{const row=panel.querySelector('tbody').insertRow();for(const v of [i+1,new Date(g.ended).toLocaleDateString(),g.result,g.elo??g.opponent,g.accuracy+'%'])row.insertCell().textContent=v})
 el.append(panel)
 }
}
export function initStats(stop){
 const dialog=$('statsPanel')
 let tab='overview',data,charts,archive
 function render(){
  const el=$('statContent')
  if(!data)return
  $('alias').value=data.player.name
  $('ratingNow').textContent=data.player.elo
  $('peak').textContent='Peak '+Math.max(1000,...data.games.filter(g=>match(g)&&g.rated).map(g=>g.after))
  for(const btn of dialog.querySelectorAll('[data-tab]'))btn.setAttribute('aria-pressed',btn.dataset.tab===tab)
  $('filters').hidden=tab==='leaders'
  const days=+$('period').value,side=$('sideFilter').value
  const games=data.games.filter(g=>(tab==='practice'?!match(g):match(g))&&(!side||side===g.side)&&(!days||(g.ended||g.started)>Date.now()-days*86400000))
  el.replaceChildren()
  if(tab==='overview')overview(el,games,charts)
  if(tab==='archive'||tab==='practice')archive(el,games)
  if(tab==='practice'){
   const note=document.createElement('p')
   note.textContent='Opening drills and “Play from here” sessions are saved separately. They don’t affect your match stats, personal bests or Elo.'
   el.prepend(note)
  }
  if(tab==='leaders')leaders(el,data)
 }
 for(const btn of dialog.querySelectorAll('[data-tab]'))btn.onclick=()=>{tab=btn.dataset.tab;render()}
 $('period').onchange=$('sideFilter').onchange=render
 $('saveAlias').onclick=async()=>{
  try{data.player=await api('name',{name:$('alias').value});$('nameNote').textContent='Saved';await load()}
  catch(e){$('nameNote').textContent=e.message}
 }
 $('exportGames').onclick=()=>{
  if(!data)return
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify({player:data.player,games:data.games},null,2)],{type:'application/json'}))
  link.download='knightlab-games.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 }
 async function load(){
  try{
   await flush()
   const [stats,c,a]=await Promise.all([api('stats'),import('./charts.js'),import('./archive.js')])
   data=stats;data.games.forEach(schedule);charts=c.charts;archive=a.archive
   $('myRating').textContent=data.player.elo
   render()
  }catch(e){$('statContent').textContent='Could not load stats. Close and reopen to retry.';console.error(e)}
 }
 $('progress').onclick=()=>{stop();dialog.showModal();dialog.scrollTop=0;$('statContent').textContent='Loading your games…';load()}
 window.addEventListener('graded',e=>{
  const game=e.detail
  if(game.id===JSON.parse(localStorage.knight||'{}').id&&game.accuracy!=null){
   const card=$('resultCard')
   if(card.textContent&&!card.textContent.includes('move score'))card.textContent+=' · '+game.accuracy+'% move score'
  }
  if(data&&dialog.open){
   const i=data.games.findIndex(g=>g.id===game.id)
   if(i>=0){data.games[i]=game;if(tab==='overview')render()}
  }
 })
 $('closeStats').onclick=()=>dialog.close()
 flush().then(()=>api('stats')).then(d=>{$('myRating').textContent=d.player.elo;d.games.forEach(schedule)}).catch(()=>{$('syncNote').textContent='Waiting for your stats server.'})
}

const jobs=new Set()
let chain=Promise.resolve()
function schedule(game){
 if(!game.ended||jobs.has(game.id)||!game.tags.includes(null))return
 jobs.add(game.id)
 chain=chain.then(async()=>{
  const {Chess}=await import('./chess.js')
  const {search}=await import('./engine.js')
  const board=new Chess(),tags=game.tags.slice()
  for(let i=0;i<game.moves.length;i++){
   const fen=board.fen(),move=board.move(game.moves[i])
   if(tags[i])continue
   const b=await search(fen)
   const a=board.isDraw()?{score:0}:await search(board.fen())
   const loss=(b.score-a.score)*(move.color==='w'?1:-1)
   tags[i]=move.lan===b.move?'Best':loss>=200?'Blunder':loss>=100?'Mistake':loss>=50?'Inaccuracy':'Good'
  }
  const updated=await api('grades',{id:game.id,tags})
  window.dispatchEvent(new CustomEvent('graded',{detail:updated}))
 }).catch(e=>console.warn('Analysis will retry on reload',e)).finally(()=>jobs.delete(game.id))
}
