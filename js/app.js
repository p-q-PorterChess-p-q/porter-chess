// Porter Chess site: Play view, Daily puzzle view, router. Needs core.js, search.js, board.js.
{
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem('pc-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
                set(k, v) { try { localStorage.setItem('pc-' + k, JSON.stringify(v)); } catch (e) {} } };

// ---------------- router ----------------
const VIEWS = ['play', 'puzzle', 'analysis', 'rules'];
function route() {
  let v = location.hash.replace('#', ''); if (!VIEWS.includes(v)) v = 'play';
  for (const n of VIEWS) { $('view-' + n).hidden = n !== v; $('nav-' + n).setAttribute('aria-current', n === v ? 'page' : 'false'); }
  if (v === 'puzzle') Puz.show();
  if (v === 'analysis') Ana.show();
}
addEventListener('hashchange', route);

// ---------------- promotion dialog (shared) ----------------
let promoCb = null;
function askPromo(moves, color, cb) {
  promoCb = m => { promoCb = null; $('promo').classList.remove('on'); cb(m); };
  $('pick').innerHTML = 'QRBN'.split('').map(q => `<button data-q="${q}" aria-label="${PNAME[q]}"><span class="g ${color}" style="font-size:44px">${GL[q]}︎</span></button>`).join('');
  $('pick')._moves = moves; $('promo').classList.add('on'); $('pick').querySelector('button').focus();
}
$('pick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !promoCb) return; promoCb($('pick')._moves.find(x => x.promo === b.dataset.q)); });
$('promo').addEventListener('click', e => { if (e.target.id === 'promo') { promoCb = null; $('promo').classList.remove('on'); } });

// ---------------- engine (worker with main-thread fallback) ----------------
const Eng = (() => {
  let worker = null, pend = {}, id = 0;
  try { worker = new Worker('js/worker.js?v=202612031433'); worker.onmessage = e => { const f = pend[e.data.id]; delete pend[e.data.id]; f && f(e.data.r); };
        worker.onerror = ev => { ev.preventDefault && ev.preventDefault(); kill(); }; } catch (e) { worker = null; }
  function kill() { try { worker && worker.terminate(); } catch (e) {} worker = null; const ps = pend; pend = {}; for (const k in ps) ps[k](null, true); }
  function think(s, o) {
    return new Promise(res => {
      const run = () => setTimeout(() => res(search(s, o)), 30);
      if (!worker) return run();
      const my = ++id; let done = false;
      pend[my] = (r, failed) => { done = true; failed ? run() : res(r); };
      worker.postMessage({ id: my, s, o });
      setTimeout(() => { if (!done) { kill(); } }, (o.ms || 1000) + 6000);
    });
  }
  return { think };
})();

// ---------------- game controller (used by Play and Analysis) ----------------
function createGame(px, opts = {}) {
  let startPos = opts.start || init; const isActive = opts.isActive || (() => true);
  const newLabel = $(px + 'new').textContent;
  const count = st => { const c = { w: {}, b: {} }; for (const row of st.b) for (const p of row) if (p) c[p.c][p.t] = (c[p.c][p.t] || 0) + 1;
    for (const k of 'wb') c[k].T = (c[k].T || 0) + st.res[k].L + st.res[k].R; return c; };
  let base = count(init());
  const LV = [{ ms: 250, depth: 2, noise: 150 }, { ms: 900 }, { ms: 3000 }];
  let S, hist, log, reps, all, flip = false, over = null, lastMv = null, mode = 'hh', thinking = false, req = 0, paused = false;
  const pick = makePicker(() => S, () => all, { onMove: m => play(m), onPromo: ms => askPromo(ms, S.turn, play) });
  const engSide = () => mode === 'w' ? 'b' : mode === 'b' ? 'w' : mode === 'ee' ? S.turn : null;
  function reset() { req++; thinking = false; S = startPos(); base = count(S); hist = []; log = []; reps = {}; reps[key(S)] = 1; lastMv = null; over = null; pick.clear(); refresh(); }
  function refresh() {
    all = over ? [] : legalMoves(S);
    if (!over) {
      const chk = inCheck(S, S.turn), o = S.turn === 'w' ? 'Black' : 'White';
      if (!all.length) over = chk ? o + ' wins by checkmate' : 'Draw by stalemate';
      else if (S.hm >= 100) over = 'Draw by the 50-move rule';
      else if (reps[key(S)] >= 3) over = 'Draw by threefold repetition';
      else if (insufficient(S)) over = 'Draw, insufficient material';
      if (over) all = [];
    }
    render(); setTimeout(engine, mode === 'ee' ? 700 : 0);
  }
  function play(m) {
    hist.push({ S, log: log.slice(), reps: { ...reps }, lastMv });
    const n = apply(S, m); log.push(san(S, m, n)); Sound.forMove(m, S, n, !legalMoves(n).length); S = n; const k = key(S); reps[k] = (reps[k] || 0) + 1;
    lastMv = m.k === 'e' ? [[m.tr, m.tf], [S.turn === 'w' ? 7 : 0, m.side === 'L' ? -1 : 8]] : [[m.fr, m.ff], [m.tr, m.tf]];
    pick.clear(); refresh();
  }
  async function engine() {
    if (!isActive() || over || thinking || S.turn !== engSide() || (mode === 'ee' && paused)) return;
    thinking = true; render(); const my = ++req;
    const r = await Eng.think(S, { ...LV[+$(px + 'lvl').value], hist: Object.keys(reps) });
    if (my !== req) return; thinking = false;
    const m = r && all.find(x => mkey(x) === mkey(r.m)); if (m) play(m); else render();
  }
  function render() {
    $(px + 'board').innerHTML = boardHTML(S, { flip, sel: pick.sel, moves: pick.moves, lastMv, check: !over && inCheck(S, S.turn) ? kpos(S, S.turn) : null });
    const side = S.turn === 'w' ? 'White' : 'Black';
    $(px + 'tdot').style.background = S.turn === 'w' ? '#fffaf0' : '#211a1f';
    $(px + 'status').textContent = over || (thinking ? (mode === 'ee' ? side + ' engine thinking…' : 'Engine thinking…') : (mode === 'ee' && paused ? 'Paused, ' + side.toLowerCase() + ' to move' : side + ' to move' + (inCheck(S, S.turn) ? ', in check' : '')));
    $(px + 'pause').hidden = mode !== 'ee' || !!over; $(px + 'pause').textContent = paused ? 'Resume' : 'Pause';
    let hint = 'Tap a piece or a porter on its stand.';
    if (over) hint = 'Game over. Undo to go back or start a new game.';
    else if (mode === 'ee') hint = paused ? 'Paused. Undo steps back one move, Resume carries on.' : 'The engine is playing both sides. Pause any time.';
    else if (pick.sel) {
      const p = pick.sel.res ? null : S.b[pick.sel.r][pick.sel.f];
      if (pick.sel.res) hint = pick.moves.length ? 'Pick an entry square. Queen line or knight jump, empty squares only.' : 'This porter has no entry square yet.';
      else if (p.t === 'T') hint = 'Teal dots move the porter. Coral rings swap it with that piece.';
      else hint = pick.moves.length ? 'Pick a square.' : 'That piece has no legal move.';
    }
    $(px + 'hint').textContent = hint;
    $(px + 'undo').disabled = !hist.length; $(px + 'lvl').disabled = mode === 'hh';
    const cnt = count(S), ORDER = ['Q', 'R', 'B', 'N', 'T', 'P'];
    const lost = c => ORDER.map(t => { const n = Math.max(0, (base[c][t] || 0) - (cnt[c][t] || 0)); return (t === 'T' ? porterSVG(c).replace('class="pt"', 'class="ptc"') : `<span class="g ${c}">${GL[t]}\uFE0E</span>`).repeat(n); }).join('');
    const lw = lost('b'), lb = lost('w');
    $(px + 'capW').innerHTML = lw ? '<span class="lbl">White took</span>' + lw : '';
    $(px + 'capB').innerHTML = lb ? '<span class="lbl">Black took</span>' + lb : '';
    const ml = $(px + 'moves');
    if (!log.length) ml.innerHTML = '<li class="empty">No moves yet.</li>';
    else { let s = ''; for (let i = 0; i < log.length; i += 2) s += `<li><span>${i / 2 + 1}.</span><span>${log[i]}</span><span>${log[i + 1] || ''}</span></li>`; ml.innerHTML = s; ml.scrollTop = ml.scrollHeight; }
  }
  $(px + 'board').addEventListener('click', e => { const c = e.target.closest('button.c'); if (!c || !isActive() || over || thinking || S.turn === engSide()) return; pick.click(+c.dataset.r, +c.dataset.f); render(); });
  $(px + 'undo').addEventListener('click', () => { if (!hist.length) return; req++; thinking = false;
    if (mode === 'ee') paused = true;
    let h = hist.pop(); while (mode !== 'ee' && engSide() && h.S.turn === engSide() && hist.length) h = hist.pop();
    S = h.S; log = h.log; reps = h.reps; lastMv = h.lastMv; over = null; pick.clear(); refresh(); });
  $(px + 'flip').addEventListener('click', () => { flip = !flip; render(); });
  $(px + 'pause').addEventListener('click', () => { paused = !paused; if (paused) { req++; thinking = false; } render(); if (!paused) setTimeout(engine, 0); });
  $(px + 'mode').addEventListener('change', () => { mode = $(px + 'mode').value; flip = mode === 'b'; paused = false; req++; thinking = false; pick.clear(); refresh(); });
  $(px + 'new').addEventListener('click', () => { const b = $(px + 'new');
    if (log.length && !over && b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Tap again to reset'; setTimeout(() => { b.dataset.arm = ''; b.textContent = newLabel; }, 2500); return; }
    b.dataset.arm = ''; b.textContent = newLabel; reset(); });
  $(px + 'copy').addEventListener('click', () => { let s = ''; for (let i = 0; i < log.length; i += 2) s += (i / 2 + 1) + '. ' + log[i] + (log[i + 1] ? ' ' + log[i + 1] : '') + ' ';
    copyText(s.trim() || '(no moves)', $(px + 'copy'), 'Copy moves'); });
  return {
    reset,
    start(S0) { const snap = JSON.parse(JSON.stringify(S0)); startPos = () => JSON.parse(JSON.stringify(snap)); reset(); },
    stop() { req++; thinking = false; },
    get state() { return S; }, get over() { return over; }, get thinking() { return thinking; }, get reps() { return reps; },
    render
  };
}
const Play = createGame('');

function copyText(t, btn, label) {
  const done = x => { btn.textContent = x; setTimeout(() => btn.textContent = label, 1800); };
  try { navigator.clipboard.writeText(t).then(() => done('Copied'), () => done('Copy blocked')); } catch (e) { done('Copy blocked'); }
}

// ---------------- Daily puzzle view ----------------
const Puz = (() => {
  const TYPE = { mate1: 'Mate in 1', mate2: 'Mate in 2', shot: 'Win material' };
  let list = null, idx = 0, P, S, start, step, tries, state, lastMv, pick, all, msg = '', bad = null, loading = false;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const mates = (s, m) => { const n = apply(s, m); return inCheck(n, n.turn) && !legalMoves(n).length; };
  async function show() {
    if (list || loading) { if (list) render(); return; }
    loading = true; $('pstatus').textContent = 'Loading puzzles…';
    try {
      const r = await fetch('puzzles.json', { cache: 'no-cache' }); const data = await r.json();
      const t = today(); list = data.filter(p => p.date <= t);
      if (!list.length) list = data.slice(0, 1);
    } catch (e) { list = []; }
    loading = false;
    if (!list.length) { $('pstatus').textContent = 'Puzzles could not load. Try again later.'; return; }
    idx = list.length - 1; load();
  }
  function load() {
    P = list[idx]; start = dec(P.fen); S = start; step = 0; lastMv = null; bad = null;
    const rec = store.get('p' + P.id, null);
    tries = 0; state = rec && rec.solved ? 'review' : 'play';
    msg = state === 'review' ? `You solved this one in ${rec.tries} ${rec.tries === 1 ? 'try' : 'tries'}. Replay it or open another.` : '';
    if (state === 'review') state = 'play';
    pick = makePicker(() => S, () => all, { onMove: onMove, onPromo: ms => askPromo(ms, S.turn, onMove) });
    all = legalMoves(S); render();
  }
  function onMove(m) {
    if (state !== 'play') return;
    const ok = P.type === 'shot' ? mkey(m) === P.sol[0]
             : P.type === 'mate1' ? mates(S, m)
             : step === 0 ? mkey(m) === P.sol[0] : mates(S, m);
    if (!ok) {
      Sound.play('wrong'); tries++; bad = [m.tr, m.tf]; msg = step === 0 ? 'Not that one. Look again.' : 'That doesn’t mate. Back to the start.';
      S = start; step = 0; lastMv = null; all = legalMoves(S); render();
      setTimeout(() => { bad = null; render(); }, 700); return;
    }
    const n = apply(S, m); lastMv = [[m.fr, m.ff], [m.tr, m.tf]]; if (m.k === 'e') lastMv = [[m.tr, m.tf]];
    Sound.forMove(m, S, n, false); S = n;
    if (P.type === 'mate2' && step === 0) {
      step = 2; state = 'wait'; msg = 'Good. Now the reply…'; all = []; render();
      setTimeout(() => {
        const d = legalMoves(S).find(x => mkey(x) === P.sol[1]);
        if (d) { const nd = apply(S, d); Sound.forMove(d, S, nd, false); S = nd; lastMv = d.k === 'e' ? [[d.tr, d.tf]] : [[d.fr, d.ff], [d.tr, d.tf]]; }
        state = 'play'; msg = 'Now finish it.'; all = legalMoves(S); render();
      }, 650);
      return;
    }
    tries++; state = 'solved'; all = []; setTimeout(() => Sound.play('solved'), 350);
    const prev = store.get('p' + P.id, null);
    if (!prev || !prev.solved) {
      store.set('p' + P.id, { solved: 1, tries });
      const st = store.get('streak', { last: null, n: 0 });
      if (P.date === today()) { const y = new Date(Date.now() - 864e5); const ys = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
        st.n = st.last === ys ? st.n + 1 : st.last === P.date ? st.n : 1; st.last = P.date; store.set('streak', st); }
    }
    msg = `Solved${tries === 1 ? ' on the first try' : ' in ' + tries + ' tries'}. Solution ${P.line.join(' ')}`;
    render();
  }
  function reveal() { state = 'shown'; S = start; lastMv = null; all = []; msg = 'Solution ' + P.line.join(' ');
    let s = start; const steps = [];
    for (const k of P.sol) { const m = legalMoves(s).find(x => mkey(x) === k); if (!m) break; s = apply(s, m); steps.push({ s, m }); }
    let i = 0; const tick = () => { if (state !== 'shown' || i >= steps.length) return; S = steps[i].s; const m = steps[i].m; lastMv = m.k === 'e' ? [[m.tr, m.tf]] : [[m.fr, m.ff], [m.tr, m.tf]]; i++; render(); setTimeout(tick, 900); };
    render(); setTimeout(tick, 500); }
  function render() {
    if (!P) return;
    const side = start.turn === 'w' ? 'White' : 'Black';
    $('ptitle').textContent = `Puzzle #${P.id}`;
    $('pdate').textContent = new Date(P.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (P.date === today() ? ' · today' : '');
    $('ptype').textContent = TYPE[P.type]; $('ptheme').textContent = P.theme;
    $('pboard').innerHTML = boardHTML(S, { flip: start.turn === 'b', sel: pick.sel, moves: pick.moves, lastMv, bad, check: inCheck(S, S.turn) ? kpos(S, S.turn) : null });
    $('pstatus').textContent = state === 'solved' ? 'Solved' : state === 'shown' ? 'Solution' : `${side} to move. ${TYPE[P.type]}.`;
    $('pmsg').textContent = msg;
    $('pmsg').className = 'pmsg ' + (state === 'solved' ? 'ok' : bad ? 'no' : '');
    $('pprev').disabled = idx <= 0; $('pnext').disabled = idx >= list.length - 1;
    $('pshare').hidden = state !== 'solved'; $('pshow').hidden = state === 'solved' || state === 'shown';
    const st = store.get('streak', { n: 0 }); const solvedCount = list.filter(p => (store.get('p' + p.id, {}) || {}).solved).length;
    $('pstats').textContent = `Solved ${solvedCount} of ${list.length}` + (st.n ? ` · streak ${st.n} day${st.n > 1 ? 's' : ''}` : '');
    const SHORT = { mate1: 'Mate 1', mate2: 'Mate 2', shot: 'Win' }, t = today();
    $('pgrid').innerHTML = list.map((p, i) => {
      const done = (store.get('p' + p.id, {}) || {}).solved, cls = ['pz'];
      if (i === idx) cls.push('on'); if (done) cls.push('done'); if (p.date === t) cls.push('today');
      return `<button class="${cls.join(' ')}" data-i="${i}" aria-label="Puzzle ${p.id}, ${TYPE[p.type]}${p.date === t ? ', today' : ''}${done ? ', solved' : ''}"${i === idx ? ' aria-current="true"' : ''}><b>#${p.id}</b><span>${p.date === t ? 'Today' : SHORT[p.type]}</span></button>`;
    }).join('');
  }
  $('pboard').addEventListener('click', e => { const c = e.target.closest('button.c'); if (!c || state !== 'play') return; pick.click(+c.dataset.r, +c.dataset.f); render(); });
  $('pgrid').addEventListener('click', e => { const b = e.target.closest('button.pz'); if (!b) return; idx = +b.dataset.i; load();
    const top = $('pboard').getBoundingClientRect().top; if (top < 0) $('pboard').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('pprev').addEventListener('click', () => { if (idx > 0) { idx--; load(); } });
  $('pnext').addEventListener('click', () => { if (idx < list.length - 1) { idx++; load(); } });
  $('preset').addEventListener('click', () => load());
  $('pshow').addEventListener('click', reveal);
  $('pshare').addEventListener('click', () => {
    const url = location.href.split('#')[0] + '#puzzle';
    copyText(`Porter Chess puzzle #${P.id} ⚡ ${TYPE[P.type]}, solved ${tries === 1 ? 'first try' : 'in ' + tries + ' tries'}\n${url}`, $('pshare'), 'Share result');
  });
  return { show };
})();


// ---------------- Analysis view ----------------
const Ana = (() => {
  let phase = 'setup', tool = 'wK', E, flip = false, shown = false;
  const blank = () => ({ b: Array.from({ length: 8 }, () => Array(8).fill(null)), res: { w: { L: 0, R: 0 }, b: { L: 0, R: 0 } }, turn: 'w' });
  const fromState = s => ({ b: s.b.map(r => r.map(p => p ? { ...p } : null)), res: { w: { ...s.res.w }, b: { ...s.res.b } }, turn: s.turn });
  E = fromState(init());
  const game = createGame('a-', { start: init, isActive: () => phase === 'play' });
  const castling = b => {
    const at = (r, f, c, t) => { const p = b[r][f]; return !!p && p.c === c && p.t === t; };
    return { wK: +(at(0, 4, 'w', 'K') && at(0, 7, 'w', 'R')), wQ: +(at(0, 4, 'w', 'K') && at(0, 0, 'w', 'R')),
             bK: +(at(7, 4, 'b', 'K') && at(7, 7, 'b', 'R')), bQ: +(at(7, 4, 'b', 'K') && at(7, 0, 'b', 'R')) };
  };
  const toState = () => ({ b: E.b.map(r => r.map(p => p ? { ...p } : null)), turn: E.turn, cr: castling(E.b), ep: null, hm: 0, res: { w: { ...E.res.w }, b: { ...E.res.b } } });
  const porters = c => E.b.flat().filter(p => p && p.c === c && p.t === 'T').length + E.res[c].L + E.res[c].R;
  const err = t => { $('a-err').textContent = t || ''; };
  function validate() {
    const S = toState(), kings = c => S.b.flat().filter(p => p && p.c === c && p.t === 'K').length;
    if (kings('w') !== 1 || kings('b') !== 1) return 'Each side needs exactly one king.';
    if (inCheck(S, S.turn === 'w' ? 'b' : 'w')) return (S.turn === 'w' ? 'Black' : 'White') + ' is in check but it is ' + (S.turn === 'w' ? 'White' : 'Black') + "'s move. Switch the side to move.";
    return null;
  }
  function renderSetup() {
    $('a-board').innerHTML = boardHTML(toState(), { flip });
    $('a-turn').value = E.turn;
    for (const b of document.querySelectorAll('#a-pal button')) b.setAttribute('aria-pressed', String(b.dataset.p === tool));
  }
  function setPhase(ph) {
    phase = ph; $('a-setup').hidden = ph !== 'setup'; $('a-play').hidden = ph !== 'play'; $('a-pal').hidden = ph !== 'setup';
    $('a-bestout').textContent = '';
    if (ph === 'setup') { game.stop(); renderSetup(); }
  }
  function editClick(r, f) {
    err('');
    if (f === -1 || f === 8) {
      if (r !== 0 && r !== 7) return;
      const c = r === 0 ? 'w' : 'b', side = f === -1 ? 'L' : 'R';
      if (!E.res[c][side] && porters(c) >= 2) return err('Each side can have at most two porters.');
      E.res[c][side] = E.res[c][side] ? 0 : 1; return renderSetup();
    }
    const cur = E.b[r][f];
    if (tool === 'x') { E.b[r][f] = null; return renderSetup(); }
    const c = tool[0], t = tool[1];
    if (cur && cur.c === c && cur.t === t) { E.b[r][f] = null; return renderSetup(); }
    if (t === 'P' && (r === 0 || r === 7)) return err('Pawns cannot stand on the first or last rank.');
    if (t === 'T' && porters(c) >= 2 && !(cur && cur.t === 'T' && cur.c === c)) return err('Each side can have at most two porters. Remove one from a stand first.');
    if (t === 'K') for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const p = E.b[i][j]; if (p && p.c === c && p.t === 'K') E.b[i][j] = null; }
    E.b[r][f] = { c, t }; renderSetup();
  }
  function startPlay() {
    const e = validate(); if (e) return err(e);
    err(''); setPhase('play'); game.start(toState());
  }
  async function best() {
    const S = game.state; if (game.over || game.thinking) return;
    const out = $('a-bestout'), btn = $('a-best'); btn.disabled = true; out.textContent = 'Thinking…';
    const r = await Eng.think(S, { ms: 2000, hist: Object.keys(game.reps) });
    btn.disabled = false;
    if (phase !== 'play' || game.state !== S) { out.textContent = ''; return; }
    if (!r || !r.m) { out.textContent = 'No legal moves.'; return; }
    const m = legalMoves(S).find(x => mkey(x) === mkey(r.m)), n = apply(S, m);
    let ev; const v = r.v, MATEV = 100000;
    if (Math.abs(v) > MATEV - 200) { const plies = MATEV - Math.abs(v), mv = Math.ceil(plies / 2); ev = (v > 0 ? (S.turn === 'w' ? 'White' : 'Black') : (S.turn === 'w' ? 'Black' : 'White')) + ' mates in ' + mv; }
    else { const w = (S.turn === 'w' ? v : -v) / 100; ev = (w > 0 ? '+' : '') + w.toFixed(1) + ' (plus is good for White)'; }
    out.textContent = `Best for ${S.turn === 'w' ? 'White' : 'Black'}: ${san(S, m, n)}. Evaluation ${ev}. Depth ${r.depth}.`;
  }
  $('a-board').addEventListener('click', e => { if (phase !== 'setup') return; const c = e.target.closest('button.c'); if (!c) return; editClick(+c.dataset.r, +c.dataset.f); });
  $('a-pal').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tool = b.dataset.p; renderSetup(); });
  $('a-turn').addEventListener('change', () => { E.turn = $('a-turn').value; err(''); renderSetup(); });
  $('a-startpos').addEventListener('click', () => { E = fromState(init()); err(''); renderSetup(); });
  $('a-clear').addEventListener('click', () => { E = blank(); err(''); renderSetup(); });
  $('a-sflip').addEventListener('click', () => { flip = !flip; renderSetup(); });
  $('a-go').addEventListener('click', startPlay);
  $('a-edit').addEventListener('click', () => { E = fromState(game.state); setPhase('setup'); });
  $('a-best').addEventListener('click', best);
  $('a-copycode').addEventListener('click', () => copyText(enc(toState()), $('a-copycode'), 'Copy position code'));
  $('a-load').addEventListener('click', () => {
    const code = $('a-code').value.trim();
    try { const s = dec(code); if (s.b.length !== 8 || s.b.some(r => r.length !== 8 || r.some(p => p && !'KQRBNPT'.includes(p.t))) || !'wb'.includes(s.turn)) throw 0;
      E = fromState(s); err(''); renderSetup(); $('a-code').value = ''; }
    catch (x) { err('That code is not a valid position.'); }
  });
  return { show() { if (!shown) { shown = true; setPhase('setup'); } else if (phase === 'setup') renderSetup(); else game.render(); } };
})();

const sb = $('snd'); const sl = () => { sb.textContent = Sound.muted ? 'Sound off' : 'Sound on'; sb.setAttribute('aria-pressed', String(!Sound.muted)); };
sl(); sb.addEventListener('click', () => { Sound.toggle(); sl(); });
Play.reset();
route();
}
