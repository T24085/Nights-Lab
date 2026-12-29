const key = 'knight.cup.v1'
const levels = [400, 600, 800, 1000, 1200, 1320, ...Array.from({length:18}, (_,i)=>1400+100*i)]
const scores = {win:1, draw:0.5, loss:0}
const otherBoard = [[2,3], [3,1], [1,2]]
const points = n => Number.isInteger(n) ? String(n) : Math.floor(n) ? Math.floor(n)+'½' : '½'

function load() {
  try {
    const cup = JSON.parse(localStorage.getItem(key))
    if (cup && typeof cup.id === 'string' && /^\d+\+\d+$/.test(cup.tc)
      && Array.isArray(cup.ratings) && cup.ratings.length === 3 && cup.ratings.every(n=>levels.includes(n))
      && Array.isArray(cup.rounds) && cup.rounds.length <= 3
      && cup.rounds.every(r=>[0,0.5,1].includes(r.main) && [0,0.5,1].includes(r.sim))) return cup
  } catch { /* Ignore incomplete local data. */ }
  return null
}

function descriptor(cup) {
  if (!cup || cup.rounds.length >= 3) return null
  const i = cup.rounds.length
  return {id:cup.id, round:i+1, side:i===1?'b':'w', elo:cup.ratings[i], tc:cup.tc}
}

export function currentCup() {
  return descriptor(load())
}

export function startCup(elo, tc='0+0') {
  // Never replace an unfinished tournament. End it explicitly first.
  const pending = currentCup()
  if (pending) return pending
  const center = levels.reduce((a,b)=>Math.abs(b-elo)<Math.abs(a-elo)?b:a,1000)
  const first = Math.max(0, Math.min(levels.length-3,levels.indexOf(center)-1))
  const cup = {
    id:crypto.randomUUID(), tc:/^\d+\+\d+$/.test(tc)?String(tc):'0+0',
    ratings:levels.slice(first,first+3), rounds:[]
  }
  localStorage.setItem(key,JSON.stringify(cup))
  return descriptor(cup)
}

// Sample the second board once per round and persist the outcome, never the RNG.
function simulate(a,b) {
  const expected = 1/(1+10**((b-a)/400))
  const draw = 0.3 * 4 * expected * (1-expected)
  const n = Math.random()
  return n < expected-draw/2 ? 1 : n < expected+draw/2 ? 0.5 : 0
}

export function finishRound(id,round,result) {
  const cup = load()
  const game = descriptor(cup)
  if (!game || id!==game.id || round!==game.round || !Object.hasOwn(scores,result)) return game
  const [a,b] = otherBoard[round-1]
  const sim = simulate(cup.ratings[a-1],cup.ratings[b-1])
  cup.rounds.push({main:scores[result],sim})
  localStorage.setItem(key,JSON.stringify(cup))
  return descriptor(cup)
}

function table(cup) {
  const rows = ['You',...cup.ratings.map(n=>'Stockfish '+(n<1320?'≈':'')+n)].map((name,id)=>({
    id, name, score:0, wins:0, sb:0, games:[]
  }))
  function pair(a,b,s) {
    for (const [i,j,value] of [[a,b,s],[b,a,1-s]]) {
      const row=rows[i]
      row.score+=value
      if(value===1)row.wins++
      row.games.push([j,value])
    }
  }
  cup.rounds.forEach(({main,sim},i)=>{
    pair(0,i+1,main)
    pair(...otherBoard[i],sim)
  })
  for (const row of rows) {
    row.sb = row.games.reduce((sum,[j,value])=>sum+rows[j].score*value,0)
  }
  const compare = (a,b)=>b.score-a.score || b.wins-a.wins || b.sb-a.sb
  const ranked = [...rows].sort(compare)
  ranked.forEach((row,i)=>{row.rank=i && compare(row,ranked[i-1])===0?ranked[i-1].rank:i+1})
  return {rows,ranked}
}

function playing(game) {
  try {
    const meta=JSON.parse(localStorage.knight||'{}').meta
    return !meta?.end && meta?.cup?.id===game.id && meta.cup.round===game.round
  } catch {return false}
}

function add(parent,tag,cls,text) {
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text!=null)el.textContent=text
  parent.appendChild(el)
  return el
}

export function renderCup(el,onNext,onEnd) {
  const cup=load()
  const detailsOpen=el.querySelector('.cup-rounds')?.open
  el.replaceChildren()
  el.hidden=!cup
  if(!cup)return
  const game=descriptor(cup)
  const {rows,ranked}=table(cup)
  const box=add(el,'div','cup-box')
  const title=add(box,'div','cup-head')
  add(title,'b',null,game?'Round '+game.round+' of 3':'Final standings')
  add(title,'small',null,'Round robin · '+(cup.tc==='0+0'?'Untimed':cup.tc))
  if(game) {
    add(box,'div','cup-match','You play '+(game.side==='w'?'White':'Black')+' vs '+rows[game.round].name)
    if(!playing(game)) {
      const next=add(box,'button','primary cup-next','Start round '+game.round+' →')
      next.type='button'
      next.onclick=()=>{
        const pending=currentCup()
        if(pending?.id===game.id && pending.round===game.round && !playing(pending))onNext(pending)
        else renderCup(el,onNext,onEnd)
      }
    }
  } else {
    const champions=ranked.filter(r=>r.rank===1)
    const headline=champions.length>1?'Shared title · '+champions.map(r=>r.name).join(' & '):
      champions[0].id===0?'You won the tournament!':'Champion · '+champions[0].name
    add(box,'div','cup-match',headline)
  }
  const t=add(box,'table','cup-standings')
  t.setAttribute('aria-label','Tournament standings')
  const top=t.createTHead().insertRow()
  for(const label of ['#','Player','Wins','SB','Pts'])add(top,'th',null,label).scope='col'
  const tbody=t.createTBody()
  for(const r of ranked) {
    const tr=tbody.insertRow()
    if(!r.id)tr.className='cup-me'
    for(const value of [r.rank,r.name,r.wins,r.sb,points(r.score)])tr.insertCell().textContent=value
  }
  const footer=add(box,'div','cup-foot')
  const details=add(footer,'details','cup-rounds')
  details.open=!!detailsOpen
  add(details,'summary',null,'Pairings & rules')
  for(const [i,[a,b]] of otherBoard.entries()) {
    const item=cup.rounds[i]
    const desc=(x,y,s)=>rows[x].name+' '+(s==null?'vs':points(s)+'–'+points(1-s))+' '+rows[y].name
    add(details,'b',null,'Round '+(i+1)+' · '+(i===1?'Black':'White'))
    add(details,'div',null,desc(0,i+1,item?.main))
    add(details,'div',null,desc(a,b,item?.sim)+' (simulated)')
  }
  add(details,'p',null,'A win earns 1 point, a draw ½. The other board is simulated from Elo. Ties go to more wins, then Sonneborn–Berger (SB): the points of opponents you beat, plus half the points of those you drew. Equal scores after both checks share the title.')
  const end=add(footer,'button','cup-exit',game?'End tournament':'Dismiss')
  end.type='button'
  end.onclick=()=>{
    if(load()?.id!==cup.id)return renderCup(el,onNext,onEnd)
    if(game&&!confirm('End this tournament and clear its standings? Your archived games will stay saved.'))return
    localStorage.removeItem(key)
    renderCup(el,onNext,onEnd)
    if(game)onEnd?.()
  }
}
