const outcomes=['win','draw','loss']
const colors=['#79baff','#bba4ff','#ff839a']
const gradeNames=['Best','Good','Inaccuracy','Mistake','Blunder']
const gradeColors=['#79baff','#bba4ff','#dddffc','#ffad84','#ff839a']
const pct=(a,b)=>b?Math.round(100*a/b)+'%':'—'
const qty=(n,name)=>n.toLocaleString()+' '+name+(n===1?'':'s')

function add(parent,tag,cls,text){
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(text!=null)node.textContent=text
 parent.append(node)
 return node
}
function panel(grid,name,sub){
 const box=add(grid,'div','kl-panel')
 add(box,'h3','kl-name',name)
 add(box,'div','kl-caption',sub)
 return box
}

// Each trend is a keyboard-accessible scrubber. Only numeric coordinates and
// fixed palette values enter the SVG; player data is displayed as text.
function trend(grid,all,rating){
 const games=rating?all.filter(g=>g.rated&&Number.isFinite(g.before)&&Number.isFinite(g.after)):
   all.filter(g=>Number.isFinite(g.accuracy))
 const box=panel(grid,rating?'Elo progression':'Move score by game',
  qty(games.length,rating?'rated game':'scored game')+' · Oldest to newest')
 if(!games.length){
  add(box,'div','kl-hint',rating?'Finish a rated game to see your Elo change.':'Your move score appears after your moves are analyzed.')
  return
 }
 const points=games.map(g=>rating?g.after:g.accuracy)
 if(rating)points.unshift(games[0].before)
 let low=0,high=100
 if(rating){
  low=Math.floor((points.reduce((a,b)=>Math.min(a,b))-5)/10)*10
  high=Math.ceil((points.reduce((a,b)=>Math.max(a,b))+5)/10)*10
 }
 const last=points.length-1,accent=rating?colors[0]:colors[1]
 const x=i=>last?100*i/last:50
 const y=v=>100*(high-v)/(high-low)
 const fmt=v=>Number(v.toFixed(1))+(rating?'':'%')
 const graph=add(box,'div','kl-graph')
 graph.style.setProperty('--accent',accent)
 for(let k=0;k<5;k++){
  const label=add(graph,'div','kl-tick',fmt(high-k*(high-low)/4))
  label.style.top=k*25+'%'
 }
 const path=points.map((v,i)=>x(i).toFixed(3)+','+y(v).toFixed(3)).join(' ')
 graph.innerHTML+='<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 '+path+' 100,100" fill="currentColor" fill-opacity="0.09"/><polyline points="'+path+'" vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>'
 if(points.length<22)points.forEach((v,i)=>{
  const dot=add(graph,'div','kl-dot')
  dot.style.left=x(i)+'%'
  dot.style.top=y(v)+'%'
 })
 const cursor=add(graph,'div','kl-cursor')
 const marker=add(cursor,'div','kl-dot')
 const detail=add(box,'div','kl-detail')
 const label=add(detail,'div')
 const value=add(detail,'b')
 value.style.color=accent
 graph.tabIndex=0
 graph.setAttribute('role','slider')
 graph.setAttribute('aria-valuemin','0')
 graph.setAttribute('aria-valuemax',String(last))
 graph.setAttribute('aria-label',rating?'Elo by rated game':'Move score by scored game')
 let index
 function select(i){
  index=Math.max(0,Math.min(last,i))
  cursor.style.left=x(index)+'%'
  marker.style.top=y(points[index])+'%'
  const game=games[index-(rating?1:0)]
  let description='Starting Elo'
  if(game){
   const date=new Date(game.ended)
   const when=Number.isFinite(date.getTime())?date.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' · ':''
   description=when+game.result.toUpperCase()+' vs '+(game.opponent||game.elo)
  }
  label.textContent=description
  const change=game&&rating?game.after-game.before:0
  value.textContent=fmt(points[index])+(change?' ('+(change>0?'+':'')+change+')':'')
  graph.setAttribute('aria-valuenow',String(index))
  graph.setAttribute('aria-valuetext',description+', '+value.textContent)
 }
 function inspect(e){
  const bounds=graph.getBoundingClientRect()
  if(bounds.width)select(Math.round((e.clientX-bounds.left)/bounds.width*last))
 }
 graph.onpointerdown=inspect
 graph.onpointermove=e=>{if(e.buttons||e.pointerType==='mouse')inspect(e)}
 graph.onkeydown=e=>{
  const i=({ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index+1,ArrowDown:index-1,Home:0,End:last})[e.key]
  if(Number.isInteger(i)){e.preventDefault();select(i)}
 }
 select(last)
}

function results(games){
 return outcomes.map(k=>games.filter(g=>g.result===k).length)
}
function mix(grid,games){
 const counts=results(games)
 const panelEl=panel(grid,'Results',qty(games.length,'finished game'))
 const body=add(panelEl,'div','kl-results')
 const ring=add(body,'div','kl-ring')
 let offset=0
 const arcs=counts.map((n,i)=>{
  const length=100*n/games.length
  const arc='<circle cx="50" cy="50" r="43" pathLength="100" stroke="'+colors[i]+'" stroke-dasharray="'+length+' 100" stroke-dashoffset="'+(-offset)+'"/>'
  offset+=length
  return n?arc:''
 }).join('')
 ring.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke-width="10" transform="rotate(-90 50 50)">'+arcs+'</g></svg>'
 const center=add(ring,'div')
 add(center,'b',null,pct(counts[0],games.length))
 add(center,'div',null,'Win rate')
 const legend=add(body,'div','kl-legend')
 counts.forEach((n,i)=>{
  const row=add(legend,'div')
  add(row,'div','kl-swatch').style.backgroundColor=colors[i]
  add(row,'div',null,['Wins','Draws','Losses'][i])
  add(row,'b',null,n.toLocaleString())
 })
}
function grades(grid,games){
 const counts=gradeNames.map(key=>games.reduce((sum,g)=>{
  const n=g.counts?.[key]
  return sum+(Number.isSafeInteger(n)&&n>0?n:0)
 },0))
 const total=counts.reduce((sum,n)=>sum+n,0)
 const box=panel(grid,'Move quality',qty(total,'graded move'))
 if(!total){add(box,'div','kl-hint','Move grades appear here after analysis.');return}
 const bars=add(box,'div','kl-grades')
 counts.forEach((n,i)=>{
  const row=add(bars,'div','kl-grade')
  add(row,'div',null,['Best','Good','Inaccuracies','Mistakes','Blunders'][i])
  const bar=add(row,'div','kl-track')
  const fill=add(bar,'div')
  fill.style.backgroundColor=gradeColors[i]
  fill.style.width=(100*n/total)+'%'
  add(row,'b',null,n.toLocaleString())
  add(row,'div','kl-percent',pct(n,total))
 })
}
function breakdown(grid,games,side){
 const box=panel(grid,side?'By color':'By opening','Wins / draws / losses · Win rate')
 const groups=new Map(side?[['White',[]],['Black',[]]]:[])
 for(const game of games){
  const key=side?(game.side==='w'?'White':'Black'):(game.opening||'Unclassified')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(game)
 }
 const rows=[...groups]
 if(!side)rows.sort((a,b)=>b[1].length-a[1].length)
 let parent=box
 rows.forEach(([name,list],i)=>{
  if(i===4){
   parent=add(box,'details','kl-more')
   add(parent,'summary',null,qty(rows.length-4,'more opening'))
  }
  const counts=results(list)
  const data=add(parent,'div','kl-data')
  add(data,'div',null,name)
  add(data,'div','kl-score',counts.join(' / '))
  add(data,'b',null,pct(counts[0],list.length))
  const track=add(parent,'div','kl-track')
  if(list.length)counts.forEach((n,j)=>{
   const part=add(track,'div')
   part.style.width=100*n/list.length+'%'
   part.style.backgroundColor=colors[j]
  })
 })
}

export function charts(container,games){
 const completed=games.filter(g=>outcomes.includes(g.result))
 container.replaceChildren()
 const grid=add(container,'div','kl-charts')
 if(!completed.length){
  const box=panel(grid,'Your first data point','Finish a game in this selection to see Elo, move score, results and move quality.')
  box.style.gridColumn='1 / -1'
  return
 }
 trend(grid,completed,true)
 trend(grid,completed,false)
 mix(grid,completed)
 grades(grid,completed)
 breakdown(grid,completed,true)
 breakdown(grid,completed,false)
}
