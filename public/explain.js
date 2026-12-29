import { Chess } from './chess.js'

const piece = { p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king' }
const value = { p:1, n:3, b:3, r:5, q:9, k:0 }
const center = ['e4','d4','e5','d5']

// Evaluate only exchanges visible in the actual continuation. A capture alone
// does not imply a material win, particularly when a recapture is available.
function trace(fen, moves) {
  const board = new Chess(fen), us = board.turn()
  let net = 0, lastCapture = -1
  const path = []
  for (const uci of moves.slice(0,10)) {
    if (!uci) break
    let m
    try { m = board.move(uci) } catch { break }
    if (m.captured || m.promotion) {
      lastCapture = path.length
      net += (m.color === us ? 1 : -1) *
        ((value[m.captured] || 0) + (m.promotion ? value[m.promotion]-1 : 0))
    }
    path.push(m)
  }
  const mate = path.at(-1)?.san.endsWith('#') ? path.at(-1).color === us ? 1 : -1 : 0
  return { path, mate, net, settled: lastCapture >= 0 && lastCapture < path.length-1 }
}

function idea(fen, m) {
  const before = new Chess(fen), after = new Chess(m.after)
  const name = piece[m.piece], who = m.san + ' '
  if (m.san.endsWith('#')) return who+'ends the game. The king is in check and there’s no legal way out.'
  if (m.isKingsideCastle() || m.isQueensideCastle()) return who+'moves the king away from the center and brings the rook into play in one turn.'
  if (m.promotion) return who+'turns your pawn into a '+piece[m.promotion]+'.'
  if (m.captured) return who+'takes the '+piece[m.captured]+(m.isEnPassant()?' en passant':' on '+m.to)+(after.inCheck()?' and gives check':before.inCheck()?' and gets you out of check':'')+'.'
  if (before.inCheck()) return who+(m.piece==='k'?'moves the king out of check.':'blocks the check and lets your king stay put.')
  if (after.inCheck()) return who+'puts the king in check, so your opponent has to answer it immediately.'
  const targets = after.board().flat().filter(p=>p && p.color!==m.color &&
    after.attackers(p.square,m.color).includes(m.to)).sort((a,b)=>value[b.type]-value[a.type])
  const target = targets.find(p=>value[p.type]>value[m.piece] || !after.isAttacked(p.square,p.color))
  if (target) return who+'puts pressure on the '+piece[target.type]+' on '+target.square+' with your '+name+'.'
  if (before.isAttacked(m.from,after.turn()) && !after.isAttacked(m.to,after.turn()))
    return who+'gets your '+name+' out of attack on '+m.from+' and onto a safe square.'
  const squares = center.filter(s=>after.attackers(s,m.color).includes(m.to))
  if (center.includes(m.to) && m.piece==='p') return who+'claims space in the center'+(squares.length?' and covers '+squares.join(' and '):'')+'.'
  const develops = 'nb'.includes(m.piece) && m.from[1]===(m.color==='w'?'1':'8') && m.to[1]!==m.from[1]
  if (develops) return who+'brings a '+name+' off the back rank'+(squares.length?' to cover '+squares.join(' and '):' and into play')+'.'
  if (squares.length) return who+'uses your '+name+' to cover '+squares.join(' and ')+' in the center.'
  const defended = after.board().flat().find(p=>p && p.color===m.color && p.type!=='k' &&
    after.isAttacked(p.square,after.turn()) && after.attackers(p.square,m.color).includes(m.to) &&
    !before.attackers(p.square,m.color).includes(m.from))
  if (defended) return who+'adds protection to your attacked '+piece[defended.type]+' on '+defended.square+'.'
  if (targets.length) return who+'attacks the '+piece[targets[0].type]+' on '+targets[0].square+'.'
  if (m.piece==='p') {
    const advance = m.color==='w'?Number(m.to[1]):9-Number(m.to[1])
    if (advance>=6) return who+'brings the pawn closer to promotion on '+m.to[0]+(m.color==='w'?'8':'1')+'.'
    const covers = [-1,1].map(n=>'abcdefgh'['abcdefgh'.indexOf(m.to[0])+n]).filter(Boolean)
      .map(file=>file+(Number(m.to[1])+(m.color==='w'?1:-1)))
    return who+'uses the pawn to cover '+covers.join(' and ')+'.'
  }
  const reach = after.board().flat().filter(Boolean).filter(p=>p.color===m.color && p.type!=='k' && after.attackers(p.square,m.color).includes(m.to))
  return who+(reach.length?'helps guard the '+piece[reach[0].type]+' on '+reach[0].square+'.':'moves the '+name+' from '+m.from+' to '+m.to+'.')
}

export function explain(fen, best, played=null, reply=null, loss=0) {
  if (!best?.move) return 'There are no legal moves left.'
  const preferred = trace(fen,best.line?.[0]===best.move ? best.line : [best.move])
  const m = preferred.path[0]
  if (!m) return 'Try the highlighted move to explore this position.'
  let why = idea(fen,m)
  if (preferred.mate===1 && preferred.path.length>1) why+=' In this line you give checkmate with '+preferred.path.at(-1).san+'.'
  else if (!preferred.mate && preferred.settled && preferred.net>=2)
    why+=' In this line you gain about '+preferred.net+' pawns’ worth of material after exchanges.'
  if (!played || played===m.san) return why
  const actual = trace(fen,[played,...(reply?.line?.length ? reply.line : [reply?.move])])
  const [chosen,response] = actual.path
  if (!chosen) return why
  if (actual.mate===-1 && preferred.mate!==-1) return why+' After '+played+', '+(actual.path.length===2?response.san+' is immediate checkmate.':'the opponent can start with '+response.san+' and deliver mate with '+actual.path.at(-1).san+' in this line.')
  if (loss>=0 && loss<30) return why+' '+played+' also looks good. The engine sees little reason to change it.'
  if (loss<0) return why+' The engine’s follow-up also rates '+played+' highly.'
  if (!actual.mate && actual.settled && actual.net<=-1 && actual.net<preferred.net && response)
    return why+' After '+played+', the line starting with '+response.san+' costs you about '+(-actual.net===1?'one pawn.':-actual.net+' pawns’ worth of material.')
  if (response?.captured) return why+' After '+played+', '+response.san+' immediately takes your '+piece[response.captured]+'.'
  if (response?.san.endsWith('+')) return why+' After '+played+', '+response.san+' forces you to deal with check.'
  if (chosen.piece==='p' && chosen.from[0]==='f' && chosen.from[1]===(m.color==='w'?'2':'7') && new Chess(fen).get('e'+(m.color==='w'?'1':'8'))?.type==='k' && !new Chess(chosen.after).get(chosen.from))
    return why+' Moving the f-pawn opens a diagonal toward your king.'
  const after = new Chess(chosen.after)
  const missed = center.find(s=>new Chess(m.after).isAttacked(s,m.color) && !after.isAttacked(s,m.color))
  if (missed) return why+' After '+played+', none of your pieces cover '+missed+'.'
  if (response) return why+' After '+played+', '+idea(chosen.after,response).replaceAll('your opponent','you').replaceAll('your ','their ').replaceAll('gets you out','gets them out')
  return why
}


