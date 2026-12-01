#!/usr/bin/env node
// Porter Chess puzzle generator.
// Plays engine-vs-engine games, finds positions with a single correct shot,
// verifies uniqueness with full multi-move search, and appends them to puzzles.json.
// Usage: node tools/genpuzzles.js [--count N] [--minutes M] [--out puzzles.json] [--seed S]
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
vm.runInThisContext(
  fs.readFileSync(path.join(root, 'js/core.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'js/search.js'), 'utf8') +
  '\nglobalThis.E={init,legalMoves,apply,inCheck,san,key,search,evaluate,enc,dec,mkey,insufficient,MATE};'
);
const E = globalThis.E;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const COUNT = +arg('count', 10), MINUTES = +arg('minutes', 30);
const OUT = path.resolve(arg('out', path.join(root, 'puzzles.json')));
let seed = +arg('seed', Date.now() % 1e9);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const _r = Math.random; Math.random = rnd; // engine noise uses Math.random; make runs reproducible

const isPorterMove = (s, m) => m.k === 'e' || m.k === 's' || (m.k === 'm' && s.b[m.fr][m.ff].t === 'T');
const mates = (s, m) => { const n = E.apply(s, m); return E.inCheck(n, n.turn) && !E.legalMoves(n).length; };

// score every root move: + for side to move. depth = plies searched below the root move
function multi(s, depth) {
  return E.legalMoves(s).map(m => {
    const n = E.apply(s, m), L = E.legalMoves(n);
    let v;
    if (!L.length) v = E.inCheck(n, n.turn) ? E.MATE : 0;
    else { const r = E.search(n, { depth, ms: 1e9 }); v = -r.v; }
    return { m, v };
  }).sort((a, b) => b.v - a.v);
}
// does move m force mate in exactly 2 (my move, any reply, my mating move)?
function forcesMate2(s, m) {
  const n = E.apply(s, m), L = E.legalMoves(n);
  if (!L.length) return false; // that would be mate in 1 or stalemate
  for (const d of L) {
    const n2 = E.apply(n, d);
    if (!E.legalMoves(n2).some(x => mates(n2, x))) return false;
  }
  return true;
}
function bestDefense(s, m) {
  const n = E.apply(s, m);
  // prefer the defense that is not met by a porter-free mate, else any
  return E.search(n, { depth: 3, ms: 1e9 }).m;
}

function analyse(s) {
  const L = E.legalMoves(s);
  if (L.length < 2) return null;
  // mate in 1
  const m1 = L.filter(m => mates(s, m));
  if (m1.length === 1 && isPorterMove(s, m1[0])) {
    return { type: 'mate1', sol: [m1[0]], theme: m1[0].k === 's' ? 'swap mate' : 'porter mate' };
  }
  if (m1.length) return null;
  // quick probe
  const q = E.search(s, { depth: 3, ms: 600 });
  if (!q || !q.m) return null;
  if (q.v > E.MATE - 100) {
    const m2 = L.filter(m => forcesMate2(s, m));
    if (m2.length !== 1) return null;
    const m = m2[0], n = E.apply(s, m);
    const d = bestDefense(s, m), n2 = E.apply(n, d);
    const fin = E.legalMoves(n2).filter(x => mates(n2, x));
    const porterInLine = isPorterMove(s, m) || isPorterMove(n, d) || fin.some(x => isPorterMove(n2, x));
    if (!porterInLine) return null;
    const blockOnly = !isPorterMove(s, m) && d.k !== 's' && isPorterMove(n, d) && !fin.some(x => isPorterMove(n2, x));
    if (blockOnly && rnd() > 0.5) return null;
    return { type: 'mate2', sol: [m, d, fin[0]], theme: isPorterMove(s, m) ? (m.k === 's' ? 'swap' : 'porter') + ' into mate' : 'mate in 2' };
  }
  // winning porter shot
  if (!isPorterMove(s, q.m)) return null;
  const stat = E.evaluate(s);
  if (Math.abs(stat) > 250 || q.v - stat < 220) return null;
  const all = multi(s, 3);
  if (all.length < 2) return null;
  const [a, b] = all;
  if (!isPorterMove(s, a.m) || a.v < 200 || a.v - b.v < 220) return null;
  return { type: 'shot', sol: [a.m], theme: a.m.k === 's' ? 'winning swap' : a.m.k === 'e' ? 'porter entry' : 'porter move', gain: a.v };
}

function playGame(found, seen, deadline) {
  let s = E.init(); const hist = {};
  for (let ply = 0; ply < 140 && Date.now() < deadline; ply++) {
    const L = E.legalMoves(s);
    if (!L.length || s.hm >= 100 || E.insufficient(s)) return;
    const k = E.key(s); hist[k] = (hist[k] || 0) + 1; if (hist[k] >= 3) return;
    if (ply >= 12 && !seen.has(k)) {
      seen.add(k);
      const p = analyse(s);
      if (p) {
        const line = []; let t = s;
        for (const m of p.sol) { const n = E.apply(t, m); line.push(E.san(t, m, n)); t = n; }
        found.push({ fen: E.enc(s), type: p.type, theme: p.theme, sol: p.sol.map(E.mkey), line });
        console.error(`  found ${p.type} (${p.theme}) ${line.join(' ')}`);
        return; // one puzzle per game keeps them varied
      }
    }
    let m;
    if (ply < 6) m = L[Math.floor(rnd() * L.length)];
    else m = E.search(s, { ms: 60, depth: 3, noise: 140, hist: Object.keys(hist) }).m;
    s = E.apply(s, m);
  }
}

const deadline = Date.now() + MINUTES * 60e3;
const readDb = () => { try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { return []; } };
const todayUTC = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
// save each puzzle the moment it is found, so an interrupted run keeps its work
function save(p) {
  const db = readDb();
  if (db.some(x => x.fen === p.fen)) return false;
  const last = db.length ? new Date(db[db.length - 1].date + 'T00:00:00Z').getTime() + 864e5 : 0;
  const d = new Date(Math.max(last, todayUTC.getTime()));
  db.push({ id: db.length + 1, date: d.toISOString().slice(0, 10), ...p });
  const tmp = OUT + '.tmp';
  fs.writeFileSync(tmp, '[\n' + db.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
  fs.renameSync(tmp, OUT);
  return true;
}
const found = [], seen = new Set();
let games = 0, added = 0;
while (added < COUNT && Date.now() < deadline) {
  games++;
  const before = found.length;
  playGame(found, seen, deadline);
  for (let i = before; i < found.length; i++) if (save(found[i])) added++;
}
console.error(`games ${games}, new puzzles ${added}, total ${readDb().length}`);
Math.random = _r;
