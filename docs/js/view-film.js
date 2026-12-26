// The opening descent: scroll position drives everything.
import { V, ss, lerp, clamp, reduced } from './engine.js';
import { U } from './tissue.js';
import { snd } from './sound.js';
const MOOD = [['#3a62ff', '#0b1560', '#ff5a4a'], ['#10a9cc', '#052a5e', '#ff7a4a'], ['#2b4dff', '#0a1250', '#ff5e6a'], ['#ff7a2f', '#4a0f2a', '#ffc83a'], ['#e0245a', '#2c0632', '#ff7a3a'], ['#1d6bff', '#06144a', '#ff3f5a'], ['#00a0b8', '#042a50', '#ff5a5a'], ['#ff5f86', '#3a0c4a', '#ff9a3a'], ['#3350e8', '#0a1148', '#ff6b4a']];
const KEYS = [ // camera at each caption
  { t: [0, 1.40, .0], yaw: .42, pitch: .02, dist: 1.42, fov: 30, shift: [.23, 0] },
  { t: [0, 1.33, .0], yaw: -.30, pitch: .02, dist: 1.34, fov: 30, shift: [.18, 0] },
  { t: [0, 1.28, .0], yaw: .55, pitch: .04, dist: 1.34, fov: 30, shift: [-.19, 0] },
  { t: [0, 1.00, .0], yaw: .28, pitch: .06, dist: 4.1, fov: 30, shift: [.18, 0] },
  { t: [0, 1.22, .02], yaw: -.18, pitch: .06, dist: 1.45, fov: 30, shift: [-.20, 0] },
  { t: [.022, 1.29, .03], yaw: .10, pitch: .06, dist: .52, fov: 30, shift: [.22, 0] },
  { t: [.022, 1.29, .03], yaw: -.12, pitch: .64, dist: .47, fov: 30, shift: [-.21, 0] },
  { t: [0, 1.0, .02], yaw: -.30, pitch: .05, dist: 1.05, fov: 30, shift: [.22, 0] },
  { t: [0, 1.02, .02], yaw: .2, pitch: .30, dist: 3.4, fov: 30, shift: [.30, .30] }];
const PH = [.70, .72, .72, .90, .66, .85, .95, .95, 1];
export class Film {
  static systems = ['skin', 'muscle', 'bone', 'brain']; static later = ['vessel', 'heart', 'organ', 'vheart'];
  constructor(st) { this.st = st; this.s = 0; this.look = 'muscle'; this.mx = this.my = .5; this.lx = .62; this.ly = .5; this.lr = 0; addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; this.moved = performance.now(); }, { passive: true }); document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { this.look = b.dataset.look; this.key = ''; document.querySelectorAll('[data-look]').forEach(x => x.setAttribute('aria-pressed', x === b)); snd.play('open'); this.pulse = 1; }); this.secs = [...document.querySelectorAll('#home section')]; }
  enter() { const st = this.st; st.rig.free = false; st.rig.home(); this.first = true; for (const n of Film.later) st.load([n]).then(() => { this.prep(n); this.key = ''; }, () => { }); for (const n of Film.systems) this.prep(n); this.key = ''; U.uBeat.value.set(0, 0, 1, 0); }
  prep(n) { const s = this.st.systems[n]; if (!s || !this.st.alive(this)) return; s.reset(); if (n === 'skin') for (const p of s.parts) if (/urogenital|mammary|gluteal|anal/i.test(p.name) && !/mammary/i.test(p.name)) p.vis = 0; if (n === 'vheart') for (const p of s.parts) if (/valve$/.test(p.name)) p.tint = [.50, .33, .22, .62]; else if (/pulmonary (artery|trunk)|brachiocephalic|carotid|subclavian|pulmonary valve/i.test(p.name)) p.vis = 0;
    for (const p of s.parts) { const d = V(p.c.x, (p.c.y - 1.05) * .18, p.c.z - .01), h = Math.hypot(d.x, d.z); p.dir = d.multiplyScalar(1 / Math.max(.05, h + .05)); p.no = /greater omentum|^cornea|chamber of|segment of eyeball|suspensory|spinal|tract|fasciculus|root/i.test(p.name); p.eye = /^(sclera|iris|lens)$/i.test(p.name); p.go = .20 + 1.15 * h + .16 * ((p.i * 7) % 5) / 5; } }
  leave() { this.sec = undefined; for (const n of ['skin', 'muscle', 'bone', 'organ', 'vessel', 'heart']) this.st.systems[n]?.u.uLens.value.set(0, 0, 0, 1); { const B = this.st.systems.baby; if (B) { B.free = false; B.mesh.position.set(0, 0, 0); B.mesh.scale.setScalar(1); } } for (const k in this.st.systems) this.st.systems[k].reset(); U.uBeat.value.set(0, 0, 0, 0); this.st.post.uAper.value = 0; }
  where() { const m = innerHeight * .5, r = this.secs.map(s => { const b = s.getBoundingClientRect(); return b.top + b.height / 2; }); if (r[0] >= m) return 0; for (let i = 0; i < r.length - 1; i++) if (r[i + 1] >= m) return i + clamp((m - r[i]) / (r[i + 1] - r[i])); return r.length - 1; }
  frame(dt, time) {
    const st = this.st, S = st.systems, g = this.where(), j = Math.round(g); st.mood(...MOOD[j]); if (j !== this.sec) { if (this.sec !== undefined && !this.first) snd.play('whoosh', .5); this.sec = j; } this.s = this.first || reduced ? g : this.s + (g - this.s) * (1 - Math.exp(-dt * 4.2)); const s = this.s; 
    const i = Math.min(KEYS.length - 2, s | 0), f = ss(.12, .88, s - i), a = KEYS[i], b = KEYS[i + 1], m = (x, y) => lerp(x, y, f), cx = innerWidth < 760 ? 0 : 1;
    st.rig.shot({ t: a.t.map((v, j) => m(v, b.t[j])), yaw: m(a.yaw, b.yaw) + (reduced ? 0 : Math.sin(time * .22) * .05 + (.5 - this.mx) * .16), pitch: m(a.pitch, b.pitch), dist: Math.exp(m(Math.log(a.dist), Math.log(b.dist))) * (cx ? 1 : m(PH[i], PH[i + 1])), fov: 30, shift: [m(a.shift[0], b.shift[0]) * cx, 0] }); if (this.first) { st.rig.snap(); this.first = false; } else st.rig.speed = 6;
    this.secs.forEach((e, j) => { const d = Math.abs(g - j), o = j === this.secs.length - 1 ? 1 - ss(.35, .6, d) : 1 - ss(j ? .26 : .3, .46, d), b = e.firstElementChild; if (e._o !== o) { e._o = o; b.style.opacity = o; b.style.visibility = o < .01 ? 'hidden' : 'visible'; } });
    // a round window through the skin that follows the pointer, and wanders by itself on touch screens
    { const on = 1 - ss(.14, .34, s), W = st.W || 1, H = st.H || 1, idle = !this.moved || performance.now() - this.moved > 6000, tx = idle ? (cx ? .70 : .5) + Math.sin(reduced ? 0 : time * .5) * (cx ? .055 : .17) : this.mx, ty = idle ? (cx ? .46 : .30) + Math.sin(reduced ? 1 : time * .37 + 1) * (cx ? .20 : .13) : this.my, k = 1 - Math.exp(-dt * 7); this.lx += (tx - this.lx) * k; this.ly += (ty - this.ly) * k; this.pulse = (this.pulse || 0) * Math.exp(-dt * 4); this.lr += (on - this.lr) * (1 - Math.exp(-dt * 5)); const R = this.lr < .01 ? 0 : Math.min(W, H) * (cx ? .20 : .22) * this.lr * (1 + this.pulse * .5); const X = this.lx * W, Y = (1 - this.ly) * H, only = R > 0 && s < .42; if (S.skin) S.skin.u.uLens.value.set(X, Y, R, 1); for (const n of ['muscle', 'bone', 'organ', 'vessel', 'heart']) if (S[n]) S[n].u.uLens.value.set(X, Y, only ? -R : 0, 1); this.deep = only; this.lens = R > 0; }
    // heart rhythm
    const ph = (time * 1.15) % 1; if (s > 3.6 && s < 6.6) { if (ph < (this.pp || 0)) snd.play('lub', .3); if ((this.pp || 0) < .33 && ph >= .33) snd.play('dub', .2); } this.pp = ph; U.uBeat.value.x = ss(0, .16, ph) * (1 - ss(.30, .46, ph)); U.uBeat.value.y = ss(.80, .88, ph) * (1 - ss(.92, 1, ph));
    const peel = ss(.35, 1.45, s), ex = ss(2.15, 3, s), gone = ss(3.15, 3.75, s), bones = 1 - ss(4.15, 4.75, s), cut = ss(5.2, 5.9, s), lens = this.lens ? 1 : 0, look = this.look, back = ss(6.25, 6.8, s), away = 1 - ss(7.25, 7.7, s), key = [peel, ex, gone, bones, cut, lens, back, away].map(x => x.toFixed(3)).join() + (lens ? look : ''); if (key === this.key) return; this.key = key;
    if (S.skin) { const u = S.skin.u; S.skin.show(peel < 1); u.uPeelC.value.set(0, 1.80, 0); u.uPeel.value.set(0, -1, 0, Math.max(.0001, peel * 1.95)); S.skin.mesh.castShadow = peel < .02; }
    const boom = (sys, k, fade) => { if (!sys) return; if (!sys.parts[0].dir) return sys.show(false); for (const p of sys.parts) { p.off.copy(p.dir).multiplyScalar(p.go * k); p.vis = p.no ? 0 : fade; } sys.touch(); };
    if (S.muscle) { S.muscle.show(gone < 1 && (peel > .004 || lens && look === 'muscle')); boom(S.muscle, ex * (1 + gone * .8), 1 - gone); }
    if (S.bone) { S.bone.show(bones > 0 && (peel > .004 || lens && look !== 'organ')); boom(S.bone, ex * (1 - gone) * .42, bones); }
    if (S.brain) { S.brain.show(bones > 0); const inn = s > 1.9; for (const p of S.brain.parts) { p.off.copy(p.dir).multiplyScalar(p.go * ex * (1 - gone) * .22).setY(ex * (1 - gone) * .16); p.vis = p.eye ? bones : inn && !p.no ? bones : 0; } S.brain.touch(); }
    const inner = ss(1.9, 2.4, s); for (const n of ['vessel', 'organ']) if (S[n]) { S[n].show((inner > 0 || lens && look === 'organ') && bones > 0); boom(S[n], ex * (1 - gone) * (n === 'organ' ? .16 : .24), bones); }
    if (S.heart) { S.heart.show((s > 1.9 || lens && look === 'organ') && cut < .02); if (s < 5.2) S.heart.mesh.castShadow = true; } if (S.vheart) { S.vheart.show(cut >= .02 && back < 1); if (cut >= .02) { const v = 1 - back; for (const p of S.vheart.parts) p.vis = /pulmonary (artery|trunk)|brachiocephalic|carotid|subclavian|pulmonary valve/i.test(p.name) ? 0 : v; S.vheart.touch(); } const n = V(-.1, .75, .65).normalize(), c = V(.022, lerp(1.345, 1.287, cut), lerp(.075, .018, cut)); const u = S.vheart.u; u.uCapOn.value = 1; u.uCut.value.set(n.x, n.y, n.z, n.dot(c)); }
    this.teaser(back, away);
  }
  // before the last page: a baby at term, turning slowly
  teaser(k, away) { const B = this.st.systems.baby; if (!B) { if (k > 0 || this.s > 4.5) this.st.load(['baby']).then(() => this.key = '', () => { }); return; } B.free = true; const v = Math.min(k, away); for (const p of B.parts) p.vis = /30/.test(p.name) ? v : 0; B.touch(); B.mesh.position.set(0, 1 - .9 * 1.05, 0); B.mesh.scale.setScalar(1.05); B.show(v > 0); }
}
