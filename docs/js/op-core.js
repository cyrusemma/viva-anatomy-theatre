// Shared scaffolding for operations: surfaces, step timing, vital signs, labels.
import * as THREE from 'three';
import { V, ss, clamp, lerp } from './engine.js';
import { U } from './tissue.js';
import { surfaces, materials } from './kit.js';
let TH = null; export async function theatre() { if (!TH) { const j = await fetch('data/theatre.json').then(r => r.json()); TH = { S: surfaces(j), C: Object.fromEntries(Object.entries(j.curves).map(([k, v]) => [k, v.map(l => l.map(p => V(...p)))])) }; } return TH; }
export class Op {
  constructor(stage) { this.st = stage; this.root = new THREE.Group(); this.root.visible = false; stage.scene.add(this.root); this.T = 0; this.labels = []; this.M = materials(); this.hide = []; }
  add(o) { const m = o.mesh || o; this.root.add(m); return o; }
  tool(o) { o.visible = false; this.root.add(o); return o; }
  k(i, a = 0, b = 1) { return ss(i + a, i + b, this.T); }                      // eased progress inside step i
  l(i, a = 0, b = 1) { return clamp((this.T - i - a) / (b - a)); }              // linear
  on(i, a = 0, b = 1) { return this.T >= i + a && this.T <= i + b; }
  bell(i, a, b, r = .08) { return ss(i + a, i + a + r, this.T) * (1 - ss(i + b - r, i + b, this.T)); }
  light(p, t) { const K = this.st.key; K.position.set(...p); K.target.position.set(...t); }
  sys(n) { return this.st.systems[n]; }
  only(n, re, on = true) { const s = this.sys(n); s.reset(); for (const p of s.parts) p.vis = re.test(p.name) ? 1 : 0; s.touch(); s.show(on); return s; }
  approach(tool, w, from) { tool.visible = w > .001; return from.clone().multiplyScalar(1 - w); }                                         // offset while a tool flies in
}
export const near = p => { const c = U.uHBase.value.clone().lerp(U.uHApex.value, .35); return 1 - ss(.062, .092, p.distanceTo(c)); };
export const hp = p => p.clone().addScaledVector(U.uHeartShift.value, near(p));   // where a point on the resting heart currently is
