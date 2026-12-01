// Board drawing shared by the Play and Puzzle views. Needs core.js.
const GL = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const PNAME = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn', T: 'porter' };
function porterSVG(c) {
  const fill = c === 'w' ? '#fffaf0' : '#241c22', st = c === 'w' ? '#2a1d16' : '#8a7563';
  return `<svg class="pt" viewBox="0 0 100 100" aria-hidden="true"><g fill="${fill}" stroke="${st}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="M62 7L32 48H49L41 82L69 35H54Z"/><path d="M18 93H82Q84 93 83 90L79 85H21L17 90Q16 93 18 93Z"/><path d="M24 85H76Q76 80 70 79H30Q24 80 24 85Z"/></g></svg>`;
}
function pieceHTML(p) { return p.t === 'T' ? porterSVG(p.c) : `<span class="g ${p.c}">${GL[p.t]}︎</span>`; }
// o: {flip, sel:{r,f}|{res,r,f}, moves:[move], lastMv:[[r,f],[r,f]], check:[r,f], bad:[r,f], showStands:true}
function boardHTML(S, o) {
  const tg = {}; for (const m of o.moves || []) tg[m.tr + ',' + m.tf] = m;
  const lm = {}; if (o.lastMv) for (const [a, b] of o.lastMv) lm[a + ',' + b] = 1;
  const flip = !!o.flip, sel = o.sel; let h = '';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) {
    const r = flip ? i : 7 - i, f = flip ? 8 - j : j - 1;
    if (f < 0 || f > 7) {
      if (r !== 0 && r !== 7) { h += '<div class="c blank"></div>'; continue; }
      const c = r === 0 ? 'w' : 'b', side = f === -1 ? 'L' : 'R', has = S.res[c][side];
      const cls = ['c', 'dum'];
      if (sel && sel.res === side && sel.r === r) cls.push('sel');
      if (lm[r + ',' + f]) cls.push('last');
      h += `<button class="${cls.join(' ')}" data-r="${r}" data-f="${f}" aria-label="${c === 'w' ? 'White' : 'Black'} porter stand ${side === 'L' ? 'left' : 'right'}${has ? ', porter waiting' : ', empty'}">${has ? porterSVG(c) : ''}</button>`;
      continue;
    }
    const p = S.b[r][f], cls = ['c', 'sq', (r + f) % 2 ? 'l' : 'd'];
    if (lm[r + ',' + f]) cls.push('last');
    if (sel && !sel.res && sel.r === r && sel.f === f) cls.push('sel');
    if (o.check && o.check[0] === r && o.check[1] === f) cls.push('chk');
    if (o.bad && o.bad[0] === r && o.bad[1] === f) cls.push('bad');
    const m = tg[r + ',' + f]; if (m) cls.push(m.k === 's' ? 'sw' : (m.cap ? 'cap' : 'mv'));
    let inner = '';
    if (flip ? f === 7 : f === 0) inner += `<span class="co r">${r + 1}</span>`;
    if (flip ? r === 7 : r === 0) inner += `<span class="co f">${FILES[f]}</span>`;
    if (p) inner += pieceHTML(p);
    const nm = p ? (p.c === 'w' ? 'White ' : 'Black ') + PNAME[p.t] : 'empty';
    h += `<button class="${cls.join(' ')}" data-r="${r}" data-f="${f}" aria-label="${sq(r, f)} ${nm}">${inner}</button>`;
  }
  return h;
}
// Shared click-to-move controller. cb.onMove(move) is called with a complete legal move.
function makePicker(getState, getLegal, cb) {
  let sel = null, moves = [];
  return {
    get sel() { return sel; }, get moves() { return moves; },
    clear() { sel = null; moves = []; },
    click(r, f) {
      const S = getState(), all = getLegal();
      const tg = sel ? moves.filter(m => m.tr === r && m.tf === f) : [];
      if (tg.length) { const t = tg; sel = null; moves = []; if (t.length > 1) cb.onPromo(t); else cb.onMove(t[0]); return; }
      if (f === -1 || f === 8) {
        const c = r === 0 ? 'w' : 'b', side = f === -1 ? 'L' : 'R';
        if (c === S.turn && S.res[c][side] && !(sel && sel.res === side)) { sel = { res: side, r, f }; moves = all.filter(m => m.k === 'e' && m.side === side); }
        else { sel = null; moves = []; }
        return;
      }
      const p = S.b[r][f];
      if (p && p.c === S.turn && !(sel && !sel.res && sel.r === r && sel.f === f)) { sel = { r, f }; moves = all.filter(m => m.k !== 'e' && m.fr === r && m.ff === f); }
      else { sel = null; moves = []; }
    }
  };
}
