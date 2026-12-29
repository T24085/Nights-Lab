const by=id=>document.getElementById(id)
const synth=window.speechSynthesis
const pieces={N:'knight',B:'bishop',K:'king',R:'rook',Q:'queen'}
const ranks=['','one','two','three','four','five','six','seven','eight']
const file=f=>f==='a'?'ay':f.toUpperCase()
export function pronounce(text){
 return text.replace(/\b(O-O(?:-O)?|([KQRBN])?([a-h]?[1-8]?)(x?)([a-h])([1-8])(?:=([QRBN]))?)\b[+#]?/g,
 (_,notation,kind,origin,takes,f,r,promo)=>{
   if(notation.startsWith('O'))return notation==='O-O'?'castling king side':'castling queen side'
   const from=origin?' from '+[...origin].map(c=>ranks[c]||file(c)).join(' '):''
   return (pieces[kind]||'')+from+(takes?' takes on ':kind?' to ':'')+file(f)+' '+ranks[r]+(promo?' promoting to '+pieces[promo]:'')
 }).replace(/\b([a-h])-pawn/g,(_,f)=>file(f)+' pawn')
}
let ctx,active,variant=0,voices=[],enabled=false
const clips={}
const urls=['move1','move2','move3','castle','capture']
const volume=id=>Number(by(id).value)/100
function unlock(){
 enabled=true
 if(!window.AudioContext)return
 if(!ctx){
  ctx=new AudioContext({latencyHint:"interactive"})
  for(const name of urls)clips[name]=fetch('tap-'+name+'.wav').then(r=>r.arrayBuffer()).then(data=>ctx.decodeAudioData(data)).catch(()=>null)
 }
 if(ctx.state==='suspended')ctx.resume().catch(()=>{})
}
for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,unlock,{capture:true,passive:true})
async function sound(name){
 if(!ctx||!volume('piecesVolume')||document.hidden)return
 const clip=await clips[name]
 if(!clip)return
 const src=ctx.createBufferSource(),gain=ctx.createGain()
 src.buffer=clip
 src.playbackRate.value=.98+Math.random()*.04
 gain.gain.value=volume('piecesVolume')
 src.connect(gain).connect(ctx.destination)
 src.start()
}
export function clickPiece(move){
 const name=move.captured?'capture':move.isKingsideCastle()||move.isQueensideCastle()?'castle':'move'+(1+(variant++%3))
 sound(name)
}
function refreshVoices(){
 const select=by('speaker')
 voices=(synth?.getVoices()||[]).filter(v=>/^en/i.test(v.lang)&&v.localService)
 select.replaceChildren(new Option('Device default',''))
 for(const v of voices)select.add(new Option(v.name.replace(/ - English.*/,''),v.voiceURI))
 if(voices.some(v=>v.voiceURI===localStorage.speaker))select.value=localStorage.speaker
}
function setActive(u){
 active=u
 by('repeat').textContent=u?'■ Stop':'▶ Listen'
}
export function hush(){
 if(active){setActive(null);synth.cancel()}
}
export function say(text,manual=false){
 hush()
 if(!text||!enabled||document.hidden||by('mic').getAttribute('aria-pressed')==='true'||(!manual&&!by('autoTalk').checked))return
 if(!synth||!window.SpeechSynthesisUtterance){by('speechError').textContent='Speech unavailable in this browser.';return}
 const u=new SpeechSynthesisUtterance(pronounce(text))
 const voice=voices.find(v=>v.voiceURI===by('speaker').value)||voices[0]
 u.lang=voice?.lang||'en-US'
 if(voice)u.voice=voice
 u.rate=Number(by('pace').value)
 u.volume=volume('coachVolume')
 by('speechError').textContent=''
 setActive(u)
 u.onend=()=>{if(active===u)setActive(null)}
 u.onerror=e=>{
  if(active!==u)return
  setActive(null)
  if(!['canceled','interrupted'].includes(e.error))by('speechError').textContent='Couldn’t speak. Try Listen or choose another device voice.'
 }
 synth.speak(u)
}
export function setupAudio(read){
 refreshVoices()
 synth?.addEventListener('voiceschanged',refreshVoices)
 for(const id of ['pace','coachVolume','piecesVolume']){
  const input=by(id)
  input.value=localStorage[id]??input.value
  input.oninput=()=>{localStorage[id]=input.value}
 }
 by('autoTalk').checked=localStorage.autoTalk!=='false'
 by('autoTalk').onchange=()=>{
  localStorage.autoTalk=by('autoTalk').checked
  if(!by('autoTalk').checked)hush()
  else say(read())
 }
 by('speaker').onchange=()=>{localStorage.speaker=by('speaker').value;say('Let’s look at your next move.',true)}
 by('piecesVolume').onchange=()=>sound('move1')
 by('repeat').onclick=()=>active?hush():say(read(),true)
 by('audioButton').onclick=()=>{hush();by('audioPanel').showModal()}
 by('preview').onclick=()=>say('Knight to F three. This develops your knight and protects the center.',true)
 by('audioPanel').onclose=hush
 by('mic').addEventListener('click',hush,true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hush()})
}
