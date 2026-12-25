// The opening descent: scroll position drives everything.
import { V, ss, lerp, clamp, reduced } from './engine.js';
import { U } from './tissue.js';
const KEYS = [ // camera at each caption
  { t: [0, 1.40, .0], yaw: .42, pitch: .02, dist: 1.42, fov: 30, shift: [.23, 0] },
  { t: [0, 1.33, .0], yaw: -.30, pitch: .02, dist: 1.34, fov: 30, shift: [.18, 0] },
  { t: [0, 1.28, .0], yaw: .55, pitch: .04, dist: 1.34, fov: 30, shift: [-.19, 0] },
  { t: [0, 1.00, .0], yaw: .28, pitch: .06, dist: 4.1, fov: 30, shift: [.18, 0] },
  { t: [0, 1.22, .02], yaw: -.18, pitch: .06, dist: 1.45, fov: 30, shift: [-.20, 0] },
  { t: [.022, 1.29, .03], yaw: .10, pitch: .06, dist: .52, fov: 30, shift: [.22, 0] },
  { t: [.022, 1.29, .03], yaw: -.12, pitch: .64, dist: .47, fov: 30, shift: [-.21, 0] },
  { t: [.022, 1.30, .02], yaw: .2, pitch: .55, dist: 1.25, fov: 30, shift: [.30, .30] }];
const PH = [.70, .72, .72, .90, .66, .85, .95, 1];
export class Film {
  static systems = ['skin', 'muscle', 'bone', 'brain']; static later = ['vessel', 'heart', 'organ', 'vheart'];
  constructor(st) { this.st = st; this.s = 0; this.secs = [...document.querySelectorAll('#home section')]; }
  enter() { const st = this.st; st.rig.free = false; st.rig.home(); this.first = true; st.load(Film.later).then(() => { for (const n of Film.later) this.prep(n); this.key = ''; }); for (const n of Film.systems) this.prep(n); this.key = ''; U.uBeat.value.set(0, 0, 1, 0); }
  prep(n) { const s = this.st.systems[n]; if (!s || !this.st.alive(this)) return; s.reset(); if (n === 'skin') for (const p of s.parts) if (/urogenital|mammary|gluteal|anal/i.test(p.name) && !/mammary/i.test(p.name)) p.vis = 0; if (n === 'vheart') for (const p of s.parts) if (/valve$/.test(p.name)) p.tint = [.50, .33, .22, .62]; else if (/pulmonary (artery|trunk)|brachiocephalic|carotid|subclavian|pulmonary valve/i.test(p.name)) p.vis = 0;
    for (const p of s.parts) { const d = V(p.c.x, (p.c.y - 1.05) * .18, p.c.z - .01), h = Math.hypot(d.x, d.z); p.dir = d.multiplyScalar(1 / Math.max(.05, h + .05)); p.no = /greater omentum|^cornea|chamber of|segment of eyeball|suspensory|spinal|tract|fasciculus|root/i.test(p.name); p.eye = /^(sclera|iris|lens)$/i.test(p.name); p.rad = .20 + 1.15 * h + .16 * ((p.i * 7) % 5) / 5; } }
  leave() { for (const k in this.st.systems) this.st.systems[k].reset(); U.uBeat.value.set(0, 0, 0, 0); this.st.post.uAper.value = 0; }
  where() { const m = innerHeight * .5, r = this.secs.map(s => { const b = s.getBoundingClientRect(); return b.top + b.height / 2; }); if (r[0] >= m) return 0; for (let i = 0; i < r.length - 1; i++) if (r[i + 1] >= m) return i + clamp((m - r[i]) / (r[i + 1] - r[i])); return r.length - 1; }
  frame(dt, time) {
    const st = this.st, S = st.systems, g = this.where(); this.s = this.first || reduced ? g : this.s + (g - this.s) * (1 - Math.exp(-dt * 5)); const s = this.s; 
    const i = Math.min(KEYS.length - 2, s | 0), f = ss(.12, .88, s - i), a = KEYS[i], b = KEYS[i + 1], m = (x, y) => lerp(x, y, f), cx = innerWidth < 760 ? 0 : 1;
    st.rig.shot({ t: a.t.map((v, j) => m(v, b.t[j])), yaw: m(a.yaw, b.yaw) + (reduced ? 0 : Math.sin(time * .22) * .05), pitch: m(a.pitch, b.pitch), dist: Math.exp(m(Math.log(a.dist), Math.log(b.dist))) * (cx ? 1 : m(PH[i], PH[i + 1])), fov: 30, shift: [m(a.shift[0], b.shift[0]) * cx, 0] }); if (this.first) { st.rig.snap(); this.first = false; } else st.rig.speed = 6;
    this.secs.forEach((e, j) => { const d = Math.abs(g - j), o = j === this.secs.length - 1 ? 1 - ss(.35, .6, d) : 1 - ss(j ? .26 : .3, .46, d), b = e.firstElementChild; if (e._o !== o) { e._o = o; b.style.opacity = o; b.style.visibility = o < .01 ? 'hidden' : 'visible'; } });
    // heart rhythm
    const ph = (time * 1.15) % 1; U.uBeat.value.x = ss(0, .16, ph) * (1 - ss(.30, .46, ph)); U.uBeat.value.y = ss(.80, .88, ph) * (1 - ss(.92, 1, ph));
    const peel = ss(.35, 1.45, s), ex = ss(2.15, 3, s), gone = ss(3.15, 3.75, s), bones = 1 - ss(4.15, 4.75, s), cut = ss(5.2, 5.9, s), key = [peel, ex, gone, bones, cut, S.vheart ? 1 : 0].map(x => x.toFixed(3)).join(); if (key === this.key) return; this.key = key;
    if (S.skin) { const u = S.skin.u; S.skin.show(peel < 1); u.uPeelC.value.set(0, 1.80, 0); u.uPeel.value.set(0, -1, 0, Math.max(.0001, peel * 1.95)); S.skin.mesh.castShadow = peel < .02; }
    const boom = (sys, k, fade) => { if (!sys) return; for (const p of sys.parts) { p.off.copy(p.dir).multiplyScalar(p.rad * k); p.vis = p.no ? 0 : fade; } sys.touch(); };
    if (S.muscle) { S.muscle.show(gone < 1 && peel > .004); boom(S.muscle, ex * (1 + gone * .8), 1 - gone); }
    if (S.bone) { S.bone.show(bones > 0 && peel > .004); boom(S.bone, ex * (1 - gone) * .42, bones); }
    if (S.brain) { S.brain.show(bones > 0); const inn = s > 1.9; for (const p of S.brain.parts) { p.off.copy(p.dir).multiplyScalar(p.rad * ex * (1 - gone) * .22).setY(ex * (1 - gone) * .16); p.vis = p.eye ? bones : inn && !p.no ? bones : 0; } S.brain.touch(); }
    const inner = ss(1.9, 2.4, s); for (const n of ['vessel', 'organ']) if (S[n]) { S[n].show(inner > 0 && bones > 0); boom(S[n], ex * (1 - gone) * (n === 'organ' ? .16 : .24), bones); }
    if (S.heart) { S.heart.show(s > 1.9 && cut < .02); if (s < 5.2) S.heart.mesh.castShadow = true; } if (S.vheart) { S.vheart.show(cut >= .02); const n = V(-.1, .75, .65).normalize(), c = V(.022, lerp(1.345, 1.287, cut), lerp(.075, .018, cut)); const u = S.vheart.u; u.uCapOn.value = 1; u.uCut.value.set(n.x, n.y, n.z, n.dot(c)); }
  }
}
