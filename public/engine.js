import { Chess } from './chess.js';

let engine;
let queue = Promise.resolve();
const analyses = new Map();

// One active UCI request at a time. A failed worker is recreated on the next request.
export async function search(fen, elo = 0) {
  const game = new Chess(fen);
  const sign = game.turn() === 'w' ? 1 : -1;
  if (game.isGameOver()) {
    return { move: null, score: game.isCheckmate() ? -sign * 10000 : 0, line: [] };
  }
  const rating = Number(elo) || 0;
  if (!rating && analyses.has(fen)) return analyses.get(fen);
  const job = queue.then(() => run(game, sign, rating));
  queue = job.catch(() => {});
  if (!rating) {
    analyses.set(fen, job);
    job.catch(() => analyses.delete(fen));
    if (analyses.size > 500) analyses.delete(analyses.keys().next().value);
  }
  return job;
}

function run(game, sign, elo) {
  return new Promise((resolve, reject) => {
    const fresh = !engine;
    engine ??= new Worker(new URL('./stockfish-19-lite-single.js', import.meta.url));
    const send = message => engine.postMessage(message);
    const lines = new Map();
    const timer = setTimeout(() => fail('Stockfish timed out'), 25000);
    function fail(message) {
      clearTimeout(timer);
      engine.terminate();
      engine = null;
      reject(new Error(message));
    }
    engine.onerror = event => fail(event.message || 'Stockfish failed to start');
    engine.onmessage = ({data}) => {
      for (const message of data.split(/\r?\n/)) {
        if (message === 'uciok') send('isready');
        if (message === 'readyok') {
          send('setoption name UCI_LimitStrength value ' + Boolean(elo));
          if (elo) send('setoption name UCI_Elo value ' + Math.round(Math.min(3190, Math.max(1320, elo))));
          send('position fen ' + game.fen());
          send('go movetime ' + (elo ? Math.round(180 + elo * 0.11) : 365));
        }
        const info = message.match(/ score (cp|mate) (-?\d+) .* pv (.+)/);
        if (info && (!lines.size || !message.includes("bound "))) {
          const line = info[3].trim().split(/\s+/);
          const score = sign * (info[1] === 'mate' ? Math.sign(+info[2]) * 10000 : +info[2]);
          lines.set(line[0], {score, line});
          if (message.includes(' multipv 1 ')) lines.set('best', {score, line});
        }
        if (message.startsWith('bestmove ')) {
          let move = message.split(' ')[1];
          if (!lines.size) return fail('Stockfish returned no evaluation');
          // Below its native Elo floor, mix in occasional unfiltered legal moves.
          if (elo && elo < 1320 && Math.random() < (1320 - elo) / 1450) {
            const legal = game.moves({verbose:true});
            move = legal[Math.floor(Math.random() * legal.length)].lan;
          }
          const result = lines.get(move);
          const evaluated = lines.get('best') || result || lines.values().next().value;
          if (!evaluated || !move || move === '(none)') return fail('Stockfish returned no move');
          clearTimeout(timer);
          engine.onmessage = null;
          resolve({move, score: evaluated.score, line: result?.line || [move]});
          return;
        }
      }
    };
    send(fresh ? 'uci' : 'isready');
  });
}

