const root='https://ratings.fide.com/'
const listName={standard:'open',rapid:'men_rapid',blitz:'men_blitz'}
const displayName=player=>['CHN','VIE'].includes(player.fed)?player.name.replace(',',''):player.name.split(', ').reverse().join(' ')
const normalize=text=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const make=(type,text)=>{
 const node=document.createElement(type)
 node.textContent=text
 return node
}
function link(text,href,title){
 const node=make('a',text)
 node.href=href
 node.title=title
 node.target='_blank'
 node.rel='noopener noreferrer'
 return node
}
function getRankings(){
 return fetch('/api/ranks').then(async response=>{
  if(!response.ok)throw Error('Rankings unavailable')
  const data=await response.json()
  if(!data.open?.rows?.length)throw Error('Missing rankings')
  return data
 })
}
export function initRanks(el){
 el.classList.add('kl-ranks')
 el.innerHTML=`
  <div class="kr-head"><h3>World top 100</h3><a target="_blank" rel="noopener noreferrer" href="https://ratings.fide.com/top.phtml">FIDE ↗</a></div>
  <div class="kr-filter">
   <select aria-label="Ranking format"><option value="standard">Classical</option><option value="rapid">Rapid</option><option value="blitz">Blitz</option></select>
   <select aria-label="Ranking category"><option value="open">Open</option><option value="women">Women</option></select>
   <time></time>
  </div>
  <input type="search" aria-label="Search world rankings" placeholder="Search player or federation" maxlength="80" autocomplete="off">
  <div class="kr-scroll" tabindex="0" role="region" aria-label="World chess rankings">
   <table><thead><tr><th>#</th><th>Player</th><th>Fed.</th><th>Elo</th><th>Video</th></tr></thead><tbody></tbody></table>
   <div class="kr-status" role="status">Loading rankings…</div>
  </div>
  <small>Names open FIDE profiles. Some videos open in a new YouTube tab.</small>`
 const [format,category]=el.querySelectorAll('select')
 const time=el.querySelector('time'),input=el.querySelector('input'),body=el.querySelector('tbody')
 const status=el.querySelector('.kr-status'),scroller=el.querySelector('.kr-scroll')
 let data
 function render(){
  const key=category.value==='women'?'women'+(format.value==='standard'?'':'_'+format.value):listName[format.value]
  const list=data?.[key]
  if(!list)return
  time.dateTime=list.month
  time.textContent=new Date(list.month+'-01T00:00:00Z').toLocaleDateString('en',{timeZone:'UTC',year:'numeric',month:'short'})
  const tokens=normalize(input.value).split(' ')
  const fragment=document.createDocumentFragment()
  for(const player of list.rows){
   const name=displayName(player)
   const haystack=normalize(name+' '+player.fed)
   if(!tokens.every(token=>haystack.includes(token)))continue
   const tr=document.createElement('tr'),profile=link(name,root+'profile/'+player.id,name+' on FIDE')
   const title='Watch '+name+' · May open YouTube in a new tab'
   const video=link('', 'https://www.youtube.com/results?search_query='+encodeURIComponent(name+' chess'),title)
   video.setAttribute('aria-label',title)
   video.innerHTML='<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><rect x="0" y="1" width="18" height="14" rx="4" fill="currentColor"/><path d="M7 4.5v7L13 8z" fill="#101c35"/></svg>'
   video.onclick=e=>{
    if(document.documentElement.dataset.watchReady!=='1'||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    document.dispatchEvent(new CustomEvent('watch-player',{detail:name}))
   }
   for(const item of [player.rank,profile,player.fed,player.elo,video]){
    const td=document.createElement('td')
    td.append(item)
    tr.append(td)
   }
   fragment.append(tr)
  }
  body.replaceChildren(fragment)
  status.textContent=body.rows.length?'':'No matches in this list.'
  status.hidden=!!body.rows.length
  scroller.scrollTop=0
 }
 format.onchange=category.onchange=input.oninput=render
 const adopt=next=>{
  if(!data||Object.keys(next).some(k=>next[k].month>data[k]?.month||JSON.stringify(next[k])!==JSON.stringify(data[k]))){
   data=next
   render()
  }
 }
 // Render instantly from the shipped lists when the current source is slow.
 let fetched=false
 getRankings().then(next=>{fetched=true;adopt(next)}).catch(()=>{
  if(!data)status.textContent='Rankings unavailable. Visit FIDE above.'
 })
 fetch('/rankings.json').then(res=>res.json()).then(next=>{if(!fetched)adopt(next)}).catch(()=>{})
}
