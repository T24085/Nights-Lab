// Curated YouTube links. Keep the iframe mounted while the chess board updates.
const videos = [
  ['XtaEnxG2lbg','How to win at chess · 1','GothamChess','Lessons'],
  ['Pe9SdACSMwQ','Magnus plays Titled Tuesday','Magnus Carlsen','Blitz & rapid'],
  ['QvYQtRaLwA4','Carlsen vs Nakamura · Endgame','Magnus Carlsen|Hikaru Nakamura','Blitz & rapid'],
  ['fzMsesMEh1U','Ding vs Gukesh · World final','Ding Liren|Gukesh D','Tournaments'],
  ['1cn6s4yYi9I','Hikaru teaches tactics','Hikaru Nakamura','Lessons'],
  ['TemLSMDKSMw','A beginner opening','GothamChess','Lessons'],
  ['i3YMCZiwzII','Caruana vs Nakamura · Candidates','Fabiano Caruana|Hikaru Nakamura','Tournaments'],
  ['Jlu2VGzWvog','Sindarov vs Giri · Candidates','Javokhir Sindarov|Anish Giri','Tournaments'],
  ['x40GACYNhPc','Carlsen vs Nepomniachtchi · Tour final','Magnus Carlsen|Ian Nepomniachtchi','Tournaments'],
  ['rJ-aiLBH47Q','Firouzja vs Wei Yi · EWC','Alireza Firouzja|Wei Yi','Tournaments'],
  ['p1REM-vhMl0','Nakamura vs So · Speed chess','Hikaru Nakamura|Wesley So','Blitz & rapid'],
  ['UzWi7veZv2E','Keymer vs Abdusattorov · Prague','Vincent Keymer|Nodirbek Abdusattorov','Tournaments'],
  ['kJScy7kez3g','Pragg vs Arjun · UZ Chess Cup','Praggnanandhaa R|Erigaisi Arjun','Tournaments'],
  ['W_9TO0eOU7Q','Ju vs Lei · World final','Ju Wenjun|Lei Tingjie','Women’s chess'],
  ['3pFwFhRTuzQ','Carlsen & Caruana review their games','Magnus Carlsen|Fabiano Caruana','Lessons'],
  ['a3fp1-4alBo','How to win at chess · 800–1600','GothamChess','Lessons'],
  ['9F_zYCsTN7k','Duda vs Anand · Global Chess League','Jan-Krzysztof Duda|Viswanathan Anand','Tournaments'],
  ['Z0C0jdwu2XI','Domínguez vs Aronian · Nations Cup','Leinier Dominguez Perez|Levon Aronian','Tournaments'],
  ['P6VfGG8o5oI','Carlsen vs Lê · World blitz','Magnus Carlsen|Le Quang Liem','Blitz & rapid'],
  ['7ibUZluoa44','Van Foreest vs Giri · Chennai','Jorden Van Foreest|Anish Giri','Tournaments'],
  ['lDZMApNUE3Q','Tabatabaei vs So · Grand Prix','M. Amin Tabatabaei|Wesley So','Tournaments'],
  ['zwqPAjjugaY','Hou Yifan vs Judit Polgár','Hou Yifan|Judit Polgar','Women’s chess'],
  ['qsfvMevE9E0','Zhu vs Assaubayeva · Candidates','Zhu Jiner|Bibisara Assaubayeva','Women’s chess'],
  ['gmGYzRmz7AQ','Goryachkina vs Tan · Candidates','Aleksandra Goryachkina|Tan Zhongyi','Women’s chess'],
  ['oCYZadlaAN8','Shuvalova vs Muzychuk · World rapid','Polina Shuvalova|Anna Muzychuk','Women’s chess'],
  ['q7xW4TMVnOs','Deshmukh vs Koneru · World Cup','Divya Deshmukh|Humpy Koneru','Women’s chess'],
  ['0sk6XjhDTgI','Erdoğmuş vs Carlsen · Turkish','Yagiz Kaan Erdogmus|Magnus Carlsen','Tournaments'],
  ['0kXqgZ7XLkk','Rapport vs Andreikin · Grand Prix','Richard Rapport|Dmitry Andreikin','Tournaments'],
  ['t3ngy-wCEGE','Niemann vs MVL · German','Hans Moke Niemann|Maxime Vachier-Lagrave','Blitz & rapid'],
  ['1raRvomNzCA','Mamedyarov vs Nihal · Tata Steel','Shakhriyar Mamedyarov|Nihal Sarin','Tournaments'],
  ['2UnGqzK9P34','Carlsen vs Maghsoodloo · Speed chess','Magnus Carlsen|Parham Maghsoodloo','Blitz & rapid'],
  ['O4IK-DOB2GY','Banter Blitz with Magnus','Magnus Carlsen','Blitz & rapid'],
  ['iTR4OBr13bY','An easy chess opening','GothamChess','Lessons'],
].map(([id,title,names,category])=>({id,title,players:names.split('|'),category}))

const players=[...new Set(videos.flatMap(v=>v.players))].sort()
const youtube='https://www.youtube.com'
const videoId=/^[A-Za-z0-9_-]{11}$/
function parseVideo(input){
  try{
    const url=new URL(input)
    if(!['http:','https:'].includes(url.protocol))return
    const host=url.hostname.replace(/^(www|m)\./,'')
    const [,kind,id]=url.pathname.split('/')
    if(host==='youtu.be')return kind
    if(!['youtube.com','youtube-nocookie.com'].includes(host))return
    if(kind==='watch')return url.searchParams.get('v')
    if(['embed','live','shorts'].includes(kind))return id
  }catch{}
}

export function initWatch(el){
  if(!el||el.querySelector('.kl-watch'))return
  const panel=document.createElement('div')
  panel.className='kl-watch'
  panel.innerHTML=`
    <div class="kw-row kw-top">
      <label>WATCH &amp; LEARN</label>
      <a class="kw-open" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
    </div>
    <iframe allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>
    <div class="kw-row kw-browse">
      <button class="kw-prev" type="button" title="Previous video" aria-label="Previous video">‹</button>
      <select class="kw-video" aria-label="Current video"></select>
      <button class="kw-next" type="button" title="Next video" aria-label="Next video">›</button>
    </div>
    <div class="kw-options">
      <select class="kw-filter" aria-label="Filter by player or category"></select>
      <button type="button" class="kw-more" aria-expanded="false">＋ Video</button>
    </div>
    <div class="kw-add" hidden>
          <form>
            <label>Watch a YouTube video or live stream
              <input required placeholder="Paste YouTube link" maxlength="2048" type="url">
            </label>
            <button type="submit">Load video</button>
          </form>
          <form class="kw-search" action="https://www.youtube.com/results" method="get" target="_blank" rel="noopener noreferrer">
            <input name="search_query" aria-label="Find chess videos" required placeholder="Player or topic" maxlength="120">
            <button>Search YouTube ↗</button>
          </form>
    </div>
    <div class="kw-row kw-live">
      <small>Streams</small>
      <a href="https://www.youtube.com/@FIDE_chess/streams" target="_blank" rel="noopener noreferrer">FIDE ↗</a>
      <a href="https://www.youtube.com/@chess/streams" target="_blank" rel="noopener noreferrer">Chess.com ↗</a>
    </div>`
  el.append(panel)
  const $=sel=>panel.querySelector(sel)
  const frame=$('iframe'),filter=$('.kw-filter'),choice=$('.kw-video')
  const prev=$('.kw-prev'),next=$('.kw-next'),more=$('.kw-more')
  const add=$('.kw-add')
  function expand(state){
    add.hidden=!state
    more.setAttribute('aria-expanded',String(state))
    more.textContent=state?'Close':'＋ Video'
  }
  more.onclick=()=>expand(add.hidden)
  let custom=null,queue=[]
  filter.add(new Option('All videos',''))
  filter.add(new Option('Magnus Carlsen','Magnus Carlsen'))
  filter.add(new Option('GothamChess','GothamChess'))
  for(const [label,items] of [['Browse',[...new Set(videos.map(v=>v.category))]],['Players',players.filter(x=>!['Magnus Carlsen','GothamChess'].includes(x))]]){
    const group=document.createElement('optgroup')
    group.label=label
    for(const name of items)group.append(new Option(name,name))
    filter.append(group)
  }
  function load(){
    const video=queue[choice.selectedIndex]
    if(!video)return
    frame.title='YouTube · '+video.title
    choice.title=video.title
    $('.kw-open').href=youtube+'/watch?v='+video.id
    if(frame.dataset.video!==video.id){
      frame.dataset.video=video.id
      frame.src='https://www.youtube-nocookie.com/embed/'+video.id+'?rel=0&playsinline=1'
    }
    expand(false)
  }
  function browse(name=''){
    filter.value=name
    queue=videos.filter(v=>!name||v.players.includes(name)||v.category===name)
    if(!name&&custom)queue.unshift(custom)
    choice.replaceChildren(...queue.map(v=>new Option(v.title,v.id)))
    prev.disabled=next.disabled=queue.length<2
    load()
  }
  choice.onchange=load
  filter.onchange=()=>browse(filter.value)
  function skip(n){
    choice.selectedIndex=(choice.selectedIndex+n+queue.length)%queue.length
    load()
  }
  next.onclick=()=>skip(1)
  prev.onclick=()=>skip(-1)
  const url=$('input[type=url]')
  url.oninput=()=>url.setCustomValidity('')
  $('form').onsubmit=e=>{
    e.preventDefault()
    const id=parseVideo(url.value.trim())
    if(!id||!videoId.test(id)){
      url.setCustomValidity('Paste a direct YouTube video or stream link.')
      url.reportValidity()
      return
    }
    custom={id,title:'Your YouTube video'}
    url.value=''
    browse()
    choice.focus()
  }
  document.addEventListener('watch-player',e=>{
    const player=String(e.detail||'').trim()
    if(!player)return
    const name=players.find(x=>x.localeCompare(player,'en',{sensitivity:'base'})===0)
    if(!name){
      window.open(youtube+'/results?search_query='+encodeURIComponent(player+' chess'),'_blank','noopener,noreferrer')
      return
    }
    browse(name)
    panel.scrollIntoView({block:'nearest'})
  })
  document.documentElement.dataset.watchReady='1'
  browse()
}
