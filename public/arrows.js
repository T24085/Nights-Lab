function center(square,side){
 const x=square.charCodeAt(0)-96.5,y=8.5-Number(square[1])
 return side==='w'?[x,y]:[8-x,8-y]
}
function arrow(move,side,played=false,bend=false){
 const [x,y]=center(move.slice(0,2),side)
 const [u,v]=center(move.slice(2,4),side)
 const length=Math.hypot(u-x,v-y)
 const angle=Math.atan2(v-y,u-x)*180/Math.PI
 const color=played?'#ff7b8c':'#65e1ff'
 const dy=bend ? Math.min(.64,length*.43) : 0
 const end=length-.37
 return '<g data-move="'+move+'" transform="translate('+x+' '+y+') rotate('+angle+')" fill="'+color+'">'+
 '<path d="M .17 0 Q '+length/2+' '+dy+' '+end+' 0" fill="none" stroke="'+color+'" stroke-width=".14" stroke-linecap="round" '+(played?'stroke-dasharray=".15 .19"':'')+'/>'+
 '<path d="M '+(length-.05)+' 0 l -.37 -.23 v .46 Z" transform="rotate('+(-Math.atan2(dy,length/2)*180/Math.PI)+' '+end+' 0)"/></g>'
}
export function arrows(side,best,played){
 if(!best)return ''
 const different=played&&best!==played
 const overlap=different&&(played.slice(0,2)===best.slice(0,2)||played.slice(2,4)===best.slice(2,4))
 return '<svg class="arrows" viewBox="0 0 8 8" aria-hidden="true">'+arrow(best,side)+(different?arrow(played,side,true,overlap):'')+'</svg>'
}
