// Open appendicectomy through a gridiron (McBurney) incision.
import * as THREE from 'three';
import { V, ss, clamp, lerp } from './engine.js';
import { U } from './tissue.js';
import { Op, theatre } from './op-core.js';
import { Incision, Patch, Tube, Sheet, drape, tools, place, instanced } from './kit.js';

const D2R = Math.PI / 180, ASIS = [-.045, -.047], UMB = [.075, .017], C0 = [-.005, -.026];   // in the abdominal surface frame
const mix3 = (a, b, t) => a.map((p, i) => p.clone().lerp(b[i], t));

export class Appendix extends Op {
  static systems = ['organ'];
  async build() {
    const { S } = await theatre(), M = this.M; this.S = S; const A = S.abdo; this.A = A;
    const lay = o => this.add(new Incision(A, { c: C0, vt: .15, ...o }));
    // five layers, each split along its own fibres: that crossing is the point of the gridiron approach
    this.skin = lay({ ang: -62 * D2R, L: .038, A: .115, D: .105, dep: .017, layers: [[.07, 0], [.17, 28], [1, 14]], lam: .05, na: 110, nd: 26, nk: 14, exp: 2.2, sink: .012 });
    this.eo = lay({ ang: -56 * D2R, L: .040, A: .066, D: .062, dz: -.0172, dep: .0016, layers: [[1, 2]], top: 2, white: 255, lam: .05, na: 80, nk: 3, exp: 1.7, round: 3 });
    this.io = lay({ ang: 32 * D2R, L: .034, A: .062, D: .062, dz: -.0205, dep: .0050, layers: [[.9, 1], [1, 2]], top: 1, lam: .045, na: 80, nk: 6, exp: 1.6, round: 3 });
    this.ta = lay({ ang: 4 * D2R, L: .033, A: .062, D: .062, dz: -.0262, dep: .0035, layers: [[.9, 1], [1, 2]], top: 1, lam: .045, na: 80, nk: 5, exp: 1.6, round: 3 });
    this.per = lay({ ang: -80 * D2R, L: .026, A: .060, D: .060, dz: -.0308, dep: .0008, layers: [[1, 21]], top: 21, lam: .05, na: 80, nk: 2, exp: 1.8, round: 3 });
    this.drape = this.add(drape(S.drapeF, { hole: { c: [-.052, -.181], a: .088, b: .070, n: 3.4 } }));
    this.floor = this.add(new Patch(A, { c: C0, a: .075, b: .075, n: 3, tis: 21, nu: 30, nv: 30 })); this.floor.set((r, u, v) => -.062 + .004 * Math.sin(u * 5 + v * 3));
    // surface marking
    const P = (u, v, d = .0004) => A.at(u, v, d); const line = n => [...Array(n)].map((_, i) => { const t = i / (n - 1); return P(lerp(ASIS[0], UMB[0], t), lerp(ASIS[1], UMB[1], t)); });
    this.mline = this.add(new Tube({ n: 60, m: 6, r: .0005, mat: M.ink, shadow: false })); this.mline.set(line(9));
    this.mark = this.add(new Tube({ n: 60, m: 6, r: .0008, mat: M.ink, shadow: false })); this.mark.set([...Array(8)].map((_, i) => this.skin.P(.038 - .076 * i / 7, 0, .0004, V())));
    this.dots = [ASIS, UMB, C0].map(([u, v], i) => { const d = new THREE.Mesh(new THREE.TorusGeometry(i === 2 ? .0042 : .0055, .0006, 8, 30), M.ink); d.position.copy(P(u, v)); d.quaternion.setFromUnitVectors(V(0, 0, 1), A.n(u, v)); this.root.add(d); return d; });
    this.blood = this.add(new Tube({ n: 60, m: 6, r: t => .0011 * Math.sin(Math.PI * clamp(t, .02, .98)) ** .3, mat: M.red, shadow: false })); this.blood.set([...Array(8)].map((_, i) => this.skin.P(-.037 + .074 * i / 7, 0, -.0002, V())));
    // caecum with haustra and three taeniae that converge on the appendix
    const taen = a => Math.max(...[.0, .333, .667].map(c => Math.exp(-Math.pow((((a - c - .52 + 1.5) % 1) - .5) / .028, 2))));
    this.cae = this.add(new Tube({ n: 110, m: 54, smooth: true, tis: 12, white: (t, a) => .5 * taen(a), r: (t, a) => { const end = t > .84 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - .84) / .16, 2))) : 1; return this.cR * end * (1 + .10 * (1 - taen(a)) * Math.cos(t * 34) - .10 * taen(a) + .02 * Math.sin(a * 25 + t * 20)); } })); this.cR = .0195;
    this.ile = this.add(new Tube({ n: 60, m: 26, smooth: true, tis: 12, r: t => .0105 * (1 + .05 * Math.sin(t * 40)) }));
    const infl = t => lerp(.0034, .0058, ss(.18, .62, t));
    this.stump = this.add(new Tube({ n: 20, m: 22, smooth: true, tis: 29, r: t => t > .985 ? .0002 : lerp(.0040, .0033, ss(0, .4, t)) }));
    this.app = this.add(new Tube({ n: 90, m: 26, smooth: true, tis: 29, r: (t, a) => { const cap = t < .012 ? .05 : t > .93 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - .93) / .07, 2))) : 1; return infl(t) * cap * (1 + .06 * Math.sin(t * 23) + .03 * Math.sin(a * 19 + t * 9)); } }));
    this.mesoA = this.add(new Sheet({ tis: 14, thick: .0016 })); this.mesoB = this.add(new Sheet({ tis: 14, thick: .0016 }));
    this.artery = this.add(new Tube({ n: 70, m: 8, r: t => .0011 * (1 - .6 * t), tis: 5 })); this.twigs = [.3, .5, .7, .88].map(() => this.add(new Tube({ n: 14, m: 6, r: .00045, tis: 5 })));
    const ring = (n, r, m = M.vicryl) => [...Array(n)].map(() => { const x = new THREE.Mesh(new THREE.TorusGeometry(r, .00042, 8, 26), m); x.castShadow = true; this.root.add(x); return x; });
    this.tieB = ring(2, .0034); this.tieA = ring(2, .0021); this.crushMark = ring(1, .0036, M.dark)[0];
    this.fluid = this.add(new Tube({ n: 30, m: 10, r: t => .010 * Math.sin(Math.PI * t), mat: new THREE.MeshPhysicalMaterial({ color: 0xc9d6cf, roughness: .02, transparent: true, opacity: .35, clearcoat: 1 }), shadow: false }));
    // closing sutures for each layer and the skin
    const run = (inc, n, mat) => { const m = this.add(instanced(new THREE.TorusGeometry(.0030, .00035, 6, 14, Math.PI), mat, n)); return { m, n, inc, set: f => { const c = Math.round(n * f), q = new THREE.Matrix4(); m.count = c; m.visible = c > 0; const L = inc.o.L * .92, x = V().addScaledVector(A.X, inc.per[0]).addScaledVector(A.Y, inc.per[1]), y = A.N.clone(); const z = V().crossVectors(x, y); for (let i = 0; i < c; i++) { q.makeBasis(x, y, z); q.setPosition(inc.P(-L + 2 * L * i / (n - 1), 0, inc.o.dz - .0004, V())); m.setMatrixAt(i, q); } m.instanceMatrix.needsUpdate = true; } }; };
    this.sutP = run(this.per, 9, M.vicryl); this.sutI = run(this.io, 6, M.vicryl); this.sutE = run(this.eo, 12, M.vicryl); this.sutS = run(this.skin, 12, M.wire);
    const H = (o = {}) => this.tool(tools.hinged({ len: .14, jaw: .03, jw: .0024, tip: .0009, open: .1, ...o }));
    Object.assign(this, { scal: this.tool(tools.scalpel(10)), sc15: this.tool(tools.scalpel(15)), dia: this.tool(tools.diathermy()), sci: H({ open: .3 }), hae: H(), pA: H({ curve: .006 }), pB: H({ curve: .006 }), crush: H({ jw: .0034, tip: .002 }), bab: H({ tip: .002, jw: .0026 }), r1: this.tool(tools.handheld(.016, .030)), r2: this.tool(tools.handheld(.016, .030)), suc: this.tool(tools.suction()), nh: H({ len: .16, jaw: .018, jw: .0018 }), needle: this.tool(tools.needle(.005)) });
    this.labels = LABELS; return this;
  }
  enter() { this.root.visible = true; this.only('organ', /jejunum|descending colon|sigmoid/i); for (const p of this.sys('organ').parts) if (p.vis) p.off.set(0, 0, -.030); this.sys('organ').touch(); this.apply(this.T); }
  leave() { this.root.visible = false; this.sys('organ').reset(); }
  flip(inc, k = 1) { return V().addScaledVector(this.A.X, inc.per[0] * k).addScaledVector(this.A.Y, inc.per[1] * k); }
  apply(T, time = 0) {
    this.T = T; const k = this.k.bind(this), bell = this.bell.bind(this), close = (a, b) => 1 - k(9, a, b); let w;
    const br = Math.sin(time * 1.35) * .0008;                                                     // ventilator
    // --- layers
    const cut = k(1, .12, .52), fat = k(1, .6, .92), rs = k(2, .02, .2), eo = k(2, .34, .78), io = k(3, .2, .5), ta = k(3, .55, .85), pe = k(4, .45, .62), wide = k(4, .62, .92);
    this.skin.set({ prog: cut, open: (.0012 * cut + .0085 * fat + .0095 * rs + .003 * wide) * close(.72, .88), lift: .0012 * close(.72, .9), exp: 2.2 }); this.skin.L.tint('#4a372c', .5);
    this.eo.set({ prog: eo, open: (.0135 * eo + .003 * k(3, .02, .2) + .002 * wide) * close(.50, .62), lift: .0012 * close(.5, .62) });
    this.io.set({ prog: 1, open: (.0135 * io + .004 * wide) * close(.30, .42), lift: .0010 * io }); this.ta.set({ prog: 1, open: (.0125 * ta + .0055 * wide) * close(.22, .34), lift: .0010 * ta });
    const tent = k(4, .1, .35) * (1 - k(4, .6, .75)); this.per.set({ prog: pe, open: (.0035 * pe + .0125 * wide) * close(.05, .2), lift: .0006 + .009 * tent });
    for (const [l, a] of [[this.eo, fat], [this.io, eo], [this.ta, io], [this.per, ta]]) l.vis(a > .02 ? 1 : 0);
    this.mline.grow(k(0, .30, .62)); this.mline.vis(T < 2 ? k(0, .3, .32) : 0); this.dots.forEach((d, i) => { const g = k(0, [.12, .2, .62][i], [.2, .28, .72][i]); d.visible = g > .01 && T < (i === 2 ? 1.1 : 2.2); d.scale.setScalar(Math.max(.01, g)); }); this.mark.grow(k(0, .74, .95) * (1 - cut * .98)); this.mark.vis(T > .74 && T < 1.55 ? 1 : 0); this.blood.grow(cut); this.blood.vis(T > 1.12 && fat < .3 ? 1 : 0);
    // --- bowel: from lying in the iliac fossa to delivered through the wound
    const del = k(5, .22, .85) * (1 - k(8, .12, .5)), I = clamp(del); const pull = V(0, 0, br);
    const cL = [V(-.090, 1.055, .026), V(-.091, 1.020, .030), V(-.087, .994, .033), V(-.081, .972, .036), V(-.077, .953, .038)], cD = [V(-.090, 1.055, .026), V(-.094, 1.012, .038), V(-.092, .990, .066), V(-.0875, .981, .092), V(-.0855, .9755, .1165)];
    this.cR = lerp(.0195, .0150, I); this.cae.set(mix3(cL, cD, I).map(p => p.add(pull)));
    const iL = [V(-.020, .968, .022), V(-.036, .966, .030), V(-.052, .974, .036), V(-.066, .986, .036)], iD = [V(-.024, .975, .026), V(-.046, .984, .044), V(-.064, .989, .066), V(-.077, .987, .084)]; this.ile.set(mix3(iL, iD, I).map(p => p.add(pull)));
    const base = this.cae.curve.getPointAt(.90).add(V(lerp(.012, .0095, I), lerp(-.008, -.0045, I), lerp(.004, .002, I)));
    const aL = [base, base.clone().add(V(.008, -.002, .003)), base.clone().add(V(.020, .004, .004)), base.clone().add(V(.030, .001, .0)), base.clone().add(V(.040, -.010, -.004)), base.clone().add(V(.046, -.022, -.008))];
    const sag = .002 * Math.sin(time * .9), aD = [base, base.clone().add(V(.008, -.005, .0045)), base.clone().add(V(.021, -.014, .0085)), base.clone().add(V(.036, -.020, .0100 + sag)), base.clone().add(V(.050, -.0205, .0085 + sag)), base.clone().add(V(.063, -.0165, .0075))];
    const pts = mix3(aL, aD, I), full = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), CUT = .105, off = k(7, .66, .95), away = V(.05, -.05, .05).multiplyScalar(off); this.full = full;
    const sub = (a, b, n, o) => [...Array(n)].map((_, i) => { const p = full.getPointAt(lerp(a, b, i / (n - 1))); return o ? p.add(o) : p; }); const cutd = k(7, .52, .64);
    this.stump.set(sub(0, CUT, 5)); this.app.set(sub(CUT, 1, 12, away)); this.app.vis(T < 7.94 ? 1 : 0); const seen = T > 4.4 && T < 9.2; for (const o of [this.cae, this.ile, this.stump]) o.vis(seen ? 1 : 0); if (!seen) this.app.vis(0);
    // --- mesoappendix and its artery
    const E0 = base.clone().add(V(lerp(.004, .006, I), lerp(.020, .019, I), lerp(-.004, -.010, I))), tip = pts[5], cm = k(6, .40, .86), gap = u => .0052 * ss(-.05, .05, cm * 1.1 - (1 - u)) ; const free = u => E0.clone().lerp(tip, u).add(V(.002, .0055, .0015).multiplyScalar(Math.sin(Math.PI * u))); const nrm = V(.1, .1, 1).normalize();
    const near = u => full.getPointAt(lerp(.03, 1, u)); const at = (u, v, p) => p.copy(near(u)).lerp(free(u), v).add(V(0, 0, -.0018 * Math.sin(Math.PI * v) + .0009 * Math.sin(u * 21 + v * 8))); const cutv = u => lerp(.40, .62, u); const dir = V(.35, .9, .1);
    this.mesoA.set((u, v, p) => { at(u, v * cutv(u), p); p.addScaledVector(dir, -gap(u) * v * .5); p.add(away); }, nrm); this.mesoB.set((u, v, p) => { const c = cutv(u); at(u, lerp(c, 1, v), p); p.addScaledVector(dir, gap(u) * (1 - v) * .5); const r = k(6, .8, .98); p.lerp(E0, r * u * .78); }, nrm); this.mesoA.vis(seen && T < 7.94 ? 1 : 0); this.mesoB.vis(seen ? 1 : 0);
    const rr = k(6, .8, .98); this.artery.set([...Array(8)].map((_, i) => { const u = i / 7, p = at(u * .96, .86, V()); p.addScaledVector(nrm, .0016); return p.lerp(E0, rr * u * .78); }), 1); this.artery.vis(seen ? 1 : 0); this.twigs.forEach((t, i) => { const u = [.3, .5, .7, .88][i]; t.set([.82, .55, .25, .06].map((v, j) => at(u + .02 * Math.sin(j * 3), v, V()).addScaledVector(nrm, .0014)), 1); t.vis(seen && cm < .12 ? 1 : 0); });
    // --- ligatures
    const loop = (m, p, t, s) => { m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 0, 1), t); m.scale.setScalar(Math.max(.01, s)); m.visible = s > .02 && seen; };
    this.tieA.forEach((m, i) => { const g = k(6, .30 + i * .5, .38 + i * .5), u = .05 + i * .07, p = this.artery.curve.getPointAt(u); loop(m, p, this.artery.curve.getTangentAt(u), g * lerp(2.2, .85, g)); });
    const ct = full.getTangentAt(.05); this.tieB.forEach((m, i) => { const g = k(7, .30 + i * .09, .40 + i * .09); loop(m, full.getPointAt([.045, .07][i]), ct, g * lerp(2, 1.02, g)); }); this.crushMark.visible = false;
    const wash = bell(8, .5, .95, .12); this.fluid.vis(wash > .02 ? 1 : 0); if (wash > .02) this.fluid.set([V(-.092, .985, .060), V(-.082, .976, .058 + .004 * wash + .0006 * Math.sin(time * 6)), V(-.070, .967, .060)]);
    // --- instruments
    const show = (t, v) => t.visible = v > .004, fly = (v, d = V(.03, -.05, .13)) => d.clone().multiplyScalar(1 - v), N = V(0, 0, 1), dn = this.flip(this.skin, 1), al = this.skin.tan();
    w = bell(1, .02, .6); show(this.scal, w); place(this.scal, this.skin.tip(cut, .0003).add(fly(w)), V(-.36, .56, .74), al);
    w = bell(1, .56, .99); show(this.dia, w); place(this.dia, this.skin.tip(.5 + .42 * Math.sin(fat * 9), -.014 * fat).add(fly(w)), V(.3, -.35, .9), al);
    w = k(2, .0, .16) * (1 - k(9, .3, .42)) * (1 - k(5, .3, .6) * (1 - k(8, .25, .5))); const rw = this.skin.width(0, this.skin.st), dpth = lerp(-.017, -.033, k(4, .6, .8)); const iw = lerp(rw, .0155, k(4, .6, .8)); show(this.r1, w); show(this.r2, w); for (const [r, s] of [[this.r1, 1], [this.r2, -1]]) place(r, this.skin.P(0, s * (iw + .0002), dpth, V()).add(V(dn.x * s, dn.y * s, 0).multiplyScalar(.10 * (1 - w))).add(V(0, 0, .05 * (1 - w))), V(-dn.x * s * .10, -dn.y * s * .10, 1), V(dn.x * s, dn.y * s, .12));
    w = bell(2, .16, .4); show(this.sc15, w); place(this.sc15, this.eo.tip(.5 * k(2, .3, .36) + .2, .0002).add(fly(w)), V(-.2, .6, .75), this.eo.tan());
    w = Math.max(bell(2, .36, .86)); show(this.sci, w); if (T < 5) { this.sci.open(.12 + .22 * Math.abs(Math.sin(time * 4))); place(this.sci, this.eo.tip(eo, .0004).add(fly(w)), V(-.44, .66, .7), dn); }
    w = bell(3, .06, .92); show(this.hae, w); if (T > 2.9 && T < 4) { const second = T > 3.52, f = second ? ta : io, L = second ? this.ta : this.io; this.hae.open(.03 + .55 * bell(3, second ? .58 : .22, second ? .88 : .5, .1)); place(this.hae, L.tip(.5, -.003 * f).add(fly(w)), V(.18, -.30, .95), V(-L.dir[1], L.dir[0], 0)); }
    const pick = bell(4, .04, .72); show(this.pA, 0); show(this.pB, 0); if (pick > .01) { this.pA.open(.04); this.pB.open(.04); for (const [t, s] of [[this.pA, 1], [this.pB, -1]]) { show(t, pick); place(t, this.per.P(0, s * .0045, this.per.o.dz + .0006 + .008 * tent, V()).add(fly(pick, V(.03 * s, -.03, .12))), V(.45 * s, -.3 * s - .15, .9), al); } w = bell(4, .34, .68); show(this.sc15, w); place(this.sc15, this.per.tip(lerp(.3, .9, pe), .008 * tent).add(fly(w)), V(-.05, .55, .82), al); }
    w = bell(5, .08, .5) ; show(this.bab, w); if (w > .01) { this.bab.open(.05); place(this.bab, this.cae.curve.getPointAt(.93).add(V(-.004, .004, this.cR * .5)).add(fly(w)), V(-.35, .35, .88), V(1, 0, 0)); }
    const hold = Math.max(k(5, .72, .92)) * (1 - k(7, .93, .99)); if (hold > .01) { show(this.bab, hold); this.bab.open(.09); place(this.bab, full.getPointAt(.965).add(away).add(V(.03, -.02, .07).multiplyScalar(1 - k(5, .72, .92))), V(.62, -.5, .55), V(0, 0, 1)); }
    if (T >= 6 && T < 7) { w = bell(6, .06, .62); for (const [t, u, v0] of [[this.pA, .10, 1.1], [this.pB, .24, 1.1]]) { show(t, w); t.open(lerp(.35, .05, k(6, .12, .24))); place(t, at(u, .34, V()).addScaledVector(nrm, .001).add(fly(w, V(0, .05, .1))), V(.02 + u * .4, .88, .5), nrm); } w = bell(6, .36, .92); show(this.sci, w); this.sci.open(.12 + .26 * Math.abs(Math.sin(time * 4))); const u = clamp(1 - cm * 1.1 + .02, .02, 1); place(this.sci, at(u, cutv(u), V()).addScaledVector(nrm, .001).add(fly(w, V(.06, .02, .1))), V(.75, .35, .55), dir); }
    if (T >= 7 && T < 8) { w = bell(7, .04, .62); show(this.crush, w); const mv = k(7, .22, .3); this.crush.open(lerp(.4, .05, k(7, .1, .18) * (1 - .4 * bell(7, .2, .3, .03)))); const p = full.getPointAt(lerp(.055, .155, mv)); place(this.crush, p.clone().add(V(0, -.010, .001)).add(fly(w, V(0, -.06, .08))), V(.10, -.80, .58), V(.6, 0, .8)); this.crush.position.add(V(0, .016, -.002)); w = bell(7, .44, .72); show(this.scal, w); place(this.scal, full.getPointAt(CUT).add(V(0, lerp(.006, -.005, cutd), .0035)).add(fly(w, V(.03, .05, .1))), V(.10, .72, .69), V(0, -1, -.2)); }
    w = bell(8, .52, .98); show(this.suc, w); place(this.suc, V(-.080, .975, .060).add(fly(w)), V(.18, -.35, .92), V(1, 0, 0));
    // --- closing
    const f = [k(9, .06, .2), k(9, .3, .42), k(9, .46, .64), k(9, .8, .98)]; this.sutP.set(this.T > 9.44 ? 0 : f[0]); this.sutI.set(this.T > 9.64 ? 0 : f[1]); this.sutE.set(this.T > 9.86 ? 0 : f[2]); this.sutS.set(f[3]);
    w = bell(9, .02, .98); show(this.nh, w); show(this.needle, w); if (w > .01) { const L = T < 9.24 ? this.per : T < 9.45 ? this.io : T < 9.7 ? this.eo : this.skin, g = T < 9.24 ? f[0] : T < 9.45 ? f[1] : T < 9.7 ? f[2] : f[3]; const p = L.tip(lerp(.04, .96, g), .002 + .003 * Math.abs(Math.sin(g * 34))).add(fly(w)); place(this.needle, p, this.flip(L), V(0, 0, -1)); place(this.nh, p.clone().add(V(0, 0, .004)), V(.45, -.45, .77), L.tan()); this.nh.open(.05); }
  }
  vitals() { const k = this.k.bind(this); this.bpm = lerp(106, 88, k(7, 0, 1)); return { rhythm: 'sinus', hr: Math.round(this.bpm), map: 84, temp: '38.2', co2: '5.1' }; }
}
const LABELS = [
  [['Anterior superior iliac spine', o => o.A.at(...ASIS, .002)], ['Umbilicus', o => o.A.at(...UMB, .002)], ['McBurney’s point: one third of the way in', o => o.A.at(...C0, .002)]],
  [['Subcutaneous fat, then Scarpa’s fascia', o => o.skin.P(.012, .006, -.009, V())], ['Incision at right angles to the line', o => o.skin.P(-.03, 0, 0, V())]],
  [['External oblique aponeurosis', o => o.eo.P(.004, -.009, -.017, V())], ['Internal oblique beneath', o => o.io.P(0, .004, -.0205, V())]],
  [['Internal oblique: fibres run up and in', o => o.io.edge(.004, 1)], ['Transversus abdominis: fibres run across', o => o.ta.edge(-.006, -1)]],
  [['Peritoneum', o => o.per.edge(.006, 1)]],
  [['Caecum', o => o.cae.on(.7, .55)], ['Taenia coli leads to the base', o => o.cae.on(.86, .5)], ['Inflamed appendix', o => o.full.getPointAt(.6)]],
  [['Mesoappendix', o => o.full.getPointAt(.35).add(V(.002, .010, .002))], ['Appendicular artery', o => o.artery.curve.getPointAt(.12)]],
  [['Base of the appendix', o => o.full.getPointAt(.05)], ['Crushed, tied, then cut distally', o => o.full.getPointAt(.12)]],
  [['Caecum back in the iliac fossa', o => o.cae.on(.75, .5)]],
  [['Each layer closed along its own fibres', o => o.eo.tip(.5)]],
];
const T0 = [-.080, .974, .092];
export const CAMS = [
  { t: [-.055, .980, .10], yaw: -.25, pitch: -.28, dist: .56, fov: 30 }, { t: T0, yaw: -.35, pitch: -.38, dist: .30, fov: 30 }, { t: T0, yaw: -.12, pitch: -.20, dist: .235, fov: 30 }, { t: [-.080, .974, .082], yaw: .10, pitch: -.12, dist: .20, fov: 30 }, { t: [-.080, .974, .078], yaw: -.05, pitch: -.22, dist: .19, fov: 30 },
  { t: [-.064, .970, .105], yaw: .32, pitch: -.30, dist: .27, fov: 30 }, { t: [-.046, .966, .122], yaw: .12, pitch: -.02, dist: .185, fov: 30, ap: .006 }, { t: [-.060, .964, .122], yaw: .28, pitch: -.18, dist: .150, fov: 30, ap: .007 }, { t: [-.080, .974, .080], yaw: -.08, pitch: -.12, dist: .25, fov: 30 }, { t: T0, yaw: -.18, pitch: -.22, dist: .25, fov: 30 }];
