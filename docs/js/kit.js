// The surgical kit: living surfaces that can be incised, folded and sutured, plus drapes, tubing and instruments.
import * as THREE from 'three';
import { makeTissue, makeDepth, U } from './tissue.js';
import { V, clamp, lerp, ss } from './engine.js';

// ---------- surfaces baked from the body: height above a plane, in the frame (ax, ay, an) ----------
export class Surf {
  constructor(g) { Object.assign(this, g); this.O = V(...g.o); this.X = V(...g.ax); this.Y = V(...g.ay); this.N = V(...g.an); }
  h(u, v) { // cubic B-spline: smooth curvature, no grid lines
    const x = clamp((u + this.w) / (2 * this.w)) * (this.nx - 1), y = clamp((v + this._h) / (2 * this._h)) * (this.ny - 1), i = x | 0, j = y | 0, a = x - i, b = y - j, d = this.d, X = this.nx, Y = this.ny; let r = 0;
    const wx0 = (1 - a) ** 3 / 6, wx1 = (3 * a * a * a - 6 * a * a + 4) / 6, wx3 = a * a * a / 6, wx2 = 1 - wx0 - wx1 - wx3; const wy0 = (1 - b) ** 3 / 6, wy1 = (3 * b * b * b - 6 * b * b + 4) / 6, wy3 = b * b * b / 6, wy2 = 1 - wy0 - wy1 - wy3;
    const i0 = i > 0 ? i - 1 : 0, i2 = i < X - 1 ? i + 1 : i, i3 = i < X - 2 ? i + 2 : X - 1; for (let k = 0; k < 4; k++) { const jj = Math.min(Y - 1, Math.max(0, j - 1 + k)) * X; r += (k === 0 ? wy0 : k === 1 ? wy1 : k === 2 ? wy2 : wy3) * (d[jj + i0] * wx0 + d[jj + i] * wx1 + d[jj + i2] * wx2 + d[jj + i3] * wx3); } return r * 1e-5;
  }
  h_() { return this._h; }
  at(u, v, dz = 0, out = V()) { return out.copy(this.O).addScaledVector(this.X, u).addScaledVector(this.Y, v).addScaledVector(this.N, this.h(u, v) + dz); }
  n(u, v) { const e = .004, a = this.at(u + e, v).sub(this.at(u - e, v)), b = this.at(u, v + e).sub(this.at(u, v - e)); return a.cross(b).normalize().multiplyScalar(Math.sign(V().crossVectors(this.X, this.Y).dot(this.N))); }
  uv(p) { const d = p.clone().sub(this.O); return [d.dot(this.X), d.dot(this.Y)]; }
}
export function surfaces(T) { const S = {}; for (const k in T) if (k !== 'curves') { const g = T[k], h = g.h; const s = new Surf({ ...g, h: undefined }); delete s.h; s._h = h; const X = s.nx, Y = s.ny; for (let q = 0; q < (k === 'chest' || k === 'abdo' ? 5 : 2); q++) for (const [st, n, m] of [[1, X, Y], [X, Y, X]]) for (let j = 0; j < m; j++) { const b = st === 1 ? j * X : j; let pr = s.d[b]; for (let i = 1; i < n - 1; i++) { const x = b + i * st, c = s.d[x]; s.d[x] = pr * .25 + c * .5 + s.d[x + st] * .25; pr = c; } } S[k] = s; } return S; }

const oneTex = () => { const d = new Float32Array(16); d[3] = 1; d[5] = 1; const t = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
export class Live { // a deforming tissue mesh that shares the anatomical shading
  constructor(nv, ni, { beats = 0, shadow = true } = {}) {
    this.g = new THREE.BufferGeometry(); const A = (n, s, T = Float32Array) => { const a = new THREE.BufferAttribute(new T(nv * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = A(0, 3); this.rest = A(0, 3); this.nor = A(0, 3); this.dat = new THREE.BufferAttribute(new Uint8Array(nv * 4), 4); this.g.setAttribute('position', this.pos); this.g.setAttribute('aRest', this.rest); this.g.setAttribute('normal', this.nor); this.g.setAttribute('aData', this.dat); this.g.setAttribute('aPart', new THREE.BufferAttribute(new Uint16Array(nv), 1));
    this.idx = new Uint32Array(ni); this.g.setIndex(new THREE.BufferAttribute(this.idx, 1)); this.tex = oneTex(); this.mat = makeTissue({ parts: this.tex, rest: true, beats }); this.mesh = new THREE.Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = makeDepth(this.mat); this.d = this.tex.image.data;
  }
  vis(v) { this.mesh.visible = v > .003; if (this.d[3] !== v) { this.d[3] = v; this.tex.needsUpdate = true; } return this; }
  axis(v) { this.d[4] = v.x; this.d[5] = v.y; this.d[6] = v.z; this.tex.needsUpdate = true; return this; }
  tint(c, w) { const q = new THREE.Color(c); this.d[12] = q.r; this.d[13] = q.g; this.d[14] = q.b; this.d[15] = w; this.tex.needsUpdate = true; return this; }
  done() { this.pos.needsUpdate = true; this.g.computeVertexNormals(); }
}

// ---------- an incision that opens ----------
export class Incision {
  constructor(surf, o) {
    this.s = surf; this.o = Object.assign({ c: [0, 0], ang: Math.PI / 2, A: .15, D: .1, L: .1, dep: .012, layers: [[.12, 0], [.3, 28], [1, 14]], top: 0, na: 96, nd: 22, nk: 9, lam: .05, dz: 0, exp: 2, beats: 0, vt: .3, round: 0, lin: 0, sink: 0 }, o); const q = this.o;
    const top = 2 * (q.na + 1) * (q.nd + 1), wall = 2 * (q.na + 1) * (q.nk + 1); this.L = new Live(top + wall, 2 * q.na * q.nd * 6 + 2 * q.na * q.nk * 6, { beats: q.beats }); this.mesh = this.L.mesh;
    const I = this.L.idx, D = this.L.dat.array; let k = 0; const nr = q.nd + 1, W = q.nk + 1;
    for (let s = 0; s < 2; s++) { const b = s * (q.na + 1) * nr; for (let i = 0; i < q.na; i++) for (let j = 0; j < q.nd; j++) { const a = b + i * nr + j, c = a + nr; const f = s ? [a, c, a + 1, a + 1, c, c + 1] : [a, a + 1, c, a + 1, c + 1, c]; for (const x of f) I[k++] = x; } }
    for (let s = 0; s < 2; s++) { const b = top + s * (q.na + 1) * W; for (let i = 0; i < q.na; i++) for (let j = 0; j < q.nk; j++) { const a = b + i * W + j, c = a + W; const f = s ? [a, a + 1, c, a + 1, c + 1, c] : [a, c, a + 1, a + 1, c, c + 1]; for (const x of f) I[k++] = x; } }
    for (let i = 0; i < top; i++) { D[i * 4] = 255; D[i * 4 + 1] = q.top; D[i * 4 + 2] = q.white || 0; }
    for (let i = 0; i < wall; i++) { const t = (i % W) / q.nk; let ti = q.layers.at(-1)[1]; for (const [f, x] of q.layers) if (t <= f) { ti = x; break; } D[(top + i) * 4] = 255 * (1 - .55 * t); D[(top + i) * 4 + 1] = ti; D[(top + i) * 4 + 2] = ti === 2 ? 255 : 0; }
    const R = this.L.rest.array; this.dir = [Math.cos(q.ang), Math.sin(q.ang)]; this.per = [-Math.sin(q.ang), Math.cos(q.ang)]; const p = V();
    this.each((i, s, d, t, n) => { const a = this.a(i); this.P(a, s * d, q.dz - t * q.dep, p); R[n * 3] = p.x; R[n * 3 + 1] = p.y; R[n * 3 + 2] = p.z; }); this.L.axis(this.fib || V().addScaledVector(surf.X, this.dir[0]).addScaledVector(surf.Y, this.dir[1])); this.set({});
  }
  a(i) { return this.o.A * (2 * i / this.o.na - 1); }
  rf(a) { const r = this.o.round; return r ? Math.max(.03, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a / this.o.A), r)), 1 / r)) : 1; }
  P(a, d, dz, out) { const c = this.o.c; return this.s.at(c[0] + a * this.dir[0] + d * this.per[0], c[1] + a * this.dir[1] + d * this.per[1], dz, out); }
  each(f) { const q = this.o; let n = 0; for (let s = -1; s < 2; s += 2) for (let i = 0; i <= q.na; i++) for (let j = 0; j <= q.nd; j++) f(i, s, q.D * Math.pow(j / q.nd, 1.7), 0, n++, true); for (let s = -1; s < 2; s += 2) for (let i = 0; i <= q.na; i++) for (let j = 0; j <= q.nk; j++) f(i, s, 0, j / q.nk, n++, false); }
  width(a, st) { const q = this.o, x = Math.abs(a / q.L); if (x >= 1) return 0; const sh = Math.pow(1 - Math.pow(x, st.exp || q.exp), 1 / (st.exp || q.exp)); const ab = -q.L + 2 * q.L * st.prog; const cr = st.prog >= 1 ? 1 : ss(ab, ab - .035, a); return cr * sh * Math.max(st.open, .0007); }
  set(st) {
    st = Object.assign({ prog: 0, open: 0, lift: .0015, exp: 0 }, st); const key = JSON.stringify(st); if (key === this._k) return; this._k = key; this.st = st; const q = this.o, P = this.L.pos.array, p = V(); const w = []; for (let i = 0; i <= q.na; i++) w.push(this.width(this.a(i), st));
    this.each((i, s, d, t, n, top) => { const a = this.a(i), wi = w[i], r = Math.min(1, wi / .004); if (top) this.P(a, s * (q.lin ? wi + d * this.rf(a) * (1 - .82 * wi / q.D) : d * this.rf(a) + wi * Math.exp(-d / q.lam) * (1 - ss(q.D * .7, q.D, d))), q.dz + st.lift * r * Math.exp(-d / .008) - (q.sink ? q.sink * Math.max(ss(q.D * .72, q.D, d), ss(q.A * .78, q.A, Math.abs(a))) : 0), p); else this.P(a, s * wi * (1 - q.vt * t), q.dz + st.lift * r - q.dep * t * r, p); P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; });
    this.L.done();
  }
  tip(prog, dz = 0) { return this.P(-this.o.L + 2 * this.o.L * prog, 0, this.o.dz + dz, V()); }
  tan() { return V().addScaledVector(this.s.X, this.dir[0]).addScaledVector(this.s.Y, this.dir[1]).normalize(); }
  edge(a, side) { const w = this.width(a, this.st); return this.P(a, side * w, this.o.dz + this.st.lift, V()); }
  vis(v) { this.L.vis(v); return this; }
}

// ---------- a superelliptic flap (scalp or bone) and the rim it leaves behind ----------
export const outline = (o, t) => { const c = Math.cos(t), s = Math.sin(t), e = 2 / o.n; return [o.c[0] + o.a * Math.sign(c) * Math.pow(Math.abs(c), e), o.c[1] + o.b * Math.sign(s) * Math.pow(Math.abs(s), e)]; };
export class Flap {
  constructor(surf, o) {
    this.s = surf; this.o = o = Object.assign({ c: [0, 0], a: .05, b: .05, n: 2.6, thick: .005, top: 0, bot: 2, edge: 28, nu: 36, nv: 44, dz: 0 }, o); const N = (o.nu + 1) * (o.nv + 1); this.L = new Live(N * 2, o.nu * o.nv * 12 + (o.nv * 2 + o.nu * 2) * 6); this.mesh = this.L.mesh; const I = this.L.idx; let k = 0; const id = (i, j) => j * (o.nu + 1) + i, sg = Math.sign(V().crossVectors(surf.X, surf.Y).dot(surf.N));
    const quad = (a, b, c, d, f) => { for (const x of (f ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) I[k++] = x; };
    for (let j = 0; j < o.nv; j++) for (let i = 0; i < o.nu; i++) { quad(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1), sg > 0); quad(N + id(i, j), N + id(i + 1, j), N + id(i + 1, j + 1), N + id(i, j + 1), sg < 0); }
    for (let j = 0; j < o.nv; j++) { quad(id(0, j), id(0, j + 1), N + id(0, j + 1), N + id(0, j), sg > 0); quad(id(o.nu, j), id(o.nu, j + 1), N + id(o.nu, j + 1), N + id(o.nu, j), sg < 0); }
    for (let i = 0; i < o.nu; i++) { quad(id(i, o.nv), id(i + 1, o.nv), N + id(i + 1, o.nv), N + id(i, o.nv), sg > 0); quad(id(i, 0), id(i + 1, 0), N + id(i + 1, 0), N + id(i, 0), sg < 0); }
    const D = this.L.dat.array, R = this.L.rest.array, p = V(); for (let j = 0, n = 0; j <= o.nv; j++) for (let i = 0; i <= o.nu; i++, n++) { const [u, v] = this.uv(i, j); this.s.at(u, v, o.dz, p); R.set([p.x, p.y, p.z], n * 3); this.s.at(u, v, o.dz - o.thick, p); R.set([p.x, p.y, p.z], (N + n) * 3); D.set([255, o.top, 0, 0], n * 4); D.set([225, o.bot, o.bot === 2 ? 200 : 0, 0], (N + n) * 4); } this.N = N; this.set(0);
  }
  uv(i, j) { const o = this.o, y = -1 + 2 * j / o.nv, yy = Math.sin(y * Math.PI / 2) * .999; const hw = Math.pow(1 - Math.pow(Math.abs(yy), o.n), 1 / o.n); return [o.c[0] + o.a * hw * (2 * i / o.nu - 1), o.c[1] + o.b * yy]; }
  set(bend, xf) { // bend = fold angle about the lower edge; xf(p) = rigid move for a bone flap
    const o = this.o, P = this.L.pos.array, S = this.s, p = V(); const y0 = o.c[1] - o.b * .9; const pts = []; let py = y0, pn = 0; const st = .002; pts.push([0, py, pn, 0]); for (let s = st; s < o.b * 2.2; s += st) { const f = bend * ss(0, o.fold || .045, s); py += Math.cos(f) * st; pn += Math.sin(f) * st; pts.push([s, py, pn, f]); }
    for (let j = 0, n = 0; j <= o.nv; j++) for (let i = 0; i <= o.nu; i++, n++) {
      const [u, v] = this.uv(i, j);
      for (let z = 0; z < 2; z++) { const dz = o.dz - z * o.thick; if (bend > .001 && v > y0) { const sl = v - y0, q = pts[Math.min(pts.length - 1, Math.round(sl / st))], h0 = S.h(u, y0), dh = (S.h(u, v) - h0) * Math.exp(-bend * 1.2) + dz; const nn = q[2] + dh * Math.cos(q[3]), yy = q[1] - dh * Math.sin(q[3]); p.copy(S.O).addScaledVector(S.X, u).addScaledVector(S.Y, yy).addScaledVector(S.N, h0 + nn); } else S.at(u, v, dz, p); if (xf) xf(p); const m = (n + z * this.N) * 3; P[m] = p.x; P[m + 1] = p.y; P[m + 2] = p.z; }
    } this.L.done();
  }
  vis(v) { this.L.vis(v); return this; }
}
export class Rim { // wall round a hole
  constructor(surf, o) { this.o = o = Object.assign({ nk: 6, m: 120, from: 0, to: Math.PI * 2, dz: 0 }, o); const n = (o.m + 1) * (o.nk + 1); this.L = new Live(n, o.m * o.nk * 6); this.mesh = this.L.mesh; const I = this.L.idx, D = this.L.dat.array; let k = 0; const p = V(); for (let i = 0; i <= o.m; i++) for (let j = 0; j <= o.nk; j++) { const t = lerp(o.from, o.to, i / o.m), [u, v] = outline(o, t), f = j / o.nk, x = i * (o.nk + 1) + j; surf.at(u, v, o.dz - f * o.thick, p); this.L.pos.array.set([p.x, p.y, p.z], x * 3); let ti = o.layers.at(-1)[1]; for (const [q, y] of o.layers) if (f <= q) { ti = y; break; } D.set([255 - 110 * f, ti, ti === 2 ? 255 : 0, 0], x * 4); if (i < o.m && j < o.nk) for (const y of [x, x + 1, x + o.nk + 1, x + 1, x + o.nk + 2, x + o.nk + 1]) I[k++] = y; } this.L.rest.array.set(this.L.pos.array); this.L.done(); }
  vis(v) { this.L.vis(v); return this; }
}
export class Patch { // plain height-field piece of tissue (dura, clot, peritoneal floor)
  constructor(surf, { c = [0, 0], a, b, n = 3, tis, nu = 60, nv = 60, beats = 0, white = 0 }) { this.s = surf; this.q = { c, a, b, n, nu, nv }; const N = (nu + 1) * (nv + 1); this.L = new Live(N, nu * nv * 6, { beats }); this.mesh = this.L.mesh; const I = this.L.idx, sg = Math.sign(V().crossVectors(surf.X, surf.Y).dot(surf.N)); let k = 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const x = j * (nu + 1) + i; for (const y of sg > 0 ? [x, x + 1, x + nu + 2, x, x + nu + 2, x + nu + 1] : [x, x + nu + 2, x + 1, x, x + nu + 1, x + nu + 2]) I[k++] = y; } for (let i = 0; i < N; i++) this.L.dat.array.set([255, tis, white, 0], i * 4); this.set(() => 0); this.L.rest.array.set(this.L.pos.array); }
  set(f) { const { c, a, b, nu, nv } = this.q, p = V(), P = this.L.pos.array; for (let j = 0, n = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) { const x = 2 * i / nu - 1, y = 2 * j / nv - 1; const u = x * Math.sqrt(1 - y * y / 2), v = y * Math.sqrt(1 - x * x / 2); this.s.at(c[0] + a * u, c[1] + b * v, f(Math.min(1, Math.hypot(u, v)), u, v), p); P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; } this.L.done(); }
  vis(v) { this.L.vis(v); return this; }
}

// ---------- tubes: vessels, sutures, cannulae ----------
export class Tube {
  constructor({ n = 60, m = 10, r = .001, tis = null, mat = null, beats = 0, shadow = true, smooth = false, white = null }) {
    this.smooth = smooth; this.n = n; this.m = m; this.r = typeof r === 'function' ? r : () => r; const N = (n + 1) * (m + 1), I = new Uint32Array(n * m * 6); let k = 0; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; for (const x of [a, a + 1, b, a + 1, b + 1, b]) I[k++] = x; }
    if (tis !== null) { this.L = new Live(N, I.length, { beats, shadow }); this.L.idx.set(I); this.g = this.L.g; this.mesh = this.L.mesh; for (let i = 0; i < N; i++) this.L.dat.array.set([255, tis, white ? 255 * white(((i / (m + 1)) | 0) / n, (i % (m + 1)) / m) : 0, 0], i * 4); }
    else { this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); this.g.setIndex(new THREE.BufferAttribute(I, 1)); this.mesh = new THREE.Mesh(this.g, mat); this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; } this.first = true;
  }
  set(pts, grow = 1) { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), P = this.g.attributes.position.array, Q = this.g.attributes.normal.array; const pt = V(), T = V(); let N = null; const B = V(); c.arcLengthDivisions = Math.min(200, this.n * 3); for (let i = 0; i <= this.n; i++) { const t = i / this.n; c.getPointAt(t, pt); c.getTangentAt(t, T); if (!N) { N = Math.abs(T.z) < .9 ? V(0, 0, 1) : V(1, 0, 0); } N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); for (let j = 0; j <= this.m; j++) { const r = this.r(t, j / this.m), a = j / this.m * Math.PI * 2 + Math.PI, x = Math.cos(a), y = Math.sin(a), k = (i * (this.m + 1) + j) * 3; const nx = N.x * x + B.x * y, ny = N.y * x + B.y * y, nz = N.z * x + B.z * y; P[k] = pt.x + nx * r; P[k + 1] = pt.y + ny * r; P[k + 2] = pt.z + nz * r; Q[k] = nx; Q[k + 1] = ny; Q[k + 2] = nz; } } this.curve = c; this.g.attributes.position.needsUpdate = true; this.g.attributes.normal.needsUpdate = true; if (this.first && this.L) { this.L.rest.array.set(P); this.L.rest.needsUpdate = true; } this.first = false; if (this.smooth) { this.g.computeVertexNormals(); const w = this.m + 1, q = this.g.attributes.normal; for (let i = 0; i <= this.n; i++) { const a = i * w, b = a + this.m, x = q.getX(a) + q.getX(b), y = q.getY(a) + q.getY(b), z = q.getZ(a) + q.getZ(b), l = Math.hypot(x, y, z) || 1; q.setXYZ(a, x / l, y / l, z / l); q.setXYZ(b, x / l, y / l, z / l); } } this.grow(grow); return this; }
  on(t, a) { const i = Math.round(t * this.n), j = Math.round(a * this.m), k = (i * (this.m + 1) + j) * 3, P = this.g.attributes.position.array; return V(P[k], P[k + 1], P[k + 2]); }
  grow(f) { this.g.setDrawRange(0, Math.round(clamp(f) * this.n) * this.m * 6); this.mesh.visible = f > .001; return this; }
  vis(v) { if (this.L) this.L.vis(v); else this.mesh.visible = v > .01; return this; }
}

// a free sheet of tissue: f(u, v, out) places every point (mesentery, membranes)
export class Sheet {
  constructor({ nu = 40, nv = 14, tis = 14, beats = 0, thick = .0012 }) { const N = (nu + 1) * (nv + 1); this.nu = nu; this.nv = nv; this.N = N; this.th = thick; this.L = new Live(N * 2, nu * nv * 12, { beats }); this.mesh = this.L.mesh; let k = 0; const I = this.L.idx; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; for (const x of [a, b, c, a, c, d, N + a, N + c, N + b, N + a, N + d, N + c]) I[k++] = x; } for (let i = 0; i < N * 2; i++) this.L.dat.array.set([255, tis, 0, 0], i * 4); this.first = true; }
  set(f, nrm = V(0, 0, 1)) { const P = this.L.pos.array, p = V(); for (let j = 0, n = 0; j <= this.nv; j++) for (let i = 0; i <= this.nu; i++, n++) { const u = i / this.nu, v = j / this.nv; f(u, v, p); const e = this.th * Math.min(1, 6 * Math.min(v, 1 - v) + .15, 8 * (1 - u) + .1); for (const s of [0, 1]) { const o = (n + s * this.N) * 3, q = (s ? -1 : 1) * e; P[o] = p.x + nrm.x * q; P[o + 1] = p.y + nrm.y * q; P[o + 2] = p.z + nrm.z * q; } } if (this.first) { this.L.rest.array.set(P); this.L.rest.needsUpdate = true; this.first = false; } this.L.done(); return this; }
  vis(v) { this.L.vis(v); return this; }
}

// ---------- materials ----------
export const M = {};
export function materials() {
  if (M.steel) return M; const P = o => new THREE.MeshPhysicalMaterial(o);
  M.steel = P({ color: 0x9aa0a3, metalness: 1, roughness: .30, envMapIntensity: 1.5 }); M.satin = P({ color: 0x858b8e, metalness: 1, roughness: .46, envMapIntensity: 1.4 }); M.matt = P({ color: 0x5f6668, metalness: 1, roughness: .52, envMapIntensity: 1.6 }); M.gold = P({ color: 0xc9a45a, metalness: 1, roughness: .3 });
  M.dark = P({ color: 0x1c2224, roughness: .5, metalness: .2 }); M.white = P({ color: 0xe9ebe6, roughness: .45, clearcoat: .4 }); M.blue = P({ color: 0x2456a8, roughness: .4 }); M.prolene = P({ color: 0x1f55c4, roughness: .3, clearcoat: 1, emissive: 0x0a2a70, emissiveIntensity: .5 }); M.silk = P({ color: 0x14161a, roughness: .5 }); M.wire = P({ color: 0xd4d7d9, metalness: 1, roughness: .2 }); M.vicryl = P({ color: 0x6d3f8f, roughness: .5 }); M.ink = P({ color: 0x4a2a86, roughness: .6 });
  M.pvc = P({ color: 0xdfe9ea, roughness: .12, transparent: true, opacity: .34, clearcoat: 1, depthWrite: false }); M.bloodV = P({ color: 0x4a0a10, roughness: .3 }); M.bloodA = P({ color: 0xa5100c, roughness: .3 }); M.clear = P({ color: 0x8fb7c4, roughness: .3 }); M.red = P({ color: 0x7a0a08, roughness: .1, clearcoat: 1 }); M.glove = P({ color: 0xe6dcc6, roughness: .5, clearcoat: .3 });
  M.raney = P({ color: 0x3f79c9, roughness: .35, clearcoat: .6 }); M.dust = P({ color: 0xe8dcc0, roughness: .9 }); M.gauze = P({ color: 0xf3f1ea, roughness: .95, side: 2 });
  M.cloth = P({ color: 0x12409a, roughness: .95, sheen: .35, sheenColor: new THREE.Color(0x4f86e0), sheenRoughness: .6, side: 2 });
  M.cloth.onBeforeCompile = s => { s.uniforms.uD2 = U.uD2; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D uD2;').replace('#include <map_fragment>', 'vec2 cq=vWp.xy+vWp.zy*.6; float wv=sin(cq.x*5200.)*sin(cq.y*5200.); float fd=1.-smoothstep(.2,1.1,length(fwidth(cq))*5200./3.14); float fb=texture2D(uD2,cq*3.).b; diffuseColor.rgb*=(.86+.22*fb)*(1.+.16*wv*fd);'); };
  return M;
}

// ---------- drape with an opening ----------
export function drape(surf, { hole, amp = .006, lift = .004 }) { // hole: {c,a,b,n}
  const nx = 170, ny = 190, w = surf.w, h = surf._h, P = [], I = [], keep = []; const rnd = (x, y) => Math.sin(x * 9.1 + Math.sin(y * 7.3) * 2) * .5 + Math.sin(y * 13.7 + Math.sin(x * 11.1) * 1.7) * .35 + Math.sin((x + y) * 27 + Math.sin(x * 17)) * .15; const p = V();
  const F = (u, v) => Math.pow(Math.pow(Math.abs((u - hole.c[0]) / hole.a), hole.n) + Math.pow(Math.abs((v - hole.c[1]) / hole.b), hole.n), 1 / hole.n);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let u = w * (2 * i / nx - 1), v = h * (2 * j / ny - 1), f = F(u, v); if (f < 1.12 && f > .86) { const k = 1 / f; u = hole.c[0] + (u - hole.c[0]) * k; v = hole.c[1] + (v - hole.c[1]) * k; f = 1; } keep.push(f >= .999); const e = f - 1; const fold = e < .1 ? 0 : amp * ss(.1, .9, e) * rnd(u * 2.2, v * 2.2) + .0035 * ss(.05, .3, e) * Math.sin(Math.atan2(v - hole.c[1], u - hole.c[0]) * 34 + 3 * Math.sin(e * 6)) * Math.exp(-e * 2.2); surf.at(u, v, .0012 + lift * ss(0, .12, e) + .0025 * Math.exp(-Math.pow((e - .09) / .05, 2)) + .007 * ss(.3, 1.2, e) + fold, p); P.push(p.x, p.y, p.z); }
  const sg = V().crossVectors(surf.X, surf.Y).dot(surf.N) > 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; const t = (x, y, z) => { if (keep[x] && keep[y] && keep[z]) sg ? I.push(x, y, z) : I.push(x, z, y); }; t(a, b, d); t(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, materials().cloth); m.receiveShadow = m.castShadow = true; m.frustumCulled = false;
  { const Q = [], J = [], K = 160; for (let i = 0; i <= K; i++) { const [u, v] = outline(hole, i / K * Math.PI * 2); surf.at(u, v, .0012, p); Q.push(p.x, p.y, p.z); surf.at(u, v, -.035, p); Q.push(p.x, p.y, p.z); if (i < K) { const a = i * 2; J.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); e.setIndex(J); e.computeVertexNormals(); const x = new THREE.Mesh(e, materials().cloth); x.receiveShadow = true; m.add(x); }
  { const R = [], Q = [], J = [], X = surf.X.clone().normalize(), Y = surf.Y.clone().normalize(), N = surf.N.clone().normalize(), rows = 7; // the cloth runs on over the table, past the edge of the shot
    for (let i = 0; i <= nx; i++) R.push([i, 0]); for (let j = 1; j <= ny; j++) R.push([nx, j]); for (let i = nx - 1; i >= 0; i--) R.push([i, ny]); for (let j = ny - 1; j >= 0; j--) R.push([0, j]);
    for (const [i, j] of R) { const b = (j * (nx + 1) + i) * 3, x = 2 * i / nx - 1, y = 2 * j / ny - 1; for (let r = 0; r < rows; r++) { const s = r / (rows - 1), d = .55 * s; p.set(P[b], P[b + 1], P[b + 2]).addScaledVector(X, x * d).addScaledVector(Y, y * d).addScaledVector(N, -.16 * s * s + amp * 1.3 * s * rnd(x * 1.6 + d, y * 1.6)); Q.push(p.x, p.y, p.z); } }
    for (let i = 0; i < R.length - 1; i++) for (let r = 0; r < rows - 1; r++) { const u = i * rows + r, v = u + rows; J.push(u, u + 1, v, u + 1, v + 1, v); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); e.setIndex(J); e.computeVertexNormals(); const c = materials().cloth, x = new THREE.Mesh(e, c); x.receiveShadow = true; x.frustumCulled = false; m.add(x); }
  return m;
}

// ---------- instruments. Tip at the origin, body along +Y, working edge towards +X ----------
const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; return x; };
const G = (...c) => { const g = new THREE.Group(); g.add(...c.flat()); return g; };
const cyl = (r1, r2, h, m, y = 0, s = 20) => { const x = mesh(new THREE.CylinderGeometry(r2, r1, h, s), m); x.position.y = y + h / 2; return x; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const q = mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); return q; };
const extr = (pts, d, m, bev = .0002) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 18 }); g.translate(0, 0, -d / 2); return mesh(g, m); };
const tub = (pts, r, m, n = 40, s = 10) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, s), m);
export const tools = {
  scalpel(no = 10) {
    const m = materials(), bl = no === 11 ? [[0, 0], [.0062, .021], [.0062, .036], [-.0005, .036]] : no === 15 ? [[-.0008, .001], [.0048, .001, .0052, .010], [.0045, .030], [-.0008, .030]] : [[-.001, .001], [.0075, 0, .0080, .013], [.0072, .036], [-.001, .036]];
    const blade = extr(bl, .00035, m.steel, .00012); const h = extr([[-.0012, .026], [.0052, .026], [.0060, .048], [.0066, .075], [.0060, .150], [.003, .156, 0, .150], [-.0008, .075], [-.0012, .048]], .0026, m.satin, .0007);
    const ridges = []; for (let i = 0; i < 14; i++) ridges.push(box(.0074, .0006, .0040, m.steel, .0027, .052 + i * .0021, 0)); const g = G(blade, h, ridges); g.scale.setScalar(1.05); return g;
  },
  hinged({ len = .16, jaw = .035, open = .3, jw = .0032, tip = .0011, curve = 0, ring = true, mat, teeth = 1, gold = false } = {}) { // clamp, needle holder, scissors, haemostat
    const m = materials(), M1 = mat || m.steel, g = new THREE.Group(), halves = []; for (const s of [-1, 1]) { const h = new THREE.Group(); const jp = []; for (let i = 0; i <= 10; i++) { const t = i / 10; jp.push([curve * (1 - t) * (1 - t), -jaw * (1 - t), 0]); }
        const jg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(jp.map(p => V(...p))), 24, 1, 10); const P = jg.attributes.position, c = V(); const cv = new THREE.CatmullRomCurve3(jp.map(p => V(...p))); for (let i = 0; i <= 24; i++) { cv.getPointAt(i / 24, c); const r = lerp(tip, jw, Math.pow(i / 24, .7)); for (let j = 0; j <= 10; j++) { const k = i * 11 + j; const dx = P.getX(k) - c.x, dy = P.getY(k) - c.y, dz = P.getZ(k) - c.z; P.setXYZ(k, c.x + dx * r * .9, c.y + dy * r, c.z + (dz * .5 + .5 * s) * r); } } jg.computeVertexNormals(); h.add(mesh(jg, gold ? m.gold : M1));
        const L = len - jaw, sh = [[0, 0, .001 * s], [0, L * .1, .002 * s], [0, L * .5, .0065 * s], [0, L * .84, .0095 * s]]; h.add(tub(sh, .0019, M1, 30, 8)); if (ring) { const r = mesh(new THREE.TorusGeometry(.0105, .0019, 10, 34), M1); r.rotation.y = Math.PI / 2; r.position.set(0, L * .84 + .011, .0125 * s); h.add(r); h.add(box(.002, .003, .008, M1, 0, L * .70, .0045 * s)); }
        h.userData.s = s; g.add(h); halves.push(h); } const pin = mesh(new THREE.CylinderGeometry(.0034, .0034, .0062, 20), M1); pin.rotation.x = Math.PI / 2; const pv = G(halves, pin); pv.position.y = jaw; const out = G(pv); out.open = a => halves.forEach(h => h.rotation.x = -h.userData.s * a * .5); out.open(open); return out;
  },
  forceps() { const m = materials(), g = new THREE.Group(), A = []; for (const s of [-1, 1]) { const a = extr([[-.0006, 0], [.0006, 0], [.0035, .05], [.0045, .10], [.003, .145], [-.003, .145], [-.0045, .10], [-.0035, .05]], .0008, m.satin, .0002); a.position.z = 0; const p = G(a); p.position.y = .145; a.position.y = -.145; p.userData.s = s; A.push(p); g.add(p); } g.open = d => A.forEach(p => p.rotation.x = p.userData.s * d); g.open(.05); return g; },
  saw() { const m = materials(); const teeth = []; const pts = [[0, 0]]; for (let i = 0; i < 26; i++) { pts.push([.0012, .0005 + i * .0014], [0, .0012 + i * .0014]); } pts.push([-.006, .038], [-.006, .002]); const b = extr(pts, .0007, m.steel, 0); const foot = tub([[.001, -.001, 0], [-.012, -.002, 0], [-.013, .02, 0], [-.009, .042, 0]], .0016, m.steel); const body = cyl(.013, .017, .13, m.white, .042, 32), neck = cyl(.008, .013, .012, m.steel, .034, 24), cap = cyl(.017, .014, .02, m.dark, .172, 32); const grip = box(.02, .012, .02, m.dark, -.012, .10, 0); const g = G(b, foot, body, neck, cap, grip); g.blade = b; return g; },
  retractor() { // sternal retractor lies in XY, blades reach down -Z; set(w) = half opening
    const m = materials(), g = new THREE.Group(), arms = []; for (const s of [-1, 1]) { const a = new THREE.Group(); for (const y of [-.034, .034]) { const bl = extr([[-.022, 0], [.022, 0], [.02, .03], [-.02, .03]], .0022, m.matt, .0006); bl.rotation.set(Math.PI / 2, Math.PI / 2 * 1, 0, 'ZXY'); bl.rotation.set(-Math.PI / 2, 0, 0); const h = G(bl); h.rotation.z = Math.PI / 2; h.position.set(0, y, .003); a.add(h); a.add(box(.012, .044, .003, m.matt, s * .005, y, .004)); } a.add(box(.0075, .145, .006, m.matt, s * .019, .030, .0075)); for (const y of [-.034, .034]) a.add(box(.016, .009, .004, m.matt, s * .010, y, .0062)); a.userData.s = s; arms.push(a); g.add(a); }
    const rack = box(.26, .012, .008, m.matt, .02, .102, .0085); const teeth = []; for (let i = 0; i < 44; i++) teeth.push(box(.0022, .003, .0085, m.matt, -.10 + i * .0052, .1095, .0085)); const cr = G(cyl(.004, .004, .016, m.matt, 0), box(.034, .005, .006, m.matt, .012, .016, 0)); cr.rotation.x = Math.PI / 2; const car = G(box(.026, .03, .016, m.matt, 0, .102, .009), cr); cr.position.set(0, .102, .016); g.add(rack, teeth.length ? G(teeth) : [], car);
    g.set = (w, turn = 0) => { arms.forEach(a => a.position.x = a.userData.s * w); rack.position.x = .02 - .06 + w * .3; car.position.x = w + .019; cr.rotation.y = turn; }; g.set(.02); return g;
  },
  handheld(w = .02, d = .028) { const m = materials(); return G(tub([[0, 0, 0], [.001, d * .5, 0], [.004, d, 0], [.03, d + .008, 0], [.12, d + .012, 0], [.16, d + .010, 0]].map(p => [p[0], p[1], 0]), .0001, m.matt), (() => { const pts = [[0, 0], [0, d, .002, d + .004], [.03, d + .008], [.15, d + .012], [.17, d + .004], [.1695, d + .0025], [.15, d + .010], [.03, d + .006], [.0045, d + .002], [.002, d, .0018, d * .6], [.0018, 0]]; const s = extr(pts.map(p => p.length > 2 ? [p[2], p[3]] : p), w, m.matt, .0004); return s; })()); }, // Langenbeck: blade down, handle +X
  suction() { const m = materials(); return G(tub([[0, 0, 0], [0, .05, 0], [.006, .10, 0], [.02, .15, 0], [.03, .2, 0]], .0022, m.steel), tub([[.03, .2, 0], [.05, .26, .01], [.12, .3, .02], [.3, .32, .03]], .0042, m.pvc)); },
  diathermy() { const m = materials(); return G(extr([[-.0012, 0], [.0012, 0], [.0014, .018], [-.0014, .018]], .0004, m.steel, .0001), cyl(.0028, .0042, .02, m.white, .016), cyl(.0046, .005, .11, m.blue, .036), box(.004, .022, .004, m.gold, .004, .075, 0), tub([[0, .146, 0], [.004, .2, .01], [.05, .26, .03], [.2, .3, .05]], .0016, m.dark)); },
  clamp() { const t = tools.hinged({ len: .2, jaw: .075, open: .1, jw: .0038, tip: .0022, curve: .022 }); return t; },
  bulldog() { const m = materials(); return G(box(.0016, .02, .0014, m.steel, 0, .01, .0012), box(.0016, .02, .0014, m.steel, 0, .01, -.0012), mesh(new THREE.TorusGeometry(.0032, .0007, 8, 20), m.steel).translateY(.022)); },
  drill() { const m = materials(); return G(cyl(.0012, .0062, .012, m.steel, 0, 6), cyl(.0062, .0062, .02, m.satin, .012), cyl(.009, .012, .02, m.steel, .032), cyl(.015, .017, .12, m.white, .052, 32), cyl(.017, .012, .02, m.dark, .172, 32)); },
  craniotome() { const m = materials(); return G(cyl(.0009, .0009, .016, m.steel, 0), tub([[0, -.001, 0], [-.005, -.001, 0], [-.0055, .01, 0], [-.004, .022, 0]], .0013, m.steel), cyl(.004, .008, .02, m.steel, .018), cyl(.011, .013, .12, m.white, .038, 28), cyl(.013, .009, .02, m.dark, .158, 28)); },
  bipolar() { const f = tools.forceps(); f.traverse(o => { if (o.isMesh) o.material = materials().dark; }); return f; },
  needle(r = .0045) { const m = materials(); const pts = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]); } return tub(pts, .00022, m.steel, 40, 6); },
};
const _m = new THREE.Matrix4();
export function place(o, tip, up, fwd = V(1, 0, 0)) { const y = up.clone().normalize(), x = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize(), z = V().crossVectors(x, y); _m.makeBasis(x, y, z); o.quaternion.setFromRotationMatrix(_m); o.position.copy(tip); return o; }
export function instanced(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; return m; }
