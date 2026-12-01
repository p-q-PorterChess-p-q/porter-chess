// Piece sounds, synthesized with Web Audio (no sound files).
const Sound = (() => {
  let ctx = null, muted = false;
  try { muted = localStorage.getItem('pc-muted') === '1'; } catch (e) {}
  function unlock() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  addEventListener('pointerdown', unlock, { passive: true });
  addEventListener('keydown', unlock);
  const now = () => ctx.currentTime;
  function noise(t, dur, freq, q, gain) {
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    src.connect(f).connect(g).connect(ctx.destination); src.start(t);
  }
  function tone(t, f0, f1, dur, gain, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const wood = (t, g = 1) => { noise(t, 0.06, 1800, 1.2, 0.9 * g); tone(t, 180, 90, 0.07, 0.35 * g); };
  const kinds = {
    move: t => wood(t),
    capture: t => { wood(t, 1.2); wood(t + 0.055, 0.8); },
    castle: t => { wood(t); wood(t + 0.09, 0.9); },
    enter: t => { tone(t, 420, 900, 0.14, 0.12, 'triangle'); wood(t + 0.1, 0.8); },
    swap: t => { tone(t, 300, 1400, 0.16, 0.13, 'sawtooth'); noise(t, 0.16, 3200, 0.8, 0.25); tone(t + 0.12, 1400, 500, 0.12, 0.08, 'triangle'); wood(t + 0.2, 0.7); },
    check: t => { tone(t, 880, 880, 0.12, 0.12); tone(t + 0.1, 1175, 1175, 0.16, 0.1); },
    end: t => { [523, 659, 784].forEach((f, i) => tone(t + i * 0.12, f, f, 0.35, 0.12)); },
    wrong: t => { tone(t, 220, 150, 0.22, 0.12, 'square'); },
    solved: t => { [659, 784, 988, 1319].forEach((f, i) => tone(t + i * 0.09, f, f, 0.3, 0.11)); }
  };
  function play(kind) {
    if (muted) return; unlock(); if (!ctx || !kinds[kind]) return;
    try { kinds[kind](now() + 0.01); } catch (e) {}
  }
  // sound for a move: m is the move, s the position before it, n the position after
  function forMove(m, s, n, ended) {
    play(m.k === 's' ? 'swap' : m.k === 'e' ? 'enter' : m.castle ? 'castle' : (s.b[m.tr][m.tf] || m.ep) ? 'capture' : 'move');
    if (ended) setTimeout(() => play('end'), 260);
    else if (inCheck(n, n.turn)) setTimeout(() => play('check'), m.k === 's' ? 300 : 120);
  }
  return {
    play, forMove,
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem('pc-muted', muted ? '1' : '0'); } catch (e) {} if (!muted) { unlock(); play('move'); } return muted; }
  };
})();
