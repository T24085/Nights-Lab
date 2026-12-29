const $=id=>document.getElementById(id)
export const controls=['0+0','1+0','2+1','3+0','3+2','5+0','5+3','10+0','15+10','30+0','60+30']
export function tempo(tc){
 const [min,inc]=tc.split('+').map(Number)
 const n=min*60+inc*40
 return !n?'Training':n<180?'Bullet':min<10?'Blitz':n<3600?'Rapid':'Classical'
}
export function clock(tc){
 const [min,inc]=tc.split('+').map(Number)
 return min?{w:min*60000,b:min*60000,inc:inc*1000,since:Date.now()}:null
}
export function left(c,turn,color,now=Date.now()){
 return Math.max(0,c[color]-(turn===color&&c.since?Math.max(0,now-c.since):0))
}
export function format(ms){
 const tenths=Math.ceil(ms/100)
 if(tenths<100)return (tenths/10).toFixed(1)
 const secs=Math.ceil(ms/1000)
 return Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
}
export function flagResult(board,side){
 const flag=board.turn()
 const other=board.board().flat().filter(p=>p&&p.color!==flag&&p.type!=='k')
 const bare=board.board().flat().filter(p=>p&&p.color===flag&&p.type!=='k').length===0
 if(!other.length||(bare&&other.length===1&&'bn'.includes(other[0].type)))return 'draw'
 return flag===side?'loss':'win'
}
export function outcome(board,meta,side){
 if(meta.end==='resign')return 'loss'
 if(meta.end==='timeout')return flagResult(board,side)
 if(board.isCheckmate())return board.turn()===side?'loss':'win'
 if(board.isDraw())return 'draw'
 return null
}
export function showSetup(mode,start){
 const d=$('setup'),buttons=$('times')
 let chosen=mode==='blitz'?'3+2':mode==='cup'?'5+3':'0+0'
 const Bot=$('setupElo')
 Bot.replaceChildren(...Array.from($('level').options,x=>x.cloneNode(true)))
 Bot.value=localStorage.level||'1000'
 function update(){
  $('setupTitle').textContent=mode==='cup'?'Round-robin tournament':'Play Stockfish'
  $('setupInfo').textContent=(mode==='cup'?'Play three opponents, alternating colors. Other boards are simulated. ':'')+(chosen==='0+0'&&mode!=='cup'?'Untimed play with hints, voice coaching and takebacks.':'Clocks start immediately in timed games. Hints and takebacks are off until the game ends. Leaving a competitive game counts as a loss.')
  $('playWhite').hidden=$('playBlack').hidden=mode==='cup'
  $('startCup').hidden=mode!=='cup'
  for(const b of buttons.children)b.setAttribute('aria-pressed',String(b.dataset.time===chosen))
  $('timeNote').textContent=chosen==='0+0'?'No clock':chosen.split('+')[0]+' minutes per side · '+chosen.split('+')[1]+' seconds added per move'
 }
 buttons.replaceChildren()
 for(const tc of controls){
  const b=document.createElement('button')
  b.dataset.time=tc;b.type='button'
  b.innerHTML='<b>'+(tc==='0+0'?'∞':tc)+'</b><small>'+(tc==='0+0'?'Untimed':tempo(tc))+'</small>'
  b.onclick=()=>{chosen=tc;update()}
  buttons.append(b)
 }
 const go=side=>{d.close();start({side,tc:chosen,elo:+Bot.value,cup:mode==='cup'})}
 $('playWhite').onclick=()=>go('w')
 $('playBlack').onclick=()=>go('b')
 $('startCup').onclick=()=>go('w')
 $('cancelSetup').onclick=()=>d.close()
 update();d.showModal()
}
