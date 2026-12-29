import {Chess} from './chess.js'

const grades=['Best','Good','Inaccuracy','Mistake','Blunder']
const results=new Map([['win','Win'],['loss','Loss'],['draw','Draw'],['abandoned','Abandoned'],['active','In progress']])
const pageSize=10
const side=g=>g.side==='b'?'Black':'White'
const result=g=>results.get(g.result)||'Unrated'
const percent=g=>Number.isFinite(g.accuracy)?Number(g.accuracy.toFixed(1))+'%':'—'
const date=g=>new Date(g.started||g.ended)
const stamp=g=>date(g).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const opening=g=>g.opening||'Free play'
const rival=g=>g.opponent||'Stockfish '+g.elo
const mode=g=>g.practice?'Practice':[g.mode==='Tournament'?'Tournament R'+g.round:g.mode,g.tc&&g.tc!=='0+0'?g.tc:null].filter(Boolean).join(' ')
const rating=g=>g.rated&&Number.isFinite(g.before)&&Number.isFinite(g.after)
const grade=(g,i)=>grades.includes(g.tags?.[i])?g.tags[i]:''
const mine=(g,i)=>i%2===(g.side==='b'?1:0)
const number=i=>Math.floor(i/2)+1+(i%2?'…':'.')
function node(tag,cls,text){
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!=null)n.textContent=String(text)
 return n
}
function button(text,action,description){
 const b=node('button','',text)
 b.type='button'
 b.onclick=action
 if(description){b.title=description;b.setAttribute('aria-label',description)}
 return b
}
function download(g,game){
 const day=date(g)
 const dayText=Number.isFinite(day.getTime())?day.toISOString().slice(0,10):'????-??-??'
 const whiteWin=(g.result==='win')===(g.side==='w')
 const score=g.result==='draw'?'1/2-1/2':['win','loss'].includes(g.result)?whiteWin?'1-0':'0-1':'*'
 const headers={Event:mode(g)||'Training',Site:'Nights Lab',Date:dayText.replaceAll('-','.'),Round:g.round||'-',White:g.side==='w'?'Player':(g.opponent||'Stockfish 19'),Black:g.side==='b'?'Player':(g.opponent||'Stockfish 19'),Result:score,Opening:opening(g)}
 if(Number.isFinite(g.elo))headers[g.side==='w'?'BlackElo':'WhiteElo']=g.elo
 if(rating(g))headers[side(g)+'Elo']=g.before
 if(g.tc&&g.tc!=='0+0'){
  const [m,i]=g.tc.split('+').map(Number)
  headers.TimeControl=(m*60)+'+'+i
 }
 for(const [k,v] of Object.entries(headers))game.setHeader(k,String(v).replace(/["\\\x00-\x1f]/g,' '))
 const link=node('a')
 link.download='Knightlab-'+dayText.replaceAll('?','0')+'-'+side(g)+'.pgn'
 link.href=URL.createObjectURL(new Blob([game.pgn({maxWidth:80})+'\n'],{type:'application/x-chess-pgn'}))
 document.body.append(link)
 link.click()
 link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

function replay(g){
 const game=new Chess(),frames=[game.fen()],turns=[]
 try{
  for(const san of g.moves){
   const m=game.move(san,{strict:true})
   turns.push(m)
   frames.push(m.after)
  }
 }catch{
  return node('p','ka-empty','The move list for this game is incomplete. Replay unavailable.')
 }
 const wrap=node('div','ka-replay'),left=node('div','ka-left'),right=node('div','ka-right')
 const board=node('div','ka-board'),bar=node('div','ka-controls'),status=node('div','ka-status')
 let pos=turns.length,flipped=g.side==='b'
 const first=button('|‹',()=>show(0),'Initial position')
 const prev=button('‹',()=>show(pos-1),'Previous move')
 const next=button('›',()=>show(pos+1),'Next move')
 const last=button('›|',()=>show(turns.length),'Final position')
 const flip=button('↻',()=>{flipped=!flipped;show(pos)},'Flip board')
 bar.append(first,prev,next,last,flip)
 board.tabIndex=0
 board.setAttribute('aria-label','Replay board. Use left and right arrows to step through moves.')
 status.setAttribute('aria-live','polite')
 left.append(board,bar,status)
 right.append(node('b','ka-detailTitle',g.reason||result(g)),node('small','ka-description',side(g)+' vs '+rival(g)+' · '+(rating(g)?g.before+' → '+g.after+' Elo':'Unrated')+(g.assisted?' · Assisted':'')))
 const gradesRow=node('div','ka-grades')
 gradesRow.setAttribute('aria-label','Your move grades')
 for(const [i,name] of grades.entries()){
  const stat=node('div','ka-grade'+i)
  stat.append(node('b','',g.counts?.[name]??0),node('small','',name))
  gradesRow.append(stat)
 }
 right.append(node('h4','','Your moves · '+percent(g)+' move score'),gradesRow)
 const list=node('div','ka-moves')
 const slips=[],buttons=turns.map((m,i)=>{
  if(i%2===0)list.append(node('small','',number(i)))
  const tag=grade(g,i)
  if(mine(g,i)&&grades.indexOf(tag)>=2)slips.push(i+1)
  const b=button(m.san,()=>show(i+1))
  if(tag)b.append(node('small','ka-grade'+grades.indexOf(tag),tag))
  list.append(b)
  return b
 })
 const controls=node('div','ka-actions')
 if(slips.length)controls.append(button('Jump to error',()=>show(slips.find(n=>n>pos)??slips[0]),'Jump to your next inaccuracy, mistake or blunder'))
 controls.append(button('↓ PGN',()=>download(g,game),'Download PGN'))
 right.append(list,controls)
 wrap.append(left,right)
 function show(n){
  pos=Math.min(Math.max(0,n),turns.length)
  const chess=new Chess(frames[pos]),move=turns[pos-1]
  const cells=document.createDocumentFragment()
  for(let i=0;i<64;i++){
   const j=flipped?63-i:i,rank=8-Math.floor(j/8),file='abcdefgh'[j%8],s=file+rank
   const cell=node('div',(j%8+rank)%2?'ka-dark':'ka-light'),p=chess.get(s)
   if(move&&(move.to===s||move.from===s))cell.classList.add('ka-last')
   if(p){
    const img=node('img')
    img.src=p.color+p.type.toUpperCase()+'.svg'
    img.alt=(p.color==='w'?'White ':'Black ')+({k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'})[p.type]+' '+s
    img.draggable=false
    cell.append(img)
   }
   if(i%8===0)cell.append(node('small','ka-rank',rank))
   if(i>=56)cell.append(node('small','ka-file',file))
   cells.append(cell)
  }
  board.replaceChildren(cells)
  status.textContent=move?[number(pos-1)+' '+move.san,grade(g,pos-1),pos+' / '+turns.length].filter(Boolean).join(' · '):'Starting position'
  const focused=document.activeElement
  first.disabled=prev.disabled=!pos
  last.disabled=next.disabled=pos===turns.length
  if(bar.contains(focused)&&focused.disabled)board.focus({preventScroll:true})
  list.querySelector('[aria-current]')?.removeAttribute('aria-current')
  const active=buttons[pos-1]
  if(active){
   active.setAttribute('aria-current','step')
   list.scrollTop=active.offsetTop-(list.clientHeight-active.clientHeight)/2
  }else list.scrollTop=0
 }
 wrap.onkeydown=e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  const targets={ArrowLeft:pos-1,ArrowRight:pos+1,Home:0,End:turns.length}
  if(Object.hasOwn(targets,e.key)){e.preventDefault();show(targets[e.key])}
 }
 show(pos)
 requestAnimationFrame(()=>{if(wrap.isConnected&&pos===turns.length)list.scrollTop=list.scrollHeight})
 return wrap
}

function entry(g){
 const item=node('details','ka-entry')
 const line=node('summary','ka-line')
 const outcome=node('b','ka-outcome',result(g))
 if(results.has(g.result))outcome.dataset.result=g.result
 const title=node('div','ka-title')
 title.title=opening(g)
 title.append(node('b','',opening(g)),node('small','',mode(g)+' · '+stamp(g)))
 const opponent=node('div','ka-opponent')
 opponent.append(node('b','',rival(g)),node('small','',side(g)+' · '+Math.ceil(g.moves.length/2)+(g.moves.length===1||g.moves.length===2?' move':' moves')))
 const accuracy=node('div','ka-accuracy')
 accuracy.append(node('b','',percent(g)),node('small','','Move score'))
 const delta=node('div','ka-delta')
 if(rating(g)){
  const diff=g.after-g.before
  const change=node('small',diff<0?'ka-minus':'ka-plus',(diff>0?'+':'')+diff+' Elo')
  delta.append(node('b','',g.after),change)
 }else delta.append(node('small','',g.practice?'Practice':g.assisted?'Assisted':'Unrated'))
 line.append(outcome,title,opponent,accuracy,delta)
 item.append(line)
 item.ontoggle=()=>{
  if(!item.open)return
  for(const sibling of item.parentElement?.querySelectorAll('details[open]')||[])if(sibling!==item)sibling.open=false
  if(!item.children[1])item.append(replay(g))
 }
 return item
}
export function archive(container,games){
 const root=node('div','ka-archive'),tools=node('div','ka-tools')
 const search=node('input')
 search.type='search'
 search.placeholder='Search opening, result, Elo, moves…'
 search.setAttribute('aria-label','Search saved games')
 const count=node('b')
 count.setAttribute('aria-live','polite')
 tools.append(count,search)
 const list=node('div','ka-list'),footer=node('div','ka-pagination')
 root.append(tools,list,footer)
 container.replaceChildren(root)
 let matches=[...games].reverse(),page=0
 function render(){
  count.textContent=matches.length+' game'+(matches.length===1?'':'s')
  const start=page*pageSize
  list.replaceChildren(...matches.slice(start,start+pageSize).map(entry))
  if(!matches.length)list.append(node('p','ka-empty',search.value?'No matching games. Try a different search.':'No games to display. Your games will appear here as you play.'))
  footer.replaceChildren()
  const pages=Math.ceil(matches.length/pageSize)
  if(pages<=1)return
  const jump=n=>{page=n;render();tools.scrollIntoView({block:'nearest'})}
  const prev=button('‹ Previous',()=>jump(page-1)),next=button('Next ›',()=>jump(page+1))
  prev.disabled=!page
  next.disabled=page===pages-1
  footer.append(prev,node('small','',page+1+' / '+pages),next)
 }
 search.oninput=()=>{
  page=0
  const q=search.value.trim().toLowerCase()
  matches=games.filter(g=>!q||[opening(g),mode(g),rival(g),side(g),result(g),g.reason,g.elo,stamp(g),g.moves.join(' ')].join(' ').toLowerCase().includes(q)).reverse()
  render()
 }
 render()
}
