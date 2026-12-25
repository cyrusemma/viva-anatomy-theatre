// Craniotomy for an acute extradural haematoma, right temporoparietal.
import * as THREE from 'three';
import { V, ss, clamp, lerp } from './engine.js';
import { Op, theatre } from './op-core.js';
import { Flap, Rim, Patch, Tube, drape, tools, place, instanced, outline } from './kit.js';

const SC = { c: [.004, .022], a: .050, b: .044, n: 2.5 }, BN = { c: [.006, .024], a: .034, b: .0265, n: 2.8 }, TK = .0062;
const A0 = -.42, A1 = Math.PI + .42;                                                    // the scalp cut leaves a pedicle below
const noise = (u, v) => .5 + .25 * Math.sin(u * 7.3 + Math.sin(v * 5.1) * 1.7) + .25 * Math.sin(v * 8.7 + Math.sin(u * 6.3) * 1.3);

export class Craniotomy extends Op {
  static systems = ['skin', 'bone'];
  async build() {
    const { S } = await theatre(), M = this.M, H = S.head, K = S.skull; this.H = H; this.K = K;
    this.flap = this.add(new Flap(H, { ...SC, thick: .0060, top: 0, bot: 1, edge: 28, nu: 44, nv: 60, dz: .0003, fold: .022 })); this.flap.L.tint('#4a372c', .4); this.flap.L.axis(V(0, 1, -.15).normalize());
    this.rimS = this.add(new Rim(H, { ...SC, thick: .0068, nk: 8, m: 160, layers: [[.12, 0], [.42, 28], [.8, 14], [1, 1]], dz: .0002, from: A0, to: A1 }));
    this.bone = this.add(new Flap(K, { ...BN, thick: TK, top: 3, bot: 3, edge: 27, nu: 40, nv: 44, dz: .0002 })); this.rimB = this.add(new Rim(K, { ...BN, thick: TK + .001, nk: 8, m: 140, layers: [[.24, 3], [.72, 27], [1, 3]], dz: .0001 }));
    this.dura = this.add(new Patch(K, { c: BN.c, a: BN.a + .012, b: BN.b + .012, n: 3, tis: 21, nu: 70, nv: 70 })); this.clot = this.add(new Patch(K, { c: BN.c, a: BN.a + .008, b: BN.b + .008, n: 3, tis: 26, nu: 90, nv: 80 })); this.clot.mesh.castShadow = false; this.clot.L.tint('#4a0808', .4);
    this.drape = this.add(drape(S.drapeH, { lift: .008, hole: { c: [.008, .046], a: .062, b: .056, n: 3 } }));
    const out = (o, a, k = 1) => { const [u, v] = outline(o, a); return [o.c[0] + (u - o.c[0]) * k, o.c[1] + (v - o.c[1]) * k]; }; this.out = out; const arc = (o, s, n, f0, f1, dz, k) => [...Array(n)].map((_, i) => { const [u, v] = out(o, lerp(f0, f1, i / (n - 1)), k); return s.at(u, v, dz); }); this.arc = arc;
    const T = (n, r, mat, m = 6) => this.add(new Tube({ n, m, r, mat, shadow: false }));
    this.mark = T(110, .0007, M.ink); this.mark.set(arc(SC, H, 44, A1, A0, .0006)); this.cut = T(110, .0010, M.red); this.cut.set(arc(SC, H, 44, A0, A1, .0003));
    // skull fracture crossing the groove of the middle meningeal artery
    const fx = [[-.026, .036], [-.017, .029], [-.012, .026], [-.004, .016], [.004, .012], [.009, .003], [.017, -.004], [.020, -.012]]; this.fx = fx.map(([u, v]) => K.at(u, v, .0002)); this.frac = T(80, t => .00038 + .0002 * Math.sin(t * 40), M.dark); this.frac.set(this.fx);
    // burr holes and kerf
    this.BA = [-.62, .78, Math.PI - .78, Math.PI + .62]; const marrow = new THREE.MeshPhysicalMaterial({ color: 0xb98a62, roughness: .6, side: 2 }), deep = new THREE.MeshPhysicalMaterial({ color: 0x300505, roughness: .2, clearcoat: 1 });
    this.burr = this.BA.map(a => { const [u, v] = out(BN, a), g = new THREE.Group(), n = K.n(u, v); const ring = new THREE.Mesh(new THREE.RingGeometry(.0034, .0060, 34), marrow), d = new THREE.Mesh(new THREE.CircleGeometry(.0036, 28), deep); d.position.z = .0001; const sh = new THREE.Mesh(new THREE.RingGeometry(.0056, .0062, 34), new THREE.MeshPhysicalMaterial({ color: 0x6f4a33, roughness: .8, side: 2 })); sh.position.z = .0001; g.add(ring, d, sh); g.position.copy(K.at(u, v, .0009)); g.quaternion.setFromUnitVectors(V(0, 0, 1), n); g.children.forEach(m => m.receiveShadow = true); this.root.add(g); return g; });
    this.dust = this.add(instanced(new THREE.IcosahedronGeometry(.0005, 0), M.dust, 220)); this.dustP = [...Array(220)].map((_, i) => { const b = i % 4, a = i * 2.4, r = .0055 + .0075 * Math.pow(((i * 37) % 100) / 100, 1.6), [u, v] = out(BN, this.BA[b]); return { b, p: K.at(u + Math.cos(a) * r, v + Math.sin(a) * r, .0006), s: .5 + ((i * 53) % 100) / 80 }; });
    this.kerf = T(150, .00085, deep); const g0 = this.BA[0], g1 = g0 + Math.PI * 2; this.kerf.set(arc(BN, K, 60, g0, g1, .0002)); this.kA = [g0, g1];
    // middle meningeal artery on the dura
    this.mmaP = [[[.020, -.022], [.017, -.010], [.012, .000], [.013, .012], [.018, .026], [.018, .044]], [[.012, .000], [.002, .006], [-.010, .012], [-.022, .022], [-.034, .034]], [[.013, .012], [.022, .018], [.032, .024]], [[-.010, .012], [-.014, .024], [-.012, .038]]]; this.mma = this.mmaP.map((_, i) => this.add(new Tube({ n: 60, m: 8, r: t => [.00085, .00068, .00045, .00045][i] * (1 - .5 * t), tis: 5 }))); this.bl = [.0125, .006];
    this.pool = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), M.red); this.root.add(this.pool); this.char = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), M.dark); this.root.add(this.char);
    this.hitch = [...Array(9)].map(() => this.add(new Tube({ n: 14, m: 5, r: .00028, mat: M.silk })));
    this.clips = this.add(instanced((() => { const g = new THREE.TorusGeometry(.0036, .0013, 8, 16, Math.PI * 1.35); g.rotateZ(-Math.PI * .175); g.scale(.75, 1, 2.6); return g; })(), M.raney, 27));
    const plate = () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(.016, .0030, .0005), M.steel); g.add(b); for (const x of [-.0062, -.0026, .0026, .0062]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.0013, .0013, .0007, 16), M.satin); s.rotation.x = Math.PI / 2; s.position.set(x, 0, .0004); const c = new THREE.Mesh(new THREE.BoxGeometry(.0016, .0003, .0003), M.dark); c.position.set(x, 0, .0008); const d = c.clone(); d.rotation.z = Math.PI / 2; g.add(s, c, d); } g.children.forEach(m => m.castShadow = true); this.root.add(g); return g; };
    this.plates = [.15, 1.57, Math.PI - .15].map(a => { const g = plate(), [u, v] = out(BN, a), [u2, v2] = out(BN, a, 1.2), n = K.n(u, v), p = K.at(u, v, .0009), d = K.at(u2, v2, .0009).sub(p); d.addScaledVector(n, -d.dot(n)).normalize(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, V().crossVectors(n, d), n)); g.userData = { p, n }; return g; });
    this.covers = this.burr.map(b => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0072, .0072, .0005, 30), M.satin); m.position.copy(b.position); m.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, 1).applyQuaternion(b.quaternion)); m.castShadow = true; this.root.add(m); return m; });
    this.staples = this.add(instanced(new THREE.TorusGeometry(.0028, .00036, 6, 14, Math.PI), M.wire, 34)); this.drainT = this.add(new Tube({ n: 40, m: 10, r: .0019, mat: M.white }));
    Object.assign(this, { scal: this.tool(tools.scalpel(10)), drill: this.tool(tools.drill()), cran: this.tool(tools.craniotome()), suc: this.tool(tools.suction()), bip: this.tool(tools.bipolar()), elev: this.tool(tools.handheld(.008, .004)), nh: this.tool(tools.hinged({ len: .16, jaw: .018, jw: .0018 })), needle: this.tool(tools.needle(.004)) });
    this.hinge = { p: K.at(BN.c[0], BN.c[1] - BN.b, 0), ax: K.X.clone() }; this.labels = LABELS; return this;
  }
  enter() {
    this.light([-2.0, 2.9, 1.2], [0, 1.62, 0]); this.st.key.intensity = 5.4; this.st.rim.intensity = .35; this.root.visible = true; const sk = this.only('skin', /./); for (const p of sk.parts) p.vis = p.c.y > 1.47 ? 1 : 0; sk.touch(); const b = this.only('bone', /parietal|temporal|sphenoid bone|frontal|zygom|occipital/i);
    const hole = (s, surf, o, z0, z1) => { const u = s.u; u.uHoleA.value.set(o.a, o.b, o.n, s === sk ? 1.55 : 0); u.uHoleB.value.set(z0, z1, 0, 0); u.uHoleC.value.copy(surf.O).addScaledVector(surf.X, o.c[0]).addScaledVector(surf.Y, o.c[1]); u.uHoleM.value.set(surf.X.x, surf.X.y, surf.X.z, surf.Y.x, surf.Y.y, surf.Y.z, surf.N.x, surf.N.y, surf.N.z); };
    hole(sk, this.H, SC, .02, .12); hole(b, this.K, BN, .02, .12); this.apply(this.T);
  }
  leave() { this.light([.5, 2.7, 1.5], [0, 1.1, 0]); this.st.key.intensity = 9; this.st.rim.intensity = 1.1; this.root.visible = false; this.sys('skin').reset(); this.sys('bone').reset(); }
  apply(T, time = 0) {
    this.T = T; const k = this.k.bind(this), bell = this.bell.bind(this), { H, K } = this, N = H.N; let w; const show = (t, v) => t.visible = v > .004, fly = (v, d = V(-.13, -.03, .04)) => d.clone().multiplyScalar(1 - v);
    // --- scalp
    const cut = k(1, .12, .72), refl = k(2, .08, .55) * (1 - k(10, .06, .34)), healed = k(10, .5, .9);
    this.mark.grow(k(0, .4, .9) * (1 - cut * .99)); this.mark.vis(T > .4 && T < 1.75 ? 1 : 0); this.cut.grow(cut); this.cut.vis(T > 1.12 && healed < .98 ? 1 : 0); const open = T > 1.98 && T < 10.4; this.sys('skin').u.uHoleB.value.w = open ? 1 : 0; this.flap.vis(open ? 1 : 0); this.rimS.vis(open ? 1 : 0); if (open) this.flap.set(2.95 * refl);
    { const g = k(1, .30, .98) * (1 - k(10, .02, .1)), n = Math.round(27 * g), m = new THREE.Matrix4(); this.clips.count = n; this.clips.visible = n > 0; for (let i = 0; i < n; i++) { const a = lerp(A0 + .06, A1 - .06, i / 26), [u, v] = this.out(SC, a, 1.045), [u2, v2] = this.out(SC, a, 1.2), p = H.at(u, v, .0008), nn = H.n(u, v), d = H.at(u2, v2, .0008).sub(p); d.addScaledVector(nn, -d.dot(nn)).normalize(); m.makeBasis(d, nn, V().crossVectors(d, nn)); m.setPosition(p); this.clips.setMatrixAt(i, m); } this.clips.instanceMatrix.needsUpdate = true; }
    // --- skull
    const seen = T > 1.9 && T < 10.6; const drills = i => clamp((T - 3.08 - i * .22) / .18); this.burr.forEach((b, i) => { const g = ss(0, 1, drills(i)); b.visible = seen && g > .02 && T < 5.12; b.scale.setScalar(Math.max(.05, g)); });
    { let n = 0; const m = new THREE.Matrix4(); const gone = k(5, .02, .1); for (const d of this.dustP) { const g = ss(.1, .9, drills(d.b)) * (1 - gone); if (g < .05) continue; m.makeScale(d.s * g, d.s * g * .6, d.s * g).setPosition(d.p); this.dust.setMatrixAt(n++, m); } this.dust.count = n; this.dust.visible = n > 0 && seen; this.dust.instanceMatrix.needsUpdate = true; }
    const saw = k(4, .08, .9), lift = k(5, .22, .62), back = k(9, .06, .42), gone = k(5, .68, .98) * (1 - k(9, .0, .16)), L = lift * (1 - back); this.kerf.grow(saw); this.kerf.vis(seen && T > 4.05 && (T < 5.2 || T > 9.4) && T < 10.4 ? 1 : 0);
    const off = T >= 5.12; this.sys('bone').u.uHoleB.value.w = off ? 1 : 0; this.rimB.vis(off && seen ? 1 : 0); this.bone.vis(off && seen && gone < .98 ? 1 : 0);
    const q = new THREE.Quaternion().setFromAxisAngle(this.hinge.ax, -1.05 * L), xf = p => { p.sub(this.hinge.p).applyQuaternion(q).add(this.hinge.p).addScaledVector(N, .020 * L + .10 * gone).add(V(0, -.05 * L - .16 * gone, .03 * gone)); }; if (off) this.bone.set(0, L > .001 || gone > .001 ? xf : null); this.frac.set(this.fx.map(p => { const x = p.clone(); if (off) xf(x); return x; })); this.frac.vis(seen && gone < .9 ? 1 : 0);
    // --- clot, dura and bleeding point
    const ev = k(6, .12, .92), re = Math.max(.55 * ev, k(8, .1, .8)), pulse = Math.exp(-(((time * 1.05) % 1)) * 4) * Math.sin(Math.min(1, ((time * 1.05) % 1) * 5) * Math.PI) * .0007 * re; const dep = lerp(.0170, .0012, re); const dz = r => -TK - .0016 - dep * Math.max(0, 1 - Math.pow(Math.min(1, r * 1.06), 2.4)) + pulse * (1 - r * r); this.dz = dz; const vis = off && seen ? 1 : 0; this.dura.vis(vis); if (vis) this.dura.set(dz);
    const R = (u, v) => Math.hypot((u - BN.c[0]) / (BN.a + .012), (v - BN.c[1]) / (BN.b + .012)); const D = (u, v, e = 0) => K.at(u, v, dz(R(u, v)) + e); this.mma.forEach((t, i) => { if (vis) t.set(this.mmaP[i].map(([u, v]) => D(u, v, .0004))); t.vis(vis); });
    this.clot.vis(vis && ev < .995 ? 1 : 0); if (vis && ev < .995) this.clot.set((r, u, v) => { const n = noise(u, v), e = ss(n * .75 - .02, n * .75 + .25, ev * 1.02), h0 = -TK - .0010 - .0022 * noise(u * 1.9 + 3, v * 1.7) - .0014 * noise(v * 4.1, u * 3.7 + 1) - .004 * r * r; return lerp(h0, dz(r) - .0016, e); });
    { const act = ss(6.55, 6.9, T) * (1 - k(7, .42, .62)), p = D(this.bl[0], this.bl[1], .0002), z = .0022 + .0014 * act + .0005 * Math.sin(time * 6.6); this.pool.visible = vis && act > .02; this.pool.position.copy(p); this.pool.scale.set(.0010 * act + .0004, z * 1.5 * act, z * 1.2 * act); const c = k(7, .4, .66); this.char.visible = vis && c > .02; this.char.position.copy(p); this.char.scale.set(.0006, .0013 * c, .0016 * c); }
    this.hitch.forEach((t, i) => { const a = .35 + i / 9 * Math.PI * 2, f = k(8, .12 + i * .075, .2 + i * .075), [u, v] = this.out(BN, a, .90), [u1, v1] = this.out(BN, a, 1.0), [u2, v2] = this.out(BN, a, 1.10); t.set([D(u, v, .0004), D(u, v, .002).lerp(K.at(u1, v1, -.002), .6), K.at(u1, v1, .0008), K.at(u2, v2, .0009)], f); t.vis(vis && f > .01 ? 1 : 0); });
    // --- fixation and closure
    this.plates.forEach((g, i) => { const f = k(9, .46 + i * .13, .6 + i * .13); g.visible = f > .02 && seen; g.position.copy(g.userData.p).addScaledVector(g.userData.n, .03 * (1 - f)); }); this.covers.forEach((c, i) => c.visible = seen && T > 9.42 && k(9, .42, .5) > .3 && i !== 9);
    { const n = Math.round(34 * k(10, .48, .94)), m = new THREE.Matrix4(); this.staples.count = n; this.staples.visible = n > 0; for (let i = 0; i < n; i++) { const a = lerp(A0, A1, i / 33), [u, v] = this.out(SC, a), [u2, v2] = this.out(SC, a, 1.1), p = H.at(u, v, 0), nn = H.n(u, v), d = H.at(u2, v2, 0).sub(p); d.addScaledVector(nn, -d.dot(nn)).normalize(); m.makeBasis(d, nn, V().crossVectors(d, nn)); m.setPosition(p); this.staples.setMatrixAt(i, m); } this.staples.instanceMatrix.needsUpdate = true; }
    { const f = k(10, .3, .46); const [u, v] = this.out(SC, 2.6, 1.22); const a = H.at(u, v, -.004); this.drainT.set([a, a.clone().addScaledVector(N, .010).add(V(0, .004, -.004)), a.clone().addScaledVector(N, .020).add(V(0, .02, -.03)), a.clone().addScaledVector(N, .018).add(V(0, .03, -.09))], f); this.drainT.vis(f > .01 ? 1 : 0); }
    // --- instruments
    w = bell(1, .02, .84); show(this.scal, w); { const a = lerp(A0, A1, cut), [u, v] = this.out(SC, a), [u2, v2] = this.out(SC, a + .06), p = H.at(u, v, .0003), t = H.at(u2, v2, .0003).sub(p).normalize(); place(this.scal, p.add(fly(w)), N.clone().multiplyScalar(.78).addScaledVector(t, -.55).add(V(0, -.1, .1)), t); }
    w = bell(2, .02, .5); show(this.elev, w); { const p = H.at(SC.c[0], lerp(SC.c[1] + SC.b, SC.c[1] - SC.b * .5, refl), -.006); place(this.elev, p.add(fly(w, V(-.1, .08, 0))), V(-.35, .9, 0), V(-.6, .5, .3)); }
    w = bell(3, .02, .98); show(this.drill, w); if (w > .01) { const i = Math.min(3, Math.max(0, Math.floor((T - 3.08) / .22))), f = clamp(((T - 3.08) / .22) % 1), nx = Math.min(3, i + 1), P = j => { const [u, v] = this.out(BN, this.BA[j]); return [K.at(u, v), K.n(u, v)]; }, [p, n] = P(i), [p2, n2] = P(nx), g = ss(.84, 1, f); const h = Math.sin(clamp(f / .84) * Math.PI) * -.004 + .03 * Math.sin(g * Math.PI); place(this.drill, p.clone().lerp(p2, g).addScaledVector(n, h + .002).add(fly(w)), n.clone().lerp(n2, g), V(0, Math.cos(time * 40), Math.sin(time * 40))); }
    w = bell(4, .0, .98); show(this.cran, w); { const a = lerp(...this.kA, saw), [u, v] = this.out(BN, a), [u2, v2] = this.out(BN, a + .05), p = K.at(u, v, -TK), t = K.at(u2, v2, -TK).sub(p).normalize(); place(this.cran, p.add(fly(w)).add(V(0, 0, Math.sin(time * 80) * .0001)), K.n(u, v).addScaledVector(t, -.16), t); }
    w = bell(5, .04, .5); if (T > 4.9 && T < 6) { show(this.elev, w); const p = K.at(BN.c[0], BN.c[1] + BN.b, -.004); xf(p); place(this.elev, p.add(fly(w, V(-.08, .1, 0))), V(-.35, .9, 0), V(-.5, .8, .1)); }
    w = Math.max(bell(6, .04, .98), 0); show(this.suc, w); if (w > .01) { const u = BN.c[0] + .022 * Math.sin(ev * 17), v = BN.c[1] + .016 * Math.sin(ev * 11 + 1); place(this.suc, D(u, v, .003 + .010 * (1 - ev)).add(fly(w)), V(-.82, -.35, .42), V(0, 1, 0)); }
    w = bell(7, .1, .85); show(this.bip, w); if (w > .01) { this.bip.open(lerp(.06, .015, k(7, .3, .4))); place(this.bip, D(this.bl[0], this.bl[1], .0009).add(fly(w)), V(-.86, .30, .32), V(0, .3, -1)); show(this.suc, w); place(this.suc, D(this.bl[0] - .006, this.bl[1] - .006, .001).add(fly(w)), V(-.72, -.5, -.42), V(0, 1, 0)); }
    w = Math.max(bell(8, .04, .96), bell(10, .34, .5, .04) * 0); show(this.nh, w); show(this.needle, w); if (w > .01) { const f = clamp((T - 8.12) / .68) * 9, i = Math.min(8, f | 0), a = .35 + i / 9 * Math.PI * 2, [u, v] = this.out(BN, a, .94), p = K.at(u, v, .001 + .004 * Math.abs(Math.sin(f * Math.PI))).add(fly(w)); place(this.needle, p, V(0, Math.sin(a), Math.cos(a)), N); place(this.nh, p.clone().addScaledVector(N, .004), V(-.75, -.55, .3), V(0, 1, 0)); this.nh.open(.05); }
    this.bpm = lerp(52, 82, re); this.icp = Math.round(lerp(38, 11, Math.max(ev * .7, re * ev)));
  }
  vitals() { const e = this.icp; return { rhythm: 'sinus', hr: Math.round(this.bpm), map: Math.round(lerp(92, 128, (e - 11) / 27)), icp: e, cpp: Math.round(lerp(92, 128, (e - 11) / 27)) - e }; }
}
const at = (s, u, v, d = 0) => o => o[s].at(u, v, d); const LABELS = [
  [['Front of the ear (tragus)', o => o.H.at(.004, -.044, .004)], ['Planned scalp flap', o => { const [u, v] = o.out(SC, 1.2); return o.H.at(u, v, .001); }]],
  [['Raney clips stop scalp bleeding', o => { const [u, v] = o.out(SC, .5, 1.05); return o.H.at(u, v, .003); }]],
  [['Fracture line', at('K', .004, .012, .001)], ['Temporalis, turned down with the scalp', at('H', .004, -.024, .02)]],
  [['Burr hole', o => o.burr[1].position.clone()], ['Bone dust', o => o.burr[2].position.clone().add(V(0, .008, 0))]],
  [['Craniotome cut between burr holes', o => { const [u, v] = o.out(BN, 1.57); return o.K.at(u, v, .001); }]],
  [['Extradural clot', at('K', .006, .02, -.008)], ['Diploë between two tables of bone', o => { const [u, v] = o.out(BN, .1); return o.K.at(u, v, -.003); }]],
  [['Dura stripped off the skull', o => o.K.at(.0, .012, o.dz(.2))], ['Clot under suction', at('K', -.012, .03, -.010)]],
  [['Middle meningeal artery', o => o.K.at(.013, .012, o.dz(.2))], ['Bleeding point under the fracture', o => o.K.at(.0125, .006, o.dz(.3))]],
  [['Dural hitch stitch', o => { const [u, v] = o.out(BN, .35, .97); return o.K.at(u, v, 0); }], ['Dura, now pulsating', o => o.K.at(-.006, .02, o.dz(.2))]],
  [['Titanium plate and screws', o => o.plates[1].position.clone()], ['Burr hole cover', o => o.covers[2].position.clone()]],
  [['Subgaleal drain', o => o.drainT.curve ? o.drainT.curve.getPointAt(.5) : V()], ['Staples', o => { const [u, v] = o.out(SC, 1); return o.H.at(u, v, .001); }]],
];
const Y = -Math.PI / 2; export const CAMS = [
  { t: [-.075, 1.655, .006], yaw: Y + .30, pitch: .06, dist: .42, fov: 30 }, { t: [-.078, 1.650, .004], yaw: Y + .25, pitch: .10, dist: .34, fov: 30 }, { t: [-.080, 1.640, .004], yaw: Y + .34, pitch: .08, dist: .34, fov: 30 }, { t: [-.074, 1.645, .002], yaw: Y - .35, pitch: .16, dist: .27, fov: 30 }, { t: [-.074, 1.645, .002], yaw: Y + .34, pitch: .14, dist: .25, fov: 30 },
  { t: [-.080, 1.642, .002], yaw: Y + .38, pitch: .06, dist: .28, fov: 30 }, { t: [-.066, 1.648, .004], yaw: Y - .18, pitch: .02, dist: .195, fov: 30, ap: .005 }, { t: [-.058, 1.637, .009], yaw: Y + .15, pitch: .02, dist: .120, fov: 30, ap: .008 }, { t: [-.066, 1.648, .004], yaw: Y - .22, pitch: .08, dist: .195, fov: 30 }, { t: [-.072, 1.647, .002], yaw: Y + .24, pitch: .10, dist: .24, fov: 30 }, { t: [-.078, 1.652, .004], yaw: Y + .30, pitch: .10, dist: .35, fov: 30 }];
