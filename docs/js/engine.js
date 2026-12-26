// Renderer, loader, camera rig and post-processing (bloom, depth of field, contact shadow, tone curve).
import * as THREE from 'three';
import { HDRLoader } from './HDRLoader.js';
import { bytes, decode } from './decode.js';
import { U, makeTissue, makeDepth, makePick, makePre } from './tissue.js';

export const SYSTEMS = ['skin', 'fascia', 'muscle', 'bone', 'joint', 'heart', 'vheart', 'vessel', 'nerve', 'brain', 'organ', 'lymph', 'stern', 'fem', 'baby', 'plac', 'embryo'];
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
const qs = new URLSearchParams(location.search), lite = qs.has('lite');
// Quality steps. The site times itself on this device, starts at the step that fits, then moves up or down to hold a smooth frame rate.
const LEVELS = [
  { px: .38e6, msaa: 0, det: 0, sh: 1024, dof: 0, err: 1.9 },
  { px: .65e6, msaa: 2, det: 0, sh: 1024, dof: 8, err: 1.5 },
  { px: 1.05e6, msaa: 2, det: 1, sh: 1024, dof: 10, err: 1.15 },
  { px: 1.6e6, msaa: 4, det: 2, sh: 2048, dof: 14, err: .9 },
  { px: 2.5e6, msaa: 4, det: 2, sh: 2048, dof: 18, err: .75 },
  { px: 4.2e6, msaa: 4, det: 2, sh: 2048, dof: 24, err: .6 }];
const store = { get(k) { try { return localStorage[k]; } catch { } }, set(k, v) { try { localStorage[k] = v; } catch { } } };
export const quality = { small, level: lite ? 0 : qs.has('level') ? +qs.get('level') : +(store.get('vivaLevel') ?? (small ? 2 : 3)), fixed: lite || qs.has('level') };

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = true; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, .01, 12);
    this.systems = {}; this.updates = new Set();
    this.key = new THREE.SpotLight(0xfff4e6, 9, 0, .5, .65, 0); this.key.position.set(.5, 2.7, 1.5); this.key.target.position.set(0, 1.1, 0);
    this.key.castShadow = true; const sh = this.key.shadow; sh.mapSize.set(1024, 1024); sh.bias = -.0006; sh.normalBias = .0012; sh.radius = 5; sh.camera.near = .3; sh.camera.far = 6;
    this.rim = new THREE.DirectionalLight(0x9db8ff, 1.7); this.rim.position.set(-1.6, 1.8, -2);
    this.fill = new THREE.DirectionalLight(0xffd9c0, .35); this.fill.position.set(-2, .6, 2);
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.fill, this.fill.target);
    // backdrop
    this.bg = { uA: { value: new THREE.Color('#3a62ff') }, uB: { value: new THREE.Color('#0b1560') }, uD: { value: new THREE.Color('#ff6b4a') }, uTime: U.uTime, uC: { value: new THREE.Vector3(.5, .55, .75) }, uAsp: { value: 1 } };
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.bg, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.9999,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform vec3 uA,uB,uC,uD; uniform float uAsp,uTime; void main(){ vec2 a=vec2(uAsp,1.),d=(vUv-uC.xy-vec2(.05*sin(uTime*.11),.04*cos(uTime*.13)))*a/uC.z,e=(vUv-vec2(.86+.06*cos(uTime*.09),.10+.07*sin(uTime*.12)))*a/.62,g=(vUv-vec2(.06,.95))*a/.7; float k=exp(-dot(d,d)*1.6); vec3 c=mix(uB,uA,k); c=mix(c,uD,exp(-dot(e,e)*2.2)*.42); c=mix(c,uA*1.25,exp(-dot(g,g)*2.4)*.30); gl_FragColor=vec4(c,1.); }` }));
    q.frustumCulled = false; q.renderOrder = -1000; this.scene.add(q);
    this.rig = new Rig(this); this.dip = 1; this.veil = 1; this.want = null; this.mood('#3a62ff', '#0b1560', '#ff6b4a', true);
    this.post = { uBloom: { value: .16 }, uAper: { value: 0 }, uFocus: { value: 1.5 }, uExp: { value: 1 }, uAO: { value: 1 }, uFade: { value: 1 }, uVig: { value: .30 }, uSat: { value: 1.06 } };
    this._post(); this.resize(); addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock(); this.need = 3; this.gov = { n: 0, sum: 0, good: 0, ceil: LEVELS.length - 1, wait: 0 }; this._cam = new Float64Array(20); this.setLevel(quality.level, true);
  }
  _post() {
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    const HF = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LEVELS[quality.level].msaa }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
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
    this.mF = mk(`varying vec2 vUv; uniform sampler2D tC,tD,tA,tB; uniform vec2 uPx; uniform float uBloom,uAper,uFocus,uExp,uAO,uFade,uVig,uSat,uAsp,uT; uniform int uTaps; uniform vec3 uFadeC; ${lin}
      float coc(float z){ return clamp(uAper*abs(z-uFocus)/z,0.,.022); }
      vec3 sc(vec2 u){ vec3 c=min(texture2D(tC,u).rgb,vec3(30.)); vec2 q=uPx; float a=(texture2D(tA,u+q*vec2(1.,0.)).r+texture2D(tA,u-q*vec2(1.,0.)).r+texture2D(tA,u+q*vec2(0.,1.)).r+texture2D(tA,u-q*vec2(0.,1.)).r)*.25; return c*mix(1.,a,uAO); }
      vec3 sc1(vec2 u){ return min(texture2D(tC,u).rgb,vec3(30.))*mix(1.,texture2D(tA,u).r,uAO); }
      vec3 aces(vec3 x){ x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c; if(uAper>0.0001&&uTaps>0){ float z0=lz(texture2D(tD,vUv).r); float r0=coc(z0); c=sc(vUv); float w=1.; float a=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
          for(int i=0;i<24;i++){ if(i>=uTaps) break; float f=sqrt((float(i)+.5)/float(uTaps)); float t=a+float(i)*2.39996; vec2 o=vec2(cos(t)/uAsp,sin(t))*f; vec2 u=vUv+o*max(r0,.006*step(.0001,uAper)); float z=lz(texture2D(tD,u).r); float r=coc(z); float k=z<z0-.01?r:min(r,r0); float ww=smoothstep(0.,.0016,k-f*max(r0,.006)+.0016); c+=sc1(u)*ww; w+=ww; } c/=w; } else c=sc(vUv);
        c+=texture2D(tB,vUv).rgb*uBloom; vec2 d=vUv-.5; c*=1.-uVig*smoothstep(.12,.62,dot(d,d)*1.5); c*=uExp;
        c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c=mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014; gl_FragColor=vec4(mix(uFadeC,c,uFade),1.); }`,
      { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, tA: { value: this.rA.texture }, tB: { value: this.b1.texture }, uPx: { value: new THREE.Vector2() }, uAsp: { value: 1 }, uTaps: { value: 14 }, uFadeC: { value: new THREE.Vector3(.04, .06, .2) }, uT: U.uTime, ...this.post, ...nf });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mF); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.pickRT = new THREE.WebGLRenderTarget(1, 1);
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, p = this.scale = Math.min(2, devicePixelRatio || 1, Math.sqrt(LEVELS[quality.level].px * (this.shrink || 1) / (w * h)));
    const W = Math.max(2, Math.round(w * p)), H = Math.max(2, Math.round(h * p));
    this.need = 3; if (this.W !== W || this.H !== H) { this.W = W; this.H = H; this.renderer.setSize(W, H, false); } this.w = w; this.h = h; this.camera.aspect = w / h;
    this.rt.setSize(W, H); this.rA.setSize(W >> 1, H >> 1); this.b1.setSize(W >> 2, H >> 2); this.b2.setSize(W >> 2, H >> 2);
    this.mAO.uniforms.uPx.value.set(2 / W, 2 / H); this.mBr.uniforms.uPx.value.set(2 / W, 2 / H); this.mF.uniforms.uPx.value.set(1.5 / W, 1.5 / H);
    for (const m of [this.mAO, this.mF]) m.uniforms.uAsp.value = w / h; this.bg.uAsp.value = w / h;
  }
  setLevel(n, quiet) {
    n = clamp(n, 0, LEVELS.length - 1); const L = LEVELS[quality.level = n], sh = this.key.shadow; U.uDet.value = L.det; this.mF.uniforms.uTaps.value = L.dof; this.err = L.err;
    if (this.rt.samples !== L.msaa) { this.rt.dispose(); this.rt.samples = L.msaa; } if (sh.mapSize.x !== L.sh) { sh.map?.dispose(); sh.map = null; sh.mapSize.set(L.sh, L.sh); } this._sig = null; this.resize(); if (!quiet && !quality.fixed) store.set('vivaLevel', n);
  }
  // time a few real frames, behind the loading curtain, and pick the step that fits this device
  measure() {
    if (quality.fixed || this.measured) return; this.measured = true; const gl = this.renderer.getContext(), px = new Uint8Array(4), one = () => { const a = performance.now(); this.need = 1; this.frame(true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
    for (let k = 0; k < 4; k++) { one(); const t = Math.min(one(), one()), L = quality.level; if (t > 24 && L > 0) this.setLevel(Math.max(0, L - (t > 70 ? 3 : t > 40 ? 2 : 1))); else if (t < 6.5 && L < LEVELS.length - 1 && k < 2) this.setLevel(L + 1); else break; if (t > 400) break; }
  }
  // called with the time between frames; keeps motion smooth by trading sharpness, never the other way round
  govern(ms) {
    const g = this.gov; if (quality.fixed || ms > 250) return; g.n++; g.sum += ms; if (g.n < 40) return; const m = g.sum / g.n; g.n = g.sum = 0; if (g.wait > 0) { g.wait--; return; }
    if (m > 21) { g.good = 0; g.wait = 1; if (quality.level > 0) { this.setLevel(quality.level - (m > 45 ? 2 : 1)); g.ceil = quality.level; g.hold = 24; } else if ((this.shrink || 1) > .4) { this.shrink = (this.shrink || 1) * .75; this.resize(); } }
    else if (m < 18) { if (g.hold > 0 && --g.hold === 0) g.ceil = Math.min(LEVELS.length - 1, g.ceil + 1); if (++g.good > 7 && quality.level < g.ceil) { g.good = 0; g.wait = 1; this.setLevel(quality.level + 1); } }
  }
  async init(onProgress) { let done; this.ready = new Promise(ok => done = ok); await this._init(onProgress); done(); }
  async _init(onProgress) {
    this.progress = onProgress || (() => { });
    const tl = new THREE.TextureLoader(), t = u => new Promise((ok, no) => tl.load(u, x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; x.colorSpace = THREE.NoColorSpace; ok(x); }, undefined, no));
    const [a, b, hdr] = await Promise.all([t('tex/detail1.jpg'), t('tex/detail2.jpg'), bytes('tex/theatre.hdr').then(b => { const d = new HDRLoader().parse(b.buffer), x = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type); x.colorSpace = THREE.LinearSRGBColorSpace; x.minFilter = x.magFilter = THREE.LinearFilter; x.flipY = true; x.needsUpdate = true; return x; })]);
    U.uD1.value = a; U.uD2.value = b; hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
    this.scene.environmentIntensity = .42; this.scene.environmentRotation.y = 1.9;
  }
  async load(names) {
    const need = names.filter(n => !this.systems[n]); await Promise.all(need.map(n => (this._ld ||= {})[n] ||= this._load(n)));
    await Promise.all(names.map(n => this._ld[n])); return names.map(n => this.systems[n]);
  }
  async _load(name) {
    const d = await unpack(name, p => this.progress(name, p)), s = buildSystem(name, d); await this.warm(s);
    this.systems[name] = s; s.index = SYSTEMS.indexOf(name); this.progress(name, 1); return s;
  }
  // hand the geometry to the graphics card while nobody is looking at it, so its first appearance does not stutter
  async warm(s) {
    const r = this.renderer; if (!this.scene.environment) await this.ready; this.wrt ||= new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: LEVELS[quality.level].msaa }); const m = s.mesh, hide = [];
    this.scene.add(m, s.pre); s.commit(); m.visible = s.pre.visible = true;
    if (r.compileAsync && !this.compiled) { this.compiled = 1; for (const k of ['fast', 'disc', 'cut']) { m.material = s.mats[k]; await r.compileAsync(this.scene, this.camera).catch(() => { }); } } m.material = s.mats.fast;
    await new Promise(ok => (window.requestIdleCallback || setTimeout)(ok, { timeout: 200 }));
    this.scene.children.forEach(o => { if (o.isObject3D && !o.isLight && o !== m && o !== s.pre && o.visible) { hide.push(o); o.visible = false; } });
    m.visible = s.pre.visible = true; s.all(); r.setRenderTarget(this.wrt); r.render(this.scene, this.camera); r.setRenderTarget(null); hide.forEach(o => o.visible = true); m.visible = s.pre.visible = false;
  }
  pick(cx, cy, names) {
    const r = this.canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; const cam = this.camera;
    const g = this.rig; cam.setViewOffset(r.width, r.height, x + g.ox * r.width, y + g.oy * r.height, 1, 1); cam.updateProjectionMatrix();
    const vis = [], hid = []; this.scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) { if (o.userData.sys && o.visible && names.includes(o.userData.sys.name)) vis.push(o); else if (o.visible) { hid.push(o); } } });
    hid.forEach(o => o.visible = false); vis.forEach(o => { o.userData.keep = o.material; o.material = o.userData.sys.pickMat ||= makePick(o.userData.sys.mat, o.userData.sys.index); });
    const rd = this.renderer, up = rd.shadowMap.needsUpdate; rd.shadowMap.needsUpdate = false; const px = new Uint8Array(4); rd.setRenderTarget(this.pickRT); rd.setClearColor(0, 0); rd.clear(); rd.render(this.scene, cam); rd.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, px); rd.setRenderTarget(null); rd.shadowMap.needsUpdate = up; this.need = 2;
    vis.forEach(o => o.material = o.userData.keep); hid.forEach(o => o.visible = true); { const a = r.width / r.height; cam.setViewOffset(a, 1, g.ox * a, g.oy, a, 1); } cam.updateProjectionMatrix();
    if (px[3] < 128) return null; return this.systems[SYSTEMS[px[2]]].parts[px[0] + px[1] * 256];
  }
  // the colour of the room: centre, edge, accent glow. Everything glides to it.
  mood(a, b, d, now) { const k = a + b + d; if (k === this.mk && !now) return; this.mk = k; const w = this.want = { a: new THREE.Color(a), b: new THREE.Color(b), d: new THREE.Color(d) }; w.r = w.a.clone().lerp(new THREE.Color('#ffffff'), .42); w.f = w.d.clone().lerp(new THREE.Color('#ffe2cc'), .55); if (now) this.tint(1); }
  tint(k) { const w = this.want; if (!w) return false; const B = this.bg; B.uA.value.lerp(w.a, k); B.uB.value.lerp(w.b, k); B.uD.value.lerp(w.d, k); this.rim.color.lerp(w.r, k); this.fill.color.lerp(w.f, k); const c = B.uB.value; this.mF?.uniforms.uFadeC.value.set(c.r, c.g, c.b).multiplyScalar(.9).set(...['r', 'g', 'b'].map(x => 1.055 * Math.pow(c[x] * .8, 1 / 2.4) - .04)); const q = x => Math.abs(B.uA.value[x] - w.a[x]) + Math.abs(B.uB.value[x] - w.b[x]) + Math.abs(B.uD.value[x] - w.d[x]); if (q('r') + q('g') + q('b') < .004) { if (k < 1) this.tint(1); this.want = null; } return true; }
  // dip through the room colour, swap the scene, come back
  async cross(fn, ms = 240) { const go = to => new Promise(ok => { const from = this.veil, t0 = performance.now(), f = t => { const k = clamp((t - t0) / ms); this.veil = lerp(from, to, k * k * (3 - 2 * k)); this.poke(); k < 1 && !document.hidden ? requestAnimationFrame(f) : (this.veil = to, ok()); }; requestAnimationFrame(f); }); if (!reduced) await go(0); await fn(); if (!reduced) go(1); else this.veil = 1; }
  poke() { this.need = Math.max(this.need, 2); }
  frame(force) {
    const dt = Math.min(.05, this.clock.getDelta()); U.uTime.value += dt; this.dt = dt; let live = false;
    for (const f of this.updates) if (f(dt, U.uTime.value) !== false) live = true;
    if (this.tint(reduced ? 1 : 1 - Math.exp(-dt * 2.6))) live = true; this.rig.update(dt); const c = this.camera; c.updateMatrixWorld();
    const a = this._cam, m = c.matrixWorld.elements, q = c.projectionMatrix.elements; let mv = false; for (let i = 0; i < 20; i++) { const v = i < 16 ? m[i] : q[[0, 5, 8, 9][i - 16]]; if (Math.abs(v - a[i]) > 2e-6) { mv = true; a[i] = v; } }
    let ch = false; for (const k in this.systems) if (this.systems[k].commit()) ch = true;
    if (!(live || mv || ch || force || this.need > 0)) return false; if (this.need > 0) this.need--;
    this.render(live); return true;
  }
  // shadows are redrawn only when something that casts one has changed
  shadows(live) {
    let h = 7; const m = x => h = (Math.imul(h, 31) + (x * 8192 | 0)) | 0, b = U.uBeat.value; let heart = false;
    for (const k in this.systems) { const s = this.systems[k], g = s.mesh, u = s.u; if (!g.visible || !g.castShadow) { m(1); continue; } m(s.ver + 2); m(u.uPeel.value.w); m(u.uCapOn.value); if (u.uCapOn.value) { m(u.uCut.value.w); m(u.uCut.value.x); m(u.uCut.value.y); } m(u.uHoleA.value.w); m(u.uHoleB.value.w); if (u.uBe.value && b.z) heart = true; }
    const p = this.key.position; m(p.x); m(p.y); m(p.z); m(this.key.intensity > 0 ? 1 : 0); let up = h !== this._sig; this._sig = h; this._n = (this._n || 0) + 1;
    if (heart) { const w = b.x + b.y * 3 + b.w * this._n + U.uHeartShift.value.y; if (Math.abs(w - (this._b ?? 9)) > .04 && this._n % (quality.level > 2 ? 2 : 3) === 0) { this._b = w; up = true; } }
    if (this.props && live && (this.props === 2 || this._n % 3 === 0)) up = true; if (up) this.renderer.shadowMap.needsUpdate = true;
  }
  render(live = true) { this.post.uFade.value = this.dip * this.veil;
    const r = this.renderer, c = this.camera; c.updateMatrixWorld(); this.shadows(live);
    PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); FR.setFromProjectionMatrix(PM); const pix = this.err * 2 * Math.tan(c.fov * Math.PI / 360) / this.H * 1e6;
    for (const k in this.systems) { const s = this.systems[k]; s.pre.visible = false; if (!s.mesh.visible) continue; s.W = this.W; s.H = this.H; s.F = c.projectionMatrix.elements[5] * this.H * .5; s.pose(!small); s.mesh.material.userData.proj.value.copy(c.projectionMatrix); s.free ? s.whole(pix, c.position) : s.cull(c.position, FR, pix); }
    this.nf.uN.value = c.near; this.nf.uF.value = c.far; this.mAO.uniforms.uTan.value = Math.tan(c.fov * Math.PI / 360);
    r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, c);
    const pass = (m, t) => { this.quad.material = m; r.setRenderTarget(t); r.render(this.qs, this.qc); };
    pass(this.mAO, this.rA); pass(this.mBr, this.b1);
    const w = this.b1.width, h = this.b1.height;
    for (let i = 0; i < 2; i++) { const k = i ? 2.6 : 1.1; this.mBl.uniforms.tC.value = this.b1.texture; this.mBl.uniforms.uD.value.set(k / w, 0); pass(this.mBl, this.b2); this.mBl.uniforms.tC.value = this.b2.texture; this.mBl.uniforms.uD.value.set(0, k / h); pass(this.mBl, this.b1); }
    pass(this.mF, null);
  }
}

const S4 = new THREE.Vector4(), PM = new THREE.Matrix4(), FR = new THREE.Frustum(), BASE = new URL('data/', document.baseURI).href;
let wk = null, jobs = new Map(), jn = 0; function unpack(name, on) { // in a worker where possible, on the page where not
  if (wk === null) try { wk = new Worker(new URL('./decode.worker.js', import.meta.url), { type: 'module' }); wk.onmessage = ({ data }) => { const j = jobs.get(data.id); if (!j) return; if (data.p) return j.on(data.p); jobs.delete(data.id); data.d ? j.ok(data.d) : decode(BASE, j.name, j.on).then(j.ok, j.no); }; wk.onerror = () => { wk = false; for (const [id, j] of jobs) { jobs.delete(id); decode(BASE, j.name, j.on).then(j.ok, j.no); } }; } catch { wk = false; }
  if (!wk) return decode(BASE, name, on); return new Promise((ok, no) => { const id = ++jn; jobs.set(id, { ok, no, on, name }); wk.postMessage({ id, base: BASE, name }); });
}

export class Part { // one named structure
  constructor(sys, i, m, right) {
    this.sys = sys; this.i = i; this.name = m.n; this.side = m.m ? (right ? 'r' : 'l') : m.s; const k = right ? -1 : 1;
    this.c = V(m.c[0] * k, m.c[1], m.c[2]); this.size = V(...m.b); this.ax = V(m.ax[0] * k, m.ax[1], m.ax[2]); this.act = m.a;
    this.off = V(0, 0, 0); this.vis = 1; this.hi = 0; this.spin = 0; this.tint = [0, 0, 0, 0]; this.rad = this.size.length() / 2; this.lod = 0;
  }
  get label() { return (this.side === 'l' ? 'Left ' : this.side === 'r' ? 'Right ' : '') + (this.side ? this.name[0].toLowerCase() + this.name.slice(1) : this.name); }
}
export class System {
  constructor(name) { this.name = name; this.parts = []; this.dirty = true; this.ver = 0; }
  touch() { this.dirty = true; }
  find(n, side) { return this.parts.find(p => p.name === n && (side === undefined || p.side === side)); }
  all(re) { return this.parts.filter(p => re.test(p.name)); }
  commit() {
    if (!this.dirty) return false; this.dirty = false; this.ver++; const d = this.data; let part = false;
    for (const p of this.parts) { const o = p.i * 16; d[o] = p.off.x; d[o + 1] = p.off.y; d[o + 2] = p.off.z; d[o + 3] = p.vis; d[o + 7] = p.hi; d[o + 11] = p.spin; d[o + 12] = p.tint[0]; d[o + 13] = p.tint[1]; d[o + 14] = p.tint[2]; d[o + 15] = p.tint[3]; if (p.vis > .002 && p.vis < .999) part = true; }
    this.tex.needsUpdate = true; this.part = part; this.shade = null; return true;
  }
  // choose the cheapest shader that can draw the present state
  pose(pre) {
    const u = this.u, cut = u.uCapOn.value > .5, disc = this.part || u.uGhost.value < .999 || u.uPeel.value.w > 0 || u.uHoleA.value.w > 0 || u.uHoleB.value.w > 0 || u.uLens.value.z !== 0, m = this.mats[cut ? 'cut' : disc ? 'disc' : 'fast'];
    this.mesh.material = m; const on = pre && !cut; this.pre.visible = on; m.depthWrite = !(on && disc); if (on) this.pre.material = this.pres[disc ? 1 : 0] ||= makePre(this.mat, disc);
  }
  // one draw list per frame: only structures in view, each at the level of detail its size on screen deserves
  cull(eye, fr, pix) {
    const P = fr.planes, R = this.rng, m = this.mesh, A = m._multiDrawStarts, B = m._multiDrawCounts, slack = this.u.uBe.value ? .02 + U.uHeartShift.value.length() : 0; const q4 = this.u.uLens.value, win = q4.z < 0; let n = 0, end = -1;
    for (const p of this.parts) {
      if (p.vis <= .002) continue; const spin = p.spin !== 0, x = p.c.x + p.off.x, y = p.c.y + p.off.y, z = p.c.z + p.off.z, r = p.rad + slack; let out = false; for (let i = 0; i < 6; i++) { const q = P[i], nn = q.normal; if (nn.x * x + nn.y * y + nn.z * z + q.constant < -r) { out = true; break; } } if (out && !spin) continue;
      if (win) { S4.set(x, y, z, 1).applyMatrix4(PM); const k = 1 / S4.w, d = Math.hypot((S4.x * k * .5 + .5) * this.W - q4.x, (S4.y * k * .5 + .5) * this.H - q4.y); if (d > -q4.z * 1.1 + r * this.F * k) continue; }
      const e = Math.max(.004, Math.hypot(x - eye.x, y - eye.y, z - eye.z) - r) * pix, o = p.i * 9; let L = 0; for (let k = this.lods - 1; k > 0; k--) if (R[o + k * 3 + 2] < (k === p.lod ? 1.15 : 1) * e) { L = k; break; } p.lod = L;
      const s = R[o + L * 3], c = R[o + L * 3 + 1]; if (s === end) B[n - 1] += c; else { A[n] = s * 4; B[n++] = c; } end = s + c;
    }
    m._multiDrawCount = this.pre._multiDrawCount = n;
  }
  // a system that has been moved or scaled as one object: a single level of detail for all of it
  whole(pix, eye) { const m = this.mesh; m.updateMatrixWorld(); this.pre.matrixAutoUpdate = false; this.pre.matrix.copy(m.matrixWorld); this.pre.matrixWorldNeedsUpdate = true; const k = m.scale.x, d = Math.max(.02, V(0, .9, 0).applyMatrix4(m.matrixWorld).distanceTo(eye) - .55 * k); let e = d * pix / k; m._multiDrawCount = this.pre._multiDrawCount = this.lists(m._multiDrawStarts, m._multiDrawCounts, e, .002); }
  lists(starts, counts, min, lim = .5) { let n = 0, end = -1; const R = this.rng; for (const p of this.parts) { if (p.vis <= lim) continue; const o = p.i * 9; let L = 0; for (let k = this.lods - 1; k > 0; k--) if (R[o + k * 3 + 2] < min) { L = k; break; } const s = R[o + L * 3], c = R[o + L * 3 + 1]; if (s === end) counts[n - 1] += c; else { starts[n] = s * 4; counts[n++] = c; } end = s + c; } return n; }
  all() { const m = this.mesh; m._multiDrawCount = this.pre._multiDrawCount = this.lists(m._multiDrawStarts, m._multiDrawCounts, 0); }
  show(v) { this.mesh.visible = v; }
  get u() { return this.mat.userData.u; }
  reset() { for (const p of this.parts) { p.off.set(0, 0, 0); p.vis = 1; p.hi = 0; p.spin = 0; p.tint = [0, 0, 0, 0]; } const u = this.u; u.uPeel.value.w = 0; u.uGhost.value = 1; u.uCapOn.value = 0; u.uHoleB.value.w = 0; u.uHoleA.value.w = 0; u.uLens.value.z = 0; this.mesh.visible = false; this.mesh.castShadow = true; this.dirty = true; }
}
function buildSystem(name, d) {
  const s = new System(name); let k = 0; for (const m of d.meta.parts) { s.parts.push(new Part(s, k++, m, false)); if (m.m) s.parts.push(new Part(s, k++, m, true)); } s.rng = d.rng; s.lods = d.lods;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 4, true));
  g.setAttribute('aData', new THREE.BufferAttribute(d.dat, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(d.pid, 1)); g.setIndex(new THREE.BufferAttribute(d.I, 1));
  const n = s.parts.length; s.data = new Float32Array(n * 16); for (const p of s.parts) { const o = p.i * 16; s.data.set([p.ax.x, p.ax.y, p.ax.z], o + 4); s.data.set([p.c.x, p.c.y, p.c.z], o + 8); }
  s.tex = new THREE.DataTexture(s.data, 4, n, THREE.RGBAFormat, THREE.FloatType); s.tex.needsUpdate = true;
  const beats = /heart/.test(name) ? 1 : 0; s.mat = makeTissue({ parts: s.tex, mode: 'fast', beats }); s.mats = { fast: s.mat, disc: makeTissue({ mode: 'disc', share: s.mat }), cut: makeTissue({ mode: 'cut', share: s.mat }) }; s.pres = [];
  // drawn as one batch of index ranges (the renderer's own multi-draw path, without its per-object matrices)
  const batch = (mat) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.isBatchedMesh = true; m._multiDrawInstances = m._matricesTexture = m._indirectTexture = m._colorsTexture = m.colorTexture = null; m._multiDrawCount = 0; return m; };
  s.mesh = batch(s.mat); s.mesh.castShadow = s.mesh.receiveShadow = true; s.mesh.customDepthMaterial = makeDepth(s.mat); s.mesh.userData.sys = s; s.mesh._multiDrawStarts = new Int32Array(n); s.mesh._multiDrawCounts = new Int32Array(n);
  s.pre = batch(s.pres[0] = makePre(s.mat, false)); s.pre.renderOrder = -500; s.pre._multiDrawStarts = s.mesh._multiDrawStarts; s.pre._multiDrawCounts = s.mesh._multiDrawCounts; s.pre.visible = false;
  const S = new Int32Array(n), C = new Int32Array(n), keep = {}; s.mesh.onBeforeShadow = () => { const m = s.mesh; keep.s = m._multiDrawStarts; keep.c = m._multiDrawCounts; keep.n = m._multiDrawCount; m._multiDrawStarts = S; m._multiDrawCounts = C; m._multiDrawCount = s.lists(S, C, 900); }; s.mesh.onAfterShadow = () => { const m = s.mesh; m._multiDrawStarts = keep.s; m._multiDrawCounts = keep.c; m._multiDrawCount = keep.n; };
  return s;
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
