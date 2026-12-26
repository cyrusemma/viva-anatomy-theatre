// Every sound is made in the browser: no recordings. Starts after the first tap or key, as browsers require.
let on = true; try { on = localStorage.vivaSound !== 'off'; } catch { }
const subs = new Set(), T = {}; let ac = null, out, wet, dry, noise, pink, amb = null, ambName = null, want = null;
function boot() {
  if (ac) { ac.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; dry = ac.createGain(); dry.gain.value = on ? .8 : 0; dry.connect(out); out.connect(ac.destination);
  const sr = ac.sampleRate, buf = (s, f) => { const b = ac.createBuffer(1, sr * s, sr), d = b.getChannelData(0); f(d); return b; }; noise = buf(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }); pink = buf(4, d => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = .997 * a + .029 * w; b = .985 * b + .032 * w; c = .95 * c + .048 * w; d[i] = (a + b + c + w * .02) * 2.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k); } });
  const ir = ac.createBuffer(2, sr * 2.4, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .5; wet.connect(cv); cv.connect(dry); if (want) snd.ambience(want);
}
const G = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (t, f, q = 1) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };
const src = (b, loop = false) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = loop; return s; };
const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
const tone = (f, v, a, d, o = {}) => { const t = ac.currentTime + (o.at || 0), s = ac.createOscillator(), g = G(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + a + d * (o.k || .5)); env(g, t, a, v, d); s.connect(g); g.connect(dry); if (o.wet) { const w = G(o.wet); g.connect(w); w.connect(wet); } s.start(t); s.stop(t + a + d + .05); };
const hiss = (f, q, v, a, d, o = {}) => { const t = ac.currentTime + (o.at || 0), s = src(o.pink ? pink : noise), b = F(o.type || 'bandpass', f, q), g = G(); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + a + d); env(g, t, a, v, d); s.connect(b); b.connect(g); g.connect(dry); if (o.wet) { const w = G(o.wet); g.connect(w); w.connect(wet); } s.start(t, Math.random()); s.stop(t + a + d + .05); };
const ONE = {
  tick() { tone(1150, .07, .002, .05, { to: 900 }); hiss(3800, 1.5, .03, .001, .02); }, open() { tone(420, .07, .01, .22, { to: 640, wet: .4 }); hiss(900, .8, .05, .06, .3, { to: 2600 }); }, whoosh() { hiss(260, .7, .22, .18, .55, { to: 1500, pink: true, wet: .3 }); },
  lub() { tone(62, .55, .008, .14, { to: 40 }); hiss(140, 1, .16, .006, .09); }, dub() { tone(88, .36, .006, .10, { to: 58 }); hiss(210, 1, .10, .004, .06); }, beep() { tone(860, .045, .004, .10); },
  slice() { hiss(4200, 1.2, .10, .05, .42, { to: 7600 }); hiss(1300, .9, .05, .05, .38); }, snip() { hiss(5200, 2.5, .16, .002, .05); hiss(3600, 3, .13, .002, .05, { at: .085 }); }, clink() { [2310, 3570, 5290].forEach((f, i) => tone(f, .035 / (i + 1), .001, .35, { wet: .5 })); }, clunk() { tone(150, .3, .004, .12, { to: 80 }); hiss(1700, 2, .10, .002, .05); }, pull() { hiss(1900, 3, .05, .10, .25, { to: 3000 }); },
  pop() { tone(190, .34, .006, .13, { to: 720, k: .9, wet: .5 }); hiss(1100, 1.2, .07, .004, .10); }, plop() { tone(520, .2, .004, .16, { to: 170, k: .8, wet: .5 }); }, split() { tone(300, .13, .02, .22, { to: 450, wet: .5 }); tone(304, .10, .05, .24, { to: 340, at: .05, wet: .5 }); },
  shimmer() { [523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone(f, .075, .03, 1.5, { at: i * .085, wet: .9 })); hiss(5200, .7, .03, .4, 1.2, { to: 9000, wet: .6 }); }, good() { tone(587, .12, .008, .2, { wet: .3 }); tone(880, .12, .008, .4, { at: .11, wet: .4 }); }, bad() { tone(247, .12, .01, .22, { to: 208 }); }, thump() { tone(70, .4, .01, .3, { to: 38, wet: .4 }); },
  doppler() { for (const [a, v, f] of [[0, .15, 520], [.14, .09, 380]]) hiss(f, 1.1, v, .035, .13, { at: a, to: f * 1.9, pink: true }); },
};
// steady sounds with a level that can be moved every frame
const LOOP = {
  saw(g) { const o = ac.createOscillator(), a = G(.35), n = src(noise, true), b = F('bandpass', 2900, 1.4), v = G(.5), m = ac.createOscillator(), mg = G(.4); o.type = 'sawtooth'; o.frequency.value = 118; const lp = F('lowpass', 900); o.connect(lp); lp.connect(a); a.connect(g); n.connect(b); b.connect(v); m.frequency.value = 59; m.connect(mg); mg.connect(v.gain); v.connect(g); return [o, n, m]; },
  drill(g) { const o = ac.createOscillator(), a = G(.22), n = src(noise, true), b = F('bandpass', 1900, 2.2), v = G(.45); o.type = 'sawtooth'; o.frequency.value = 233; const lp = F('lowpass', 1300); o.connect(lp); lp.connect(a); a.connect(g); n.connect(b); b.connect(v); v.connect(g); return [o, n]; },
  buzz(g) { const o = ac.createOscillator(), a = G(.10), n = src(noise, true), b = F('highpass', 5200), v = G(.22), m = ac.createOscillator(), mg = G(.18); o.type = 'square'; o.frequency.value = 392; const lp = F('lowpass', 1500); o.connect(lp); lp.connect(a); a.connect(g); m.type = 'square'; m.frequency.value = 37; m.connect(mg); mg.connect(v.gain); n.connect(b); b.connect(v); v.connect(g); return [o, n, m]; },
  suck(g) { const n = src(pink, true), b = F('bandpass', 1100, 1.6), m = ac.createOscillator(), mg = G(420), v = G(.9); m.frequency.value = 5.3; m.connect(mg); mg.connect(b.frequency); n.connect(b); b.connect(v); v.connect(g); return [n, m]; },
  wind(g) { const n = src(pink, true), b = F('bandpass', 620, .8), v = G(1); n.connect(b); b.connect(v); v.connect(g); return [n]; },
  swish(g) { const n = src(pink, true), b = F('bandpass', 1500, 1.1), v = G(.5), m = ac.createOscillator(), mg = G(.42), m2 = ac.createOscillator(), m3 = G(380); m.frequency.value = 6.4; m.connect(mg); mg.connect(v.gain); m2.frequency.value = 3.1; m2.connect(m3); m3.connect(b.frequency); n.connect(b); b.connect(v); v.connect(g); return [n, m, m2]; },
};
const chord = (g, fs, v, cut) => { const lp = F('lowpass', cut), l = ac.createOscillator(), lg = G(cut * .35), S = [l]; l.frequency.value = .07; l.connect(lg); lg.connect(lp.frequency); fs.forEach((f, i) => { const o = ac.createOscillator(), a = G(v / fs.length); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i % 3 - 1) * 5; o.connect(a); a.connect(lp); S.push(o); }); lp.connect(g); const w = G(.5); lp.connect(w); w.connect(wet); return S; };
const air = (g, f, v) => { const n = src(pink, true), b = F('lowpass', f, .4), a = G(v); n.connect(b); b.connect(a); a.connect(g); return [n]; };
const AMB = {
  home: g => chord(g, [98, 146.8, 220, 277.2, 329.6], .16, 900), body: g => chord(g, [110, 164.8, 246.9, 329.6], .12, 760), theatre: g => [...air(g, 420, .12), ...chord(g, [60, 120], .05, 240)], quiz: g => chord(g, [130.8, 196, 293.7, 370], .10, 800),
  life: g => [...chord(g, [87.3, 130.8, 196, 261.6, 329.6], .15, 820), ...air(g, 260, .10)], deep: g => [...air(g, 300, .30), ...chord(g, [65.4, 98, 196, 246.9], .16, 520)],
  womb: g => { const n = src(pink, true), b = F('lowpass', 230, .8), a = G(.42), m = ac.createOscillator(), mg = G(.26); m.frequency.value = 1.2; m.connect(mg); mg.connect(a.gain); n.connect(b); b.connect(a); a.connect(g); return [n, m, ...chord(g, [55, 82.4, 164.8, 207.7], .15, 420)]; },
};
export const snd = {
  get on() { return on; }, get ready() { return !!ac && on; }, onchange(f) { subs.add(f); f(on); },
  toggle() { on = !on; try { localStorage.vivaSound = on ? 'on' : 'off'; } catch { } boot(); if (ac) dry.gain.setTargetAtTime(on ? .8 : 0, ac.currentTime, .08); subs.forEach(f => f(on)); },
  play(n, gap = .03) { if (!ac || !on || document.hidden || ac.state !== 'running') return; const t = ac.currentTime; if (t - (T[n] ?? -9) < gap) return; T[n] = t; ONE[n]?.(); },
  level(n, v) { if (!ac || ac.state !== 'running') return; let l = LOOP[n].l; if (!l) { if (v <= .001) return; const g = G(0); g.connect(dry); LOOP[n].l = l = { g, s: LOOP[n](g), v: 0 }; l.s.forEach(s => s.start()); } if (Math.abs(l.v - v) > .004 || v === 0 && l.v) { l.v = v; l.g.gain.setTargetAtTime(v, ac.currentTime, .06); } },
  quiet() { for (const n in LOOP) if (LOOP[n].l) this.level(n, 0); },
  ambience(n) { want = n; if (!ac || n === ambName) return; ambName = n; const t = ac.currentTime; if (amb) { const a = amb; a.g.gain.setTargetAtTime(0, t, .7); setTimeout(() => { a.s.forEach(s => s.stop()); a.g.disconnect(); }, 4500); amb = null; } if (n && AMB[n]) { const g = G(0); g.connect(dry); amb = { g, s: AMB[n](g) }; amb.s.forEach(s => s.start()); g.gain.setTargetAtTime(1, t, 1.2); } },
};
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => { if (on) boot(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : on && ac.resume(); });
document.addEventListener('click', e => { if (e.target.closest?.('button, a, summary, input[type=checkbox]')) snd.play('tick'); });
