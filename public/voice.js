import {parseMove} from './spoken.js'
const grammar=JSON.stringify('a b c d e f g h alpha bravo charlie delta echo foxtrot golf hotel one two three four five six seven eight king queen bishop knight rook pawn move from to takes take captures capture on castle side short long promote promotion into please check checkmate my the [unk]'.split(' '))
let model
async function load(){
 if(!window.Vosk)await import('./vosk.js')
 return window.Vosk.createModel(new URL('english.tar.gz',location.href).href,-1)
}
export function voiceControl(getGame,submit){
 const button=document.querySelector('#mic'),label=button.querySelector('span'),note=document.querySelector('#heard')
 let current
 function stop(message=''){
  const s=current
  current=null
  if(s){
   clearTimeout(s.timer)
   if(s.node){s.node.onaudioprocess=null;s.node.disconnect()}
   s.stream?.getTracks().forEach(t=>t.stop())
   s.ctx?.close().catch(()=>{})
   s.rec?.remove()
  }
  label.textContent='Voice'
  button.setAttribute('aria-pressed','false')
  note.textContent=message
  button.disabled=!getGame()
 }
 function sync(){
  if(current)stop()
  button.disabled=!getGame()
 }
 button.onclick=async()=>{
  if(current)return stop('Voice canceled.')
  const game=getGame()
  if(!game)return
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)return stop('Use a recent browser on the secure Tailscale link.')
  const s=current={}
  label.textContent='Cancel'
  button.setAttribute('aria-pressed','true')
  note.textContent='Preparing voice… First use loads 40 MB. Audio stays on this device.'
  try{
   s.ctx=new AudioContext({sampleRate:16000})
   await s.ctx.resume()
   if(s!==current)return
   model??=load().catch(e=>{model=null;throw e})
   const engine=await model
   if(s!==current)return
   note.textContent='Allow microphone access to say one move.'
   const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true}})
   if(s!==current){stream.getTracks().forEach(t=>t.stop());return}
   s.stream=stream
   const rec=s.rec=new engine.KaldiRecognizer(s.ctx.sampleRate,grammar)
   rec.setWords(true)
   rec.on('partialresult',({result})=>{
    if(current===s&&result.partial)note.textContent='Listening… '+result.partial
   })
   rec.on('result',({result})=>{
    if(current!==s||!result.text)return
    if(game!==getGame())return stop()
    const text=result.text
    if(text.includes('[unk]')||result.result?.some(w=>w.conf<(['to','two'].includes(w.word) ? .32 : .55)))return stop('Unclear move. Try “echo two to echo four” or “knight to F three”.')
    const {move,error}=parseMove(game,text)
    if(!move)return stop('Heard “'+text+'”. '+error)
    stop('Voice · '+move.from+' → '+move.to+' ('+move.san+')')
    submit(move)
   })
   s.node=s.ctx.createScriptProcessor(2048,1,1)
   s.node.onaudioprocess=e=>{if(current===s)rec.acceptWaveform(e.inputBuffer)}
   s.ctx.createMediaStreamSource(stream).connect(s.node)
   s.node.connect(s.ctx.destination)
   note.textContent='Listening… Say “E two to E four” or “knight to F three”.'
   s.timer=setTimeout(()=>stop('No clear move heard. Tap Voice to try again.'),12000)
  }catch(e){
   if(current===s)stop(e.name==='NotAllowedError'?'Microphone blocked. Allow it in your browser’s site settings.':e.name==='NotFoundError'?'No microphone found. Connect one and try again.':'Voice unavailable. Reload and try again.')
   console.warn(e)
  }
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&current)stop()})
 window.addEventListener('pagehide',()=>{if(current)stop()})
 return {sync,stop}
}

