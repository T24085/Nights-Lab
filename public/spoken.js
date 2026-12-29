const pieces = {pawn:'p', knight:'n', bishop:'b', rook:'r', queen:'q', king:'k'}
const words = new Map(Object.entries({
  alpha:'a', alfa:'a', ay:'a', bravo:'b', bee:'b', be:'b', charlie:'c', see:'c', sea:'c',
  delta:'d', dee:'d', echo:'e', ee:'e', foxtrot:'f', eff:'f', golf:'g', gee:'g', hotel:'h', aitch:'h',
  one:'1', won:'1', two:'2', too:'2', three:'3', four:'4', for:'4', fore:'4',
  five:'5', six:'6', seven:'7', eight:'8', ate:'8', night:'knight',
  take:'x', takes:'x', capture:'x', captures:'x', onto:'to', equals:'=', promotes:'promote', promotion:'promote'
}))
const invalid = 'Say one move, like “knight to F three” or “E two to E four”.'
const illegal = 'That move isn’t legal here. Try saying the starting and ending squares.'

function normalize(text) {
  return text.toLowerCase()
    .replace(/[’']s\b/g,'').replace(/[.,!?-]/g,' ')
    .replace(/([a-z])([0-9])/g,'$1 $2').replace(/([0-9])([a-z])/g,'$1 $2')
    .replace(/=/g,' = ').trim().split(/\s+/).map(t=>words.get(t) ?? t).join(' ')
    .replace(/^please /,'').replace(/ please$/,'').replace(/^move (?:the |my )?/,'')
    // Resolve ‘to’ after a file as rank 2, then leftover standalone ‘two’ as a connector.
    .replace(/\b([a-h]) (?:to|2)(?= (?:to|2|x|[a-h] )|$)/g,'$1 2')
    .replace(/\b([a-h]) ([1-8])\b/g,'$1$2')
    .replace(/\b2\b/g,'to')
}

function unique(matches) {
  if (!matches.length) return {error:illegal}
  if (matches.length===1) return {move:matches[0]}
  const origins=[...new Set(matches.map(m=>m.from))]
  if (origins.length>1) return {error:'Which piece? Say '+origins.join(' or ')+' followed by “to '+matches[0].to+'”.'}
  return {error:'Name the promotion piece, like “'+matches[0].to+' promote to queen”.'}
}

const commandPattern = new RegExp([
  '^',
  '(?:(pawn|knight|bishop|rook|queen|king) )?',
  '(?:(?:from )?([a-h][1-8]|[a-h](?= x )) )?', // Starting square or file in “e takes d5”.
  '(?:(to|x|on) )?',
  '(?:(pawn|knight|bishop|rook|queen) on )?',
  '([a-h][1-8])',
  '(?: (?:(?:promote|=) )?(?:(?:to|into) )?(?:a )?(queen|rook|bishop|knight))?',
  '(?: (check|checkmate))?',
  '$'
].join(''))

// Interpret the entire utterance. Never call game.move or accept a fragment of a command.
export function parseMove(game,transcript) {
  if (typeof transcript!=='string'||!transcript.trim()||transcript.length>160) return {error:invalid}
  if (game.isGameOver()) return {error:'Start a new game to use voice moves.'}
  const moves=game.moves({verbose:true})
  const phrase=normalize(transcript)
  const castle=phrase.match(/^(?:castle (king ?side|queen ?side|short|long)|(king ?side|queen ?side|short|long) castle)$/)
  if (castle) {
    const kingSide=/^(king|short)/.test(castle[1]||castle[2])
    return unique(moves.filter(m=>kingSide?m.isKingsideCastle():m.isQueensideCastle()))
  }
  if (phrase==='castle') return {error:'Say “castle king side” or “castle queen side”.'}
  if (/^[KQRBN][a-h1-8]?x?[a-h][1-8][+#]?$/.test(transcript.trim())) {
    return unique(moves.filter(m=>m.san===transcript.trim()||m.san.replace(/[+#]$/,'')===transcript.trim()))
  }
  const command=phrase.match(commandPattern)
  if (!command) return {error:invalid}
  const [,piece,origin,verb,victim,destination,promotion,check]=command
  if ((!piece&&!origin&&verb==='to')||(victim&&verb!=='x')) return {error:invalid}
  const type=piece?pieces[piece]:origin&&origin.length===2?null:'p'
  return unique(moves.filter(m=>
    (!type||m.piece===type)&&(!origin||m.from.startsWith(origin))&&m.to===destination&&
    (verb!=='x'||m.captured)&&(!victim||m.captured===pieces[victim])&&
    (!promotion||m.promotion===pieces[promotion])&&
    (!check||(check==='checkmate'?m.san.endsWith('#'):/[+#]$/.test(m.san)))
  ))
}
