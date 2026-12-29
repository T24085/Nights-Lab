const $=id=>document.getElementById(id)
const room=new URLSearchParams(location.search).get('room')
const rail=$('mediaRail')
function panel(name,init,id){
 import('./'+name+'.js').then(m=>m[init]($(id))).catch(e=>{console.error(e);$(id).textContent='Unable to load this panel. Refresh to retry.'})
}
if(room){
 document.body.classList.add('human')
 $('soloControls').hidden=true
 $('homeLink').hidden=false
 panel('room','initRoom','playArea')
}else{
 import('./app.js')
}
panel('watch','initWatch','watchBox')
panel('ranks','initRanks','rankBox')
function media(){
 const hidden=localStorage.hideMedia==='yes'
 rail.hidden=hidden
 if(hidden){$('watchShell').classList.remove('floatingVideo');$('pinVideo').textContent='Float video'}
 $('mediaButton').setAttribute('aria-pressed',String(!hidden))
 $('mediaButton').textContent=hidden?'Show TV':'Chess TV'
 $('desk').classList.toggle('expanded',hidden)
}
$('mediaButton').onclick=()=>{
 if(window.innerWidth<1000){
  localStorage.hideMedia='no';media()
  rail.scrollIntoView({behavior:'smooth'})
 }else{
  localStorage.hideMedia=rail.hidden?'no':'yes';media()
 }
}
$('pinVideo').onclick=()=>{
 const floating=$('watchShell').classList.toggle('floatingVideo')
 $('pinVideo').textContent=floating?'Dock video':'Float video'
 if(floating)$('playArea').scrollIntoView({block:'start'})
}
media()

