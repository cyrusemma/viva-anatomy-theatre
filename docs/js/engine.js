// Renderer, loader, camera rig and post-processing (bloom, depth of field, contact shadow, tone curve).
import * as THREE from 'three';
import { HDRLoader } from './HDRLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';
import { U, makeTissue, makeDepth, makePick } from './tissue.js';

export const LO = [-.36, -.02, -.2], SZ = [.72, 1.76, .42];
export const SYSTEMS = ['skin', 'fascia', 'muscle', 'bone', 'joint', 'heart', 'vheart', 'vessel', 'nerve', 'brain', 'organ', 'lymph'];
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
const lite = /lite/.test(location.search);
export const quality = lite ? { small, dpr: 1, msaa: 0, dof: 10 } : { small, dpr: Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75), msaa: small ? 2 : 4, dof: small ? 14 : 26 };

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, .01, 12);
    this.systems = {}; this.updates = new Set();
    this.key = new THREE.SpotLight(0xfff4e6, 9, 0, .5, .65, 0); this.key.position.set(.5, 2.7, 1.5); this.key.target.position.set(0, 1.1, 0);
    this.key.castShadow = true; const sh = this.key.shadow; sh.mapSize.set(small || lite ? 1024 : 2048, small || lite ? 1024 : 2048); sh.bias = -.0006; sh.normalBias = .0012; sh.radius = 5; sh.camera.near = .3; sh.camera.far = 6;
    this.rim = new THREE.DirectionalLight(0x9fd8d2, 1.1); this.rim.position.set(-1.6, 1.8, -2);
    this.fill = new THREE.DirectionalLight(0xffd9c0, .35); this.fill.position.set(-2, .6, 2);
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.fill, this.fill.target);
    // backdrop
    this.bg = { uA: { value: new THREE.Color('#0d4a45') }, uB: { value: new THREE.Color('#041f1f') }, uC: { value: new THREE.Vector3(.5, .55, .75) }, uAsp: { value: 1 } };
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.bg, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.9999,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform vec3 uA,uB,uC; uniform float uAsp; void main(){ vec2 d=(vUv-uC.xy)*vec2(uAsp,1.)/uC.z; float k=exp(-dot(d,d)*1.6); gl_FragColor=vec4(mix(uB,uA,k),1.); }` }));
    q.frustumCulled = false; q.renderOrder = -1000; this.scene.add(q);
    this.rig = new Rig(this);
    this.post = { uBloom: { value: .16 }, uAper: { value: 0 }, uFocus: { value: 1.5 }, uExp: { value: 1 }, uAO: { value: 1 }, uFade: { value: 1 }, uVig: { value: .55 }, uSat: { value: .94 } };
    this._post(); this.resize(); addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock(); this.frames = 0; this._fps = 60;
  }
  _post() {
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    const HF = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.msaa }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.rA = new THREE.WebGLRenderTarget(4, 4, HF); this.b1 = new THREE.WebGLRenderTarget(4, 4, HF); this.b2 = new THREE.WebGLRenderTarget(4, 4, HF);
    const lin = `uniform float uN,uF; float lz(float d){ return uN*uF/(uF-d*(uF-uN)); }`;
    const nf = this.nf = { uN: { value: .01 }, uF: { value: 12 } };
    this.mAO = mk(`varying vec2 vUv; uniform sampler2D tD; uniform vec2 uPx; uniform float uTan,uAsp; ${lin}
      vec3 vp(vec2 u){ float z=lz(texture2D(tD,u).r); return vec3((u*2.-1.)*vec2(uAsp,1.)*uTan*z,-z); }
      void main(){ float d=texture2D(tD,vUv).r; if(d>.9999){gl_FragColor=vec4(1.);return;} vec3 p=vp(vUv); vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        float R=.022*clamp(-p.z/.9,.25,1.6); float rp=R/(-p.z*uTan*2.); float a=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); float o=0.;
        for(int i=0;i<12;i++){ float f=(float(i)+.5)/12.; float t=a+float(i)*2.4; vec2 u=vUv+vec2(cos(t)/uAsp,sin(t))*rp*sqrt(f); vec3 v=vp(u)-p; float l=length(v); o+=max(0.,dot(v/l,n)-.08)*smoothstep(R*2.2,R*.4,l); }
        gl_FragColor=vec4(vec3(clamp(1.-o/12.*2.1,0.,1.)),1.); }`, { tD: { value: this.rt.depthTexture }, uPx: { value: new THREE.Vector2() }, uTan: { value: 1 }, uAsp: { value: 1 }, ...nf });
    this.mBr = mk(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; void main(){ vec3 c=vec3(0); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ vec3 s=min(texture2D(tC,vUv+vec2(x,y)*uPx*1.3).rgb,vec3(14.)); c+=s/(1.+max(s.r,max(s.g,s.b))); } c/=9.; c=c/(1.-min(.97,max(c.r,max(c.g,c.b)))); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.75,2.2,l),1.); }`, { tC: { value: this.rt.texture }, uPx: { value: new THREE.Vector2() } });
    this.mBl = mk(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uD; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-7;i<=7;i++){ float g=exp(-float(i*i)/18.); c+=g*texture2D(tC,vUv+uD*float(i)).rgb; w+=g; } gl_FragColor=vec4(c/w,1.); }`, { tC: { value: null }, uD: { value: new THREE.Vector2() } });
    this.mF = mk(`varying vec2 vUv; uniform sampler2D tC,tD,tA,tB; uniform vec2 uPx; uniform float uBloom,uAper,uFocus,uExp,uAO,uFade,uVig,uSat,uAsp,uT; ${lin}
      float coc(float z){ return clamp(uAper*abs(z-uFocus)/z,0.,.022); }
      vec3 sc(vec2 u){ vec3 c=min(texture2D(tC,u).rgb,vec3(30.)); vec2 q=uPx; float a=(texture2D(tA,u+q*vec2(1.,0.)).r+texture2D(tA,u-q*vec2(1.,0.)).r+texture2D(tA,u+q*vec2(0.,1.)).r+texture2D(tA,u-q*vec2(0.,1.)).r)*.25; return c*mix(1.,a,uAO); }
      vec3 aces(vec3 x){ x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c; if(uAper>0.0001){ float z0=lz(texture2D(tD,vUv).r); float r0=coc(z0); c=sc(vUv); float w=1.; float a=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
          for(int i=0;i<${quality.dof};i++){ float f=sqrt((float(i)+.5)/float(${quality.dof})); float t=a+float(i)*2.39996; vec2 o=vec2(cos(t)/uAsp,sin(t))*f; vec2 u=vUv+o*max(r0,.006*step(.0001,uAper)); float z=lz(texture2D(tD,u).r); float r=coc(z); float k=z<z0-.01?r:min(r,r0); float ww=smoothstep(0.,.0016,k-f*max(r0,.006)+.0016); c+=sc(u)*ww; w+=ww; } c/=w; } else c=sc(vUv);
        c+=texture2D(tB,vUv).rgb*uBloom; vec2 d=vUv-.5; c*=1.-uVig*smoothstep(.12,.62,dot(d,d)*1.5); c*=uExp;
        c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c=mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014; gl_FragColor=vec4(c*uFade,1.); }`,
      { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, tA: { value: this.rA.texture }, tB: { value: this.b1.texture }, uPx: { value: new THREE.Vector2() }, uAsp: { value: 1 }, uT: U.uTime, ...this.post, ...nf });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mF); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.pickRT = new THREE.WebGLRenderTarget(1, 1);
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, p = quality.dpr;
    const W = Math.max(2, Math.round(w * p)), H = Math.max(2, Math.round(h * p));
    this.renderer.setSize(W, H, false); this.w = w; this.h = h; this.camera.aspect = w / h;
    this.rt.setSize(W, H); this.rA.setSize(W >> 1, H >> 1); this.b1.setSize(W >> 2, H >> 2); this.b2.setSize(W >> 2, H >> 2);
    this.mAO.uniforms.uPx.value.set(2 / W, 2 / H); this.mBr.uniforms.uPx.value.set(2 / W, 2 / H); this.mF.uniforms.uPx.value.set(1.5 / W, 1.5 / H);
    for (const m of [this.mAO, this.mF]) m.uniforms.uAsp.value = w / h; this.bg.uAsp.value = w / h;
  }
  async init(onProgress) {
    this.progress = onProgress || (() => { });
    const tl = new THREE.TextureLoader(), t = u => new Promise((ok, no) => tl.load(u, x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; x.colorSpace = THREE.NoColorSpace; ok(x); }, undefined, no));
    const [a, b, hdr] = await Promise.all([t('tex/detail1.jpg'), t('tex/detail2.jpg'), fetchBytes('pack/theatre.json', () => { }).then(b => { const d = new HDRLoader().parse(b), x = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type); x.colorSpace = THREE.LinearSRGBColorSpace; x.minFilter = x.magFilter = THREE.LinearFilter; x.flipY = true; x.needsUpdate = true; return x; }), MeshoptDecoder.ready]);
    U.uD1.value = a; U.uD2.value = b; hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
    this.scene.environmentIntensity = .42; this.scene.environmentRotation.y = 1.9;
  }
  async load(names) {
    const need = names.filter(n => !this.systems[n]); await Promise.all(need.map(n => (this._ld ||= {})[n] ||= this._load(n)));
    await Promise.all(names.map(n => this._ld[n])); return names.map(n => this.systems[n]);
  }
  async _load(name) {
    const [meta, buf] = await Promise.all([fetch(`data/${name}.json`).then(r => r.json()), fetchBytes(`pack/${name}.json`, (d) => this.progress(name, d))]);
    const vb = MeshoptDecoder.decodeVertexBuffer ? null : null;
    const vraw = new Uint8Array(meta.nv * 16), iraw = new Uint8Array(meta.ni * 4);
    MeshoptDecoder.decodeVertexBuffer(vraw, meta.nv, 16, new Uint8Array(buf, 0, meta.vb));
    MeshoptDecoder.decodeIndexBuffer(iraw, meta.ni, 4, new Uint8Array(buf, meta.vb, meta.ib));
    const s = buildSystem(name, meta, vraw, new Uint32Array(iraw.buffer));
    this.systems[name] = s; s.index = SYSTEMS.indexOf(name); this.scene.add(s.mesh); s.mesh.visible = false;
    this.progress(name, 1); return s;
  }
  pick(cx, cy, names) {
    const r = this.canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; const cam = this.camera;
    const g = this.rig; cam.setViewOffset(r.width, r.height, x + g.ox * r.width, y + g.oy * r.height, 1, 1); cam.updateProjectionMatrix();
    const vis = [], hid = []; this.scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) { if (o.userData.sys && o.visible && names.includes(o.userData.sys.name)) vis.push(o); else if (o.visible) { hid.push(o); } } });
    hid.forEach(o => o.visible = false); vis.forEach(o => { o.userData.keep = o.material; o.material = o.userData.sys.pickMat ||= makePick(o.userData.sys.mat, o.userData.sys.index); });
    const rd = this.renderer; const px = new Uint8Array(4); rd.shadowMap.autoUpdate = false; rd.setRenderTarget(this.pickRT); rd.setClearColor(0, 0); rd.clear(); rd.render(this.scene, cam); rd.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, px); rd.setRenderTarget(null); rd.shadowMap.autoUpdate = true;
    vis.forEach(o => o.material = o.userData.keep); hid.forEach(o => o.visible = true); { const a = r.width / r.height; cam.setViewOffset(a, 1, g.ox * a, g.oy, a, 1); } cam.updateProjectionMatrix();
    if (px[3] < 128) return null; return this.systems[SYSTEMS[px[2]]].parts[px[0] + px[1] * 256];
  }
  frame() {
    const dt = Math.min(.05, this.clock.getDelta()); U.uTime.value += dt; this.dt = dt;
    for (const f of this.updates) f(dt, U.uTime.value);
    this.rig.update(dt);
    for (const k in this.systems) this.systems[k].commit();
    this.render();
  }
  render() {
    const r = this.renderer, c = this.camera; c.updateMatrixWorld(); for (const k in this.systems) { const p = this.systems[k].mat.userData.proj; if (p) p.value.copy(c.projectionMatrix); }
    this.nf.uN.value = c.near; this.nf.uF.value = c.far; this.mAO.uniforms.uTan.value = Math.tan(c.fov * Math.PI / 360);
    r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, c);
    const pass = (m, t) => { this.quad.material = m; r.setRenderTarget(t); r.render(this.qs, this.qc); };
    pass(this.mAO, this.rA); pass(this.mBr, this.b1);
    const w = this.b1.width, h = this.b1.height;
    for (let i = 0; i < 2; i++) { const k = i ? 2.6 : 1.1; this.mBl.uniforms.tC.value = this.b1.texture; this.mBl.uniforms.uD.value.set(k / w, 0); pass(this.mBl, this.b2); this.mBl.uniforms.tC.value = this.b2.texture; this.mBl.uniforms.uD.value.set(0, k / h); pass(this.mBl, this.b1); }
    pass(this.mF, null);
  }
}

async function fetchBytes(url, on) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const total = +r.headers.get('content-length') || 0; if (!r.body || !total) return unpack(new Uint8Array(await r.arrayBuffer()));
  const rd = r.body.getReader(), ch = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; on(Math.min(.99, n / total)); }
  const out = new Uint8Array(n); let o = 0; for (const c of ch) { out.set(c, o); o += c.length; } return unpack(out);
}
// binary data travels as a base64 JSON string, because plain binary files are not served on public links
function unpack(t) { const n = t.length - 2, C = 32768 * 3 / 3 * 4, pad = (t[n] === 61) + (t[n - 1] === 61), out = new Uint8Array(n / 4 * 3 - pad), td = new TextDecoder(); let o = 0; for (let i = 1; i <= n; i += C) { const s = atob(td.decode(t.subarray(i, Math.min(n + 1, i + C)))); for (let j = 0; j < s.length; j++) out[o++] = s.charCodeAt(j); } return out.buffer; }

export class Part { // one named structure
  constructor(sys, i, m, right) {
    this.sys = sys; this.i = i; this.name = m.n; this.side = m.m ? (right ? 'r' : 'l') : m.s; const k = right ? -1 : 1;
    this.c = V(m.c[0] * k, m.c[1], m.c[2]); this.size = V(...m.b); this.ax = V(m.ax[0] * k, m.ax[1], m.ax[2]); this.act = m.a;
    this.off = V(0, 0, 0); this.vis = 1; this.hi = 0; this.spin = 0; this.tint = [0, 0, 0, 0]; this.range = null;
  }
  get label() { return (this.side === 'l' ? 'Left ' : this.side === 'r' ? 'Right ' : '') + (this.side ? this.name[0].toLowerCase() + this.name.slice(1) : this.name); }
}
export class System {
  constructor(name) { this.name = name; this.parts = []; this.dirty = true; }
  touch() { this.dirty = true; }
  find(n, side) { return this.parts.find(p => p.name === n && (side === undefined || p.side === side)); }
  all(re) { return this.parts.filter(p => re.test(p.name)); }
  commit() {
    if (!this.dirty) return; this.dirty = false; const d = this.data; let any = false;
    for (const p of this.parts) { const o = p.i * 16; d[o] = p.off.x; d[o + 1] = p.off.y; d[o + 2] = p.off.z; d[o + 3] = p.vis; d[o + 7] = p.hi; d[o + 11] = p.spin; d[o + 12] = p.tint[0]; d[o + 13] = p.tint[1]; d[o + 14] = p.tint[2]; d[o + 15] = p.tint[3]; if (p.vis > .002) any = true; }
    this.tex.needsUpdate = true; this.any = any;
    // only send visible structures to the GPU
    let h = 0, n = 0; for (const p of this.parts) if (p.vis > .002) { h = (h * 31 + p.i + 1) | 0; n += p.irange[1]; }
    if (h !== this._h) { this._h = h; const a = this.mesh.geometry.index, out = a.array; let q = 0; if (!this.I0) this.I0 = out.slice(); for (const p of this.parts) if (p.vis > .002) { out.set(this.I0.subarray(p.irange[0], p.irange[0] + p.irange[1]), q); q += p.irange[1]; } a.clearUpdateRanges(); a.addUpdateRange(0, q); a.needsUpdate = true; this.mesh.geometry.setDrawRange(0, q); }
  }
  show(v) { this.mesh.visible = v; }
  get u() { return this.mat.userData.u; }
  reset() { for (const p of this.parts) { p.off.set(0, 0, 0); p.vis = 1; p.hi = 0; p.spin = 0; p.tint = [0, 0, 0, 0]; } const u = this.u; u.uPeel.value.w = 0; u.uGhost.value = 1; u.uCapOn.value = 0; u.uHoleB.value.w = 0; u.uHoleA.value.w = 0; this.mesh.visible = false; this.mesh.castShadow = true; this.dirty = true; }
}
function buildSystem(name, meta, vraw, idx) {
  const s = new System(name); const dv = new DataView(vraw.buffer);
  let nv = meta.nv, ni = meta.ni; for (const p of meta.parts) if (p.m) { nv += p.r[1]; ni += p.i[1]; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), dat = new Uint8Array(nv * 4), pid = new Uint16Array(nv), I = new Uint32Array(ni);
  let v = 0, q = 0, k = 0;
  const put = (m, right) => {
    const p = new Part(s, k, m, right); s.parts.push(p); const b = v, sg = right ? -1 : 1; p.range = [b, m.r[1]]; p.irange = [q, m.i[1]];
    for (let j = 0; j < m.r[1]; j++, v++) {
      const o = (m.r[0] + j) * 16; pos[v * 3] = (LO[0] + SZ[0] * dv.getUint16(o, true) / 65535) * sg; pos[v * 3 + 1] = LO[1] + SZ[1] * dv.getUint16(o + 2, true) / 65535; pos[v * 3 + 2] = LO[2] + SZ[2] * dv.getUint16(o + 4, true) / 65535;
      nor[v * 4] = dv.getInt8(o + 8) * sg; nor[v * 4 + 1] = dv.getInt8(o + 9); nor[v * 4 + 2] = dv.getInt8(o + 10);
      dat[v * 4] = vraw[o + 11]; dat[v * 4 + 1] = vraw[o + 12]; dat[v * 4 + 2] = vraw[o + 13]; pid[v] = k;
    }
    for (let j = 0; j < m.i[1]; j += 3) { const a = idx[m.i[0] + j] - m.r[0] + b, c = idx[m.i[0] + j + 1] - m.r[0] + b, d = idx[m.i[0] + j + 2] - m.r[0] + b; I[q++] = a; I[q++] = right ? d : c; I[q++] = right ? c : d; }
    k++;
  };
  for (const m of meta.parts) { put(m, false); if (m.m) put(m, true); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aData', new THREE.BufferAttribute(dat, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(pid, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
  finish(s, g, name !== 'skin'); return s;
}
export function finish(s, g, cut) {
  const n = s.parts.length; s.data = new Float32Array(n * 16); for (const p of s.parts) { const o = p.i * 16; s.data.set([p.ax.x, p.ax.y, p.ax.z], o + 4); s.data.set([p.c.x, p.c.y, p.c.z], o + 8); }
  s.tex = new THREE.DataTexture(s.data, 4, n, THREE.RGBAFormat, THREE.FloatType); s.tex.needsUpdate = true;
  s.mat = makeTissue({ parts: s.tex, cut, beats: /heart/.test(s.name) ? 1 : 0 }); s.mesh = new THREE.Mesh(g, s.mat); s.mesh.frustumCulled = false; s.mesh.castShadow = s.mesh.receiveShadow = true; s.mesh.customDepthMaterial = makeDepth(s.mat); s.mesh.userData.sys = s;
}

// Camera rig: scripted shot plus the viewer's own orbit, both smoothed.
export class Rig {
  constructor(stage) {
    this.s = stage; this.t = V(0, 1, 0); this.yaw = 0; this.pitch = .05; this.dist = 3; this.fov = 28; this.roll = 0; this.shift = [0, 0];
    this.cur = { t: this.t.clone(), yaw: 0, pitch: .05, dist: 3, fov: 28, sx: 0, sy: 0 }; this.user = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 }; this.uc = { ...this.user };
    this.free = false; this.speed = 3.2; this.lim = [-1.5, 1.5]; this.drag = null; this._input();
  }
  shot({ t, yaw, pitch, dist, fov, shift }) { if (t) this.t.set(...(t.isVector3 ? t.toArray() : t)); if (yaw !== undefined) this.yaw = yaw; if (pitch !== undefined) this.pitch = pitch; if (dist !== undefined) this.dist = dist; if (fov !== undefined) this.fov = fov; if (shift) this.shift = shift; }
  snap() { Object.assign(this.cur, { yaw: this.yaw, pitch: this.pitch, dist: this.dist, fov: this.fov, sx: this.shift[0], sy: this.shift[1] }); this.cur.t.copy(this.t); }
  home() { Object.assign(this.user, { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 }); }
  _input() {
    const c = this.s.canvas; const pts = new Map(); let pd = 0, moved = 0;
    c.addEventListener('pointerdown', e => { if (!this.free) return; pts.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); moved = 0; pd = 0; });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) { this.onhover?.(e); return; } const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) this.user.zoom = clamp(this.user.zoom * pd / d, .12, 3); pd = d; this.user.px -= dx * .5 * this._ppm(); this.user.py += dy * .5 * this._ppm(); }
      else if (e.buttons & 2 || e.shiftKey) { this.user.px -= dx * this._ppm(); this.user.py += dy * this._ppm(); }
      else { this.user.yaw -= dx * .0062; this.user.pitch += dy * .005; }
    });
    const up = e => { if (pts.has(e.pointerId)) { pts.delete(e.pointerId); pd = 0; if (moved < 7 && e.type === 'pointerup') this.onclick?.(e); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => this.free && e.preventDefault());
    c.addEventListener('wheel', e => { if (!this.free) return; e.preventDefault(); this.user.zoom = clamp(this.user.zoom * Math.exp(e.deltaY * .0011), .12, 3); }, { passive: false });
  }
  _ppm() { return 2 * this.cur.dist * this.uc.zoom * Math.tan(this.cur.fov * Math.PI / 360) / this.s.h; }
  update(dt) {
    const k = 1 - Math.exp(-dt * this.speed), ku = 1 - Math.exp(-dt * 11), c = this.cur, u = this.uc; c.t.lerp(this.t, k); for (const f of ['yaw', 'pitch', 'dist', 'fov']) c[f] += (this[f] - c[f]) * k; c.sx += (this.shift[0] - c.sx) * k; c.sy += (this.shift[1] - c.sy) * k;
    for (const f in u) u[f] += (this.user[f] - u[f]) * ku;
    const cam = this.s.camera; this.user.pitch = clamp(this.user.pitch, this.lim[0] - this.pitch, this.lim[1] - this.pitch);
    const y = c.yaw + u.yaw, p = clamp(c.pitch + u.pitch, -1.55, 1.55), asp = this.s.w / this.s.h, d = c.dist * u.zoom * (asp < .8 ? lerp(1.55, 1, clamp((asp - .4) / .4)) : 1);
    const dir = V(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), right = V(Math.cos(y), 0, -Math.sin(y)), up = new THREE.Vector3().crossVectors(dir, right);
    const tg = c.t.clone().addScaledVector(right, u.px).addScaledVector(up, u.py); cam.position.copy(tg).addScaledVector(dir, d); cam.up.copy(up); cam.lookAt(tg); cam.fov = c.fov; cam.near = Math.max(.004, d * .06); cam.far = d + 6;
    const mob = asp < .8; const ox = this.ox = mob ? 0 : -c.sx, oy = this.oy = mob ? c.sy + .12 : c.sy; cam.setViewOffset(asp, 1, ox * asp, oy, asp, 1); cam.updateProjectionMatrix();
    this.s.post.uFocus.value = d; this.d = d;
  }
}
