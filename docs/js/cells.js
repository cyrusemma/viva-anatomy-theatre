// Life at cell scale: translucent cells, swimming sperm (moved entirely on the graphics card) and glass-like organs.
import * as THREE from 'three';
import { U, BEAT } from './tissue.js';
import { V } from './engine.js';
const col = c => new THREE.Color(c);
const NZ = `uniform sampler2D uD2; float nz(vec3 p,vec3 n){ vec3 w=abs(n)+.001; w/=w.x+w.y+w.z; return w.x*texture2D(uD2,p.zy).b+w.y*texture2D(uD2,p.xz).b+w.z*texture2D(uD2,p.xy).b; }`;
const LIT = `
vec3 lit(vec3 a,vec3 b,vec3 n,vec3 v,float f,float s){ vec3 L=normalize(vec3(-.35,.75,.62)); float d=dot(n,L),w=clamp((d+.55)/1.55,0.,1.); vec3 h=normalize(L+v); float sp=pow(max(dot(n,h),0.),70.)*s; float back=pow(clamp(dot(n,normalize(vec3(.7,-.2,-.75))),0.,1.),2.);
  return a*(.16+.95*w*w)+b*(f*.95+back*.55)+vec3(1.,.96,.9)*sp; }`;
// a: body colour, b: rim colour, al: opacity at centre and at edge
export function cellMat(o) {
  const u = { uD2: U.uD2, uTime: U.uTime, uA: { value: col(o.a) }, uB: { value: col(o.b) }, uAl: { value: new THREE.Vector2(...(o.al || [1, 1])) }, uPow: { value: o.pow ?? 2.2 }, uNs: { value: o.ns ?? 3 }, uNa: { value: o.na ?? .25 }, uSp: { value: o.sp ?? .8 }, uOp: { value: 1 }, uWv: { value: new THREE.Vector4(0, 0, 0, -1) }, uWc: { value: col(o.wave || '#ffd23f') }, uWob: { value: o.wob ?? 0 }, uGlow: { value: o.glow ?? 0 }, uFz: { value: o.far ?? 0 } };
  const solid = !o.al; const m = new THREE.ShaderMaterial({ uniforms: u, transparent: !solid, depthWrite: o.dw ?? solid, side: o.side ?? THREE.FrontSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `varying vec3 vN,vV,vP; varying vec3 vC; uniform float uTime,uWob;
#ifdef BEATS
uniform float uBe;
#endif
void main(){ vec3 p=position,n=normal; vC=vec3(1.); float id=0.;
#ifdef USE_INSTANCING_COLOR
  vC=instanceColor;
#endif
#ifdef USE_INSTANCING
  id=float(gl_InstanceID);
#endif
  if(uWob>0.) p+=n*uWob*(sin(p.x*9.+uTime*1.7+id)+sin(p.y*11.-uTime*1.3+id*2.)+sin(p.z*8.+uTime*1.1))*.33;
  vP=p+id*.37; vec4 w=vec4(p,1.);
#ifdef USE_INSTANCING
  w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
#endif
  vec4 mv=modelViewMatrix*w; vN=normalMatrix*n; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN,vV,vP; varying vec3 vC; uniform vec3 uA,uB,uWc; uniform vec2 uAl; uniform float uPow,uNs,uNa,uSp,uOp,uGlow; uniform vec4 uWv; ${NZ} ${LIT}
void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 v=normalize(vV); float f=pow(1.-clamp(dot(n,v),0.,1.),uPow); float t=nz(vP*uNs,normalize(vP+n*.01))-.5,t2=nz(vP*uNs*3.7,normalize(vP+n*.01))-.5; vec3 a=uA*vC*(1.+(t+t2*.6)*uNa*2.);
  vec3 c=lit(a,uB*vC,n,v,f,uSp)+a*uGlow; float al=mix(uAl.x,uAl.y,f);
  if(uWv.w>=0.){ float d=distance(vP,uWv.xyz),e=d-uWv.w+t*.12; float b=exp(-e*e*90.)+smoothstep(0.,-.5,e)*.22*exp(e*.6); c+=uWc*b*1.7; al=min(1.,al+b*.5); }
  gl_FragColor=vec4(c,al*uOp); }` });
  m.userData.u = u; return m;
}
export const ball = (r = 1, n = 40) => new THREE.SphereGeometry(r, n, Math.round(n * .7));
export const mesh = (g, m, order = 0) => { const x = new THREE.Mesh(g, m); x.renderOrder = order; x.frustumCulled = false; return x; };
export const many = (g, m, n, order = 0) => { const x = new THREE.InstancedMesh(g, m, n); x.renderOrder = order; x.frustumCulled = false; return x; };

// ---- organs as glass: named parts of a system redrawn with a see-through rim-lit surface
export function glass(sys, re, o = {}) {
  const src = sys.mesh.geometry, I = src.index.array, R = sys.rng, list = sys.parts.filter(p => re.test(p.name) && (!o.side || !p.side || p.side === o.side)); const n = list.reduce((s, p) => s + R[p.i * 9 + (o.lod ?? 1) * 3 + 1], 0), ix = new Uint32Array(n); let q = 0; for (const p of list) { const a = p.i * 9 + (o.lod ?? 1) * 3; ix.set(I.subarray(R[a], R[a] + R[a + 1]), q); q += R[a + 1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); g.setIndex(new THREE.BufferAttribute(ix, 1)); const m = cellMat({ a: '#ff8f86', b: '#ffb9a8', al: [.05, .75], pow: 1.7, ns: 14, na: .3, sp: .5, side: THREE.DoubleSide, ...o }); return mesh(g, m, o.order ?? 5);
}

// ---- sperm: 1 unit = 1 micrometre, heading +Z. aS = distance behind the head, aK = 0 cap, 1 head, 2 middle piece, 3 tail
export function spermGeo(hq = false) {
  const P = [], N = [], S = [], K = [], I = []; const add = (p, n, s, k) => (P.push(...p), N.push(...n), S.push(s), K.push(k), P.length / 3 - 1);
  const a = hq ? 26 : 9, b = hq ? 22 : 7; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = Math.PI * j / b, f = 2 * Math.PI * i / a, z = Math.cos(t), r = Math.sin(t), w = 1 - .16 * z; const x = r * Math.cos(f), y = r * Math.sin(f); add([x * 1.55 * w, y * .85 * w, z * 2.5], [x / 1.55, y / .85, z / 2.5 + .1 * r], 0, z > .05 ? 0 : 1); }
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = j * (a + 1) + i; I.push(q, q + a + 1, q + 1, q + 1, q + a + 1, q + a + 2); }
  const seg = hq ? 90 : 20, m = hq ? 10 : 3, L = 50, base = P.length / 3; for (let j = 0; j <= seg; j++) { const s = L * (j / seg), r = s < 5 ? .62 : s < 45 ? .62 - .34 * Math.min(1, (s - 5) / 8) : .28 * Math.max(.1, 1 - (s - 45) / 5 * .8), rr = hq ? r : r * 1.35; for (let i = 0; i <= m; i++) { const f = 2 * Math.PI * i / m, x = Math.cos(f), y = Math.sin(f); add([x * rr, y * rr, -2.3 - s], [x, y, 0], s + .01, s < 5 ? 2 : 3); } }
  for (let j = 0; j < seg; j++) for (let i = 0; i < m; i++) { const q = base + j * (m + 1) + i; I.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N.map((v, i) => v), 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
}
const SV = `attribute float aS,aK; varying vec3 vN,vV; varying float vK,vS,vO; uniform float uTime,uAmp,uHz,uCap;
vec3 beatTail(vec3 p,float ph,float hy){ float s=aS,A=uAmp*(1.+hy*1.3)*pow(s/50.,.85)*5.5,w=6.2832*uHz*(1.-.3*hy)*uTime+ph; float k=.155*(1.-.25*hy); p.x+=A*(sin(k*s-w)+hy*.5*(s/50.)); p.y+=A*.32*cos(k*s-w); if(aS<=0.){ float a=.10*uAmp*sin(w+.6); p.x+=p.z*a; } return p; }`;
const SF = `varying vec3 vN,vV; varying float vK,vS,vO; uniform vec3 uC0,uC1,uC2,uC3; uniform float uOp,uCap,uGlow; ${LIT}
void main(){ if(vO<.01) discard; vec3 n=normalize(vN),v=normalize(vV); float f=pow(1.-abs(dot(n,v)),2.); vec3 a=vK<.5?mix(uC1,uC0,uCap):vK<1.5?uC1:vK<2.5?uC2:uC3; vec3 c=lit(a,mix(a,vec3(1.),.5),n,v,f,.7)+a*uGlow; float al=(vK>2.5?mix(1.,.35,vS/50.):1.)*uOp*vO; gl_FragColor=vec4(c,al); }`;
const pal = o => ({ uTime: U.uTime, uAmp: { value: 1 }, uHz: { value: 3.2 }, uCap: { value: 1 }, uOp: { value: 1 }, uGlow: { value: o.glow ?? .25 }, uC0: { value: col(o.c0 || '#ff6b4a') }, uC1: { value: col(o.c1 || '#8fd0ff') }, uC2: { value: col(o.c2 || '#ffd23f') }, uC3: { value: col(o.c3 || '#e8f1ff') } });
export function oneSperm(o = {}) { const u = pal(o), m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, vertexShader: `${SV} uniform float uHy; void main(){ vK=aK; vS=aS; vO=1.; vec3 p=beatTail(position,0.,uHy); vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`, fragmentShader: SF }); u.uHy = { value: 0 }; const x = mesh(spermGeo(true), m, 6); x.u = u; return x; }

// A crowd following a path. Everything is a function of progress, so the timeline can be dragged both ways.
export function pathTex(pts, surv, n = 128) { // pts [x,y,z,r]; surv [[u, fraction still swimming], ...]
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])), false, 'centripetal'), L = c.getLengths(400), tot = L[400], d = new Float32Array(n * 8), p = V(), t = V(), at = pts.map((_, i) => { const u = i / (pts.length - 1); return L[Math.round(u * 400)] / tot; });
  for (let i = 0; i < n; i++) { const u = i / (n - 1); c.getPointAt(u, p); c.getTangentAt(u, t); let k = 0; while (k < at.length - 2 && at[k + 1] < u) k++; const f = Math.min(1, Math.max(0, (u - at[k]) / Math.max(1e-6, at[k + 1] - at[k]))); let s = 0; while (s < surv.length - 2 && surv[s + 1][0] < u) s++; const g = Math.min(1, Math.max(0, (u - surv[s][0]) / Math.max(1e-6, surv[s + 1][0] - surv[s][0]))); d.set([p.x, p.y, p.z, pts[k][3] * (1 - f) + pts[k + 1][3] * f], i * 4); d.set([t.x, t.y, t.z, surv[s][1] * (1 - g) + surv[s + 1][1] * g], (n + i) * 4); }
  const x = new THREE.DataTexture(d, n, 2, THREE.RGBAFormat, THREE.FloatType); x.needsUpdate = true; x.curve = c; x.total = tot; return x;
}
const inst = (n, seed = 1) => { const g = spermGeo(false), G = new THREE.InstancedBufferGeometry(); G.index = g.index; for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); const a = new Float32Array(n * 4); let s = seed * 9301 + 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n * 4; i++) a[i] = r(); G.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); G.instanceCount = n; return G; };
export function pathSwarm(tex, n, scale, o = {}) {
  const u = { ...pal(o), uP: { value: tex }, uT: { value: 0 }, uSc: { value: scale }, uSpread: { value: o.spread ?? .8 }, uLag: { value: o.lag ?? .55 }, uLoop: { value: o.loop ? 1 : 0 }, uLive: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, vertexShader: `${SV} attribute vec4 iR; uniform sampler2D uP; uniform float uT,uSc,uSpread,uLag,uLoop,uLive;
vec4 row(float x,float r){ float f=clamp(x,0.,1.)*127.; int i=int(f); return mix(texelFetch(uP,ivec2(i,int(r)),0),texelFetch(uP,ivec2(min(127,i+1),int(r)),0),fract(f)); }
void main(){ float sp=mix(1.-uLag,1.,iR.x*iR.x*.6+iR.x*.4), x=uLoop>.5?fract(iR.y+uT*sp):uT*sp-iR.y*.16*(1.-uT*.5); vec4 a=row(x,0.),b=row(x,1.); vec3 t=normalize(b.xyz),q=normalize(cross(t,abs(t.y)<.9?vec3(0,1,0):vec3(1,0,0))),w=cross(q,t);
  float ang=iR.z*6.2832+sin(uTime*.6+iR.w*20.)*.8, rad=a.w*uSpread*sqrt(iR.w)*(.8+.2*sin(uTime*.9+iR.x*30.)); vec3 c=a.xyz+(q*cos(ang)+w*sin(ang))*rad;
  float alive=smoothstep(0.,.02,x)*clamp((b.w*uLive-fract(iR.x*7.13+iR.y*3.7+iR.z))/.004+1.,0.,1.)*(uLoop>.5?smoothstep(1.,.96,x):1.); vO=alive; vec3 h=normalize(t+(q*sin(uTime*1.3+iR.x*50.)+w*cos(uTime*1.1+iR.y*50.))*.32); vec3 sx=normalize(cross(vec3(.1,1.,.2),h)),sy=cross(h,sx); float ro=iR.y*6.28+uTime*(1.+iR.x); vec3 rx=sx*cos(ro)+sy*sin(ro),ry=cross(h,rx);
  vK=aK; vS=aS; vec3 p=beatTail(position,iR.z*40.,0.)*uSc*(.35+.65*alive); vec4 mv=modelViewMatrix*vec4(c+rx*p.x+ry*p.y+h*p.z,1.); vN=normalMatrix*(rx*normal.x+ry*normal.y+h*normal.z); vV=-mv.xyz; gl_Position=alive<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv; }`, fragmentShader: SF });
  const x = mesh(inst(n, o.seed), m, o.order ?? 6); x.u = u; return x;
}
// A crowd closing in on a sphere (the egg) and working its way through what surrounds it.
export function eggSwarm(n, scale, o = {}) {
  const u = { ...pal(o), uT: { value: 0 }, uSc: { value: scale }, uR: { value: new THREE.Vector4(2.2, .60, .315, 0) }, uHy: { value: 0 }, uKeep: { value: 1 }, uSkip: { value: new THREE.Vector4(0, 0, 1, -2) } }; // far, cloud edge, zona surface
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, vertexShader: `${SV} attribute vec4 iR; uniform float uT,uSc,uHy,uKeep; uniform vec4 uR,uSkip;
void main(){ float z=iR.x*2.-1.,f=iR.y*6.2832; vec3 d=vec3(sqrt(1.-z*z)*cos(f),z,sqrt(1.-z*z)*sin(f)); d=normalize(d+vec3(.9,.25,.35)*(1.-smoothstep(0.,1.,uT))*.9);
  float st=iR.z*.45,k=clamp((uT-st)/.55,0.,1.),lim=mix(uR.y,uR.z,step(iR.w,.45)); float r=mix(uR.x*(1.+iR.w),lim+.004+scaleHead()*uSc,1.-pow(1.-k,2.2));
  vec3 tq=normalize(cross(d,vec3(.3,1.,.1))),tw=cross(d,tq); float wa=(1.-k)*.35+.05*smoothstep(uR.z+.05,uR.y,r); d=normalize(d+tq*sin(uTime*.8+iR.x*40.)*wa+tw*cos(uTime*.7+iR.y*40.)*wa);
  float gone=1.-uKeep; r+=gone*gone*(1.2+iR.w); vO=smoothstep(uR.x*2.1,uR.x*1.4,r)*(1.-gone)*step(uSkip.w,-dot(d,uSkip.xyz)+.0); vec3 h=normalize(-d+(tq*sin(uTime*2.+iR.z*50.)+tw*cos(uTime*1.7+iR.w*50.))*mix(.10,.35,1.-k)); if(gone>.02) h=normalize(mix(h,d,smoothstep(0.,.3,gone)));
  vec3 rx=normalize(cross(vec3(.1,1.,.2),h)),ry=cross(h,rx); float ro=iR.y*6.+uTime*1.5*(1.-k*.7); vec3 qx=rx*cos(ro)+ry*sin(ro),qy=cross(h,qx); vK=aK; vS=aS; vec3 p=beatTail(position,iR.z*40.,uHy)*uSc; vec4 mv=modelViewMatrix*vec4(d*r+qx*p.x+qy*p.y+h*p.z,1.); vN=normalMatrix*(qx*normal.x+qy*normal.y+h*normal.z); vV=-mv.xyz; vO*=smoothstep(.12,.42,-mv.z); gl_Position=projectionMatrix*mv; }`.replace('scaleHead()', '2.5'), fragmentShader: SF });
  const x = mesh(inst(n, o.seed), m, o.order ?? 6); x.u = u; return x;
}
export function fib(n) { return [...Array(n)].map((_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); }); }
export function rand(seed) { let s = seed * 7919 + 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
