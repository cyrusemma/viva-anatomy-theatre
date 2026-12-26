// Tissue shading. Every anatomical mesh shares this one physical material, patched so that:
//  - each named structure can move, fade, glow or be tinted on its own (driven by a small data texture)
//  - each tissue type has its own colour, wetness and procedural surface (muscle fibre, fat lobules, capillaries, bone)
//  - solids can be sliced by a plane and still look solid
//  - the heart can beat, and everything attached to it moves with it
import * as THREE from 'three';

// One row per tissue: main colour, second colour, roughness, wetness, relief, pattern (fibre, fat, capillary, grain), pattern scale
const TIS = [
  [0, 0, .68, .02, .5, [0, 0, .05, 1], 30], // skin takes its colour from uSkin
  [0x86332a, 0x471613, .46, .5, 1., [1, 0, .12, 0], 22],
  [0xe9dfcd, 0xb9a58c, .36, .45, .55, [1, 0, .03, 0], 30],
  [0xe6d6b6, 0xa98d63, .62, .12, .45, [0, 0, .03, 1], 15],
  [0xd6dfe0, 0xa9b9bd, .28, .6, .12, [0, 0, .02, 1], 12],
  [0xa8332a, 0x6b1613, .36, .7, .22, [.5, 0, .2, 0], 34],
  [0x525a80, 0x2c3150, .34, .7, .2, [.4, 0, .2, 0], 34],
  [0xe8cf7c, 0xa88438, .42, .4, .35, [1, 0, .12, 0], 44],
  [0xd3a295, 0x9c5f58, .34, .7, .16, [0, 0, 1, .2], 13],
  [0xefe4d3, 0xc7ae96, .42, .45, .25, [.7, 0, .25, 0], 20],
  [0xd28d86, 0x80494a, .45, .55, .5, [0, 1, .35, 0], 13],
  [0x7c2a1c, 0x48120d, .24, .85, .12, [0, .25, .1, .3], 20],
  [0xd99383, 0xa9554b, .28, .85, .2, [.25, 0, 1, 0], 14],
  [0xd6a273, 0x9b6741, .42, .5, .7, [0, 1, .3, 0], 30],
  [0xe6c98a, 0xb98a45, .32, .7, 1., [0, 1, .22, 0], 11],
  [0x8c3a2f, 0x511a16, .36, .7, .4, [.8, 0, .55, 0], 16],
  [0x7e2a26, 0x4a1012, .26, .85, .14, [0, .3, .25, .2], 16],
  [0xf4eddc, 0xd8c8a4, .18, .8, .08, [0, 0, 0, 1], 12],
  [0xc8b27a, 0x8d7a45, .42, .5, .5, [0, 1, .2, 0], 40],
  [0xf2efe8, 0xd9b9ac, .12, 1., .05, [0, 0, .6, 0], 60],
  [0x3b2416, 0x100a08, .1, 1., .2, [1, 0, 0, 0], 60],
  [0xd9c3b4, 0xa98677, .3, .75, .25, [.5, 0, .8, 0], 14],
  [0x55702f, 0x2f4118, .22, .9, .15, [0, .2, .4, 0], 20],
  [0x6d6486, 0x3d3752, .32, .7, .2, [.4, 0, .2, 0], 34],
  [0xb1554a, 0x74302a, .32, .7, .2, [.4, 0, .2, 0], 34],
  [0x8fc7d8, 0x5f9db4, .1, 1., .05, [0, 0, 0, 0], 10],
  [0x8a0d0a, 0x3e0403, .12, 1., .3, [0, .6, 0, 0], 18], // blood, clot
  [0xa8473a, 0x5c1a14, .4, .6, 1., [0, .4, 0, 1], 26], // red marrow
  [0xc9635a, 0x8c2f2a, .4, .6, .5, [0, 0, .5, .8], 24], // dermis
  [0xc9493a, 0x7d1a15, .26, .9, .3, [.2, 0, 1, 0], 14], // inflamed bowel
  [0xd18a80, 0x9a4a46, .36, .7, .35, [.5, 0, .6, .1], 14], // muscle of the uterus
  [0xc9483f, 0x861f1e, .26, .95, .35, [0, .5, .8, 0], 22], // lining of the uterus
  [0xe0918a, 0xb35752, .3, .85, .25, [.4, 0, .9, 0], 20], // uterine tube
  [0xead8cd, 0xc2a196, .34, .7, .3, [0, .2, .35, .7], 26], // ovary
  [0xe39a86, 0xc0604f, .40, .5, .16, [0, 0, .7, .5], 11], // fetal skin
  [0x96302f, 0x521218, .3, .85, .5, [0, 1, .5, 0], 10], // placenta, maternal side
  [0xb98295, 0x6c3a55, .2, 1, .15, [.2, 0, .9, 0], 10], // placenta, fetal side
  [0xe8d9d6, 0xb9a0b4, .18, 1, .08, [.2, 0, .5, 0], 14], // umbilical cord
];
const tisTex = () => { const d = new Float32Array(TIS.length * 16), c = (h, k) => (((h >> k) & 255) / 255) ** 2.2; TIS.forEach(([a, b, r, w, u, p, s], i) => d.set([c(a, 16), c(a, 8), c(a, 0), r, c(b, 16), c(b, 8), c(b, 0), w, ...p, u, s, 0, 0], i * 16)); const t = new THREE.DataTexture(d, 4, TIS.length, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

export const U = {               // uniforms shared by every tissue material
  uTime: { value: 0 },
  uD1: { value: null }, uD2: { value: null },
  uSkin: { value: new THREE.Color('#7a4e38') },
  uBeat: { value: new THREE.Vector4(0, 0, 0, 0) },       // ventricular squeeze, atrial squeeze, on, fibrillation
  uHBase: { value: new THREE.Vector3(.012, 1.298, .020) },
  uHApex: { value: new THREE.Vector3(.070, 1.247, .072) },
  uWet: { value: 1 }, uTis: { value: tisTex() }, uDet: { value: 2 },
  uIsch: { value: new THREE.Vector4(0, 0, 0, 0) },       // LAD, circumflex, RCA territory pallor, bypass-flushed
  uHeartShift: { value: new THREE.Vector3() },
};

const NOISE = `
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

// Beating field: a smooth function of position, so chambers, coronaries and valves stay attached to each other.
export const BEAT = `
uniform vec4 uBeat; uniform vec3 uHBase,uHApex,uHeartShift; uniform float uTime;
vec3 beat(vec3 p){
  if(uBeat.z<.001) return p;
  vec3 ax=uHApex-uHBase; float L=length(ax); ax/=L;
  vec3 d=p-uHBase; float t=dot(d,ax)/L; vec3 rad=d-ax*dot(d,ax); float r=length(rad);
  float near=1.-smoothstep(.062,.092,length(p-mix(uHBase,uHApex,.35)));
  float v=smoothstep(-.12,.45,t)*near, a=(1.-smoothstep(-.25,.12,t))*near;
  float fib=uBeat.w*near*.0011;
  vec3 q=p;
  float k=1.-.17*uBeat.x*v; float ang=.20*uBeat.x*v*t;
  vec3 rr=rad*k; rr=rr*cos(ang)+cross(ax,rr)*sin(ang);
  q=mix(q,uHBase+ax*dot(d,ax)*(1.-.05*uBeat.x)+rr,step(.0001,v));
  q+=ax*.0075*uBeat.x*near*(1.-smoothstep(.2,1.,t));       // valve plane descends in systole
  q-=rad*.13*uBeat.y*a;
  q+=fib*vec3(sin(p.y*520.+uTime*31.),sin(p.x*610.+uTime*37.),sin(p.z*560.-uTime*29.));
  return q+uHeartShift*near;
}`;

const VPARS = `
attribute vec4 aData; attribute float aPart; uniform float uBe;
#ifdef REST
attribute vec3 aRest;
#endif
uniform sampler2D uParts;
varying vec3 vObj; varying vec3 vPos; varying vec4 vD; flat varying int vT; flat varying vec3 vAxis; flat varying vec4 vTint; varying vec2 vPV; flat varying vec3 vCen; flat varying float vPid;
${BEAT}
`;
const VMAIN = `
{ int row=int(aPart+.5);
  vec4 t0=texelFetch(uParts,ivec2(0,row),0),t1=texelFetch(uParts,ivec2(1,row),0),t2=texelFetch(uParts,ivec2(2,row),0),t3=texelFetch(uParts,ivec2(3,row),0);
  vObj=position;
#ifdef REST
 vObj=aRest;
#endif
 vD=vec4(aData.x/255.,aData.z/255.,aData.w/255.,0.); vT=int(aData.y+.5); vAxis=t1.xyz; vTint=t3; vPV=vec2(t0.w,t1.w); vCen=t2.xyz; vPid=float(row);
  if(uBe>0.) transformed=mix(transformed,beat(transformed),uBe);
  if(t2.w!=0.){ vec3 c=transformed-t2.xyz; float a=t2.w; c.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*c.xz; transformed=c+t2.xyz; }
  transformed+=t0.xyz; vPos=transformed; }
`;

const FPARS = `
uniform sampler2D uD1,uD2; uniform vec3 uSkin; uniform float uWet,uTimeF; uniform vec4 uIsch;
uniform vec4 uPeel; uniform vec3 uPeelC; uniform float uGhost,uCapOn; uniform vec4 uCut; uniform vec4 uHoleA,uHoleB; uniform vec3 uHoleC; uniform mat3 uHoleM; uniform float uBump,uXray,uDet; uniform vec4 uLens;
uniform vec3 uHBaseF,uHApexF;
varying vec3 vObj; varying vec3 vPos; varying vec4 vD; flat varying int vT; flat varying vec3 vAxis; flat varying vec4 vTint; varying vec2 vPV; flat varying vec3 vCen; flat varying float vPid;
${NOISE}
vec3 hx(int c){return pow(vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.,vec3(2.2));}
struct Tis{vec3 a;vec3 b;float rough;float coat;float bump;vec4 pat;float scale;};
uniform highp sampler2D uTis;
Tis tis(int t){ vec4 a=texelFetch(uTis,ivec2(0,t),0),b=texelFetch(uTis,ivec2(1,t),0),p=texelFetch(uTis,ivec2(2,t),0),q=texelFetch(uTis,ivec2(3,t),0); return Tis(t==0?uSkin:a.rgb,t==0?uSkin*vec3(.72,.62,.6):b.rgb,a.w,b.w,q.x,p,q.y); }
mat3 fframe(vec3 a){ vec3 u=abs(a.z)<.8?vec3(0,0,1):vec3(1,0,0); vec3 b=normalize(cross(u,a)); return mat3(b,a,cross(b,a)); }
vec4 tri(vec3 p,vec3 n){  // fibre, fat, capillary, bone/skin
  vec3 w=max(pow(abs(n),vec3(4.))-.05,0.); w/=w.x+w.y+w.z+1e-5; vec4 r=vec4(0);
  if(w.x>.0){vec2 u=vec2(p.z,p.y);r+=w.x*vec4(texture2D(uD1,u).rgb,texture2D(uD2,u).r);}
  if(w.z>.0){vec2 u=vec2(p.x,p.y);r+=w.z*vec4(texture2D(uD1,u).rgb,texture2D(uD2,u).r);}
  if(w.y>.0){vec2 u=vec2(p.x,p.z);vec3 d=texture2D(uD1,u*1.7).rgb;r+=w.y*vec4(d.g*.8,d.g,d.b,texture2D(uD2,u).r);}
  return r;
}
float fbm3(vec3 p,vec3 n){ vec3 w=abs(n);w/=w.x+w.y+w.z+1e-5; return w.x*texture2D(uD2,p.zy).b+w.y*texture2D(uD2,p.xz).b+w.z*texture2D(uD2,p.xy).b; }
bool gCap=false; vec3 gP; vec3 gN; float gH; vec2 gD=vec2(0.); float gRough; float gCoat; float gGlow=0.;
`;

const FCLIP = `
  gP=vObj; vec3 wn=normalize(vNormalW);
  #ifdef DISC
  if(uLens.z>0.){ vec2 q=(gl_FragCoord.xy-uLens.xy)*vec2(1.,1.); float r=length(q)/uLens.z; r+=(fbm3(vObj*5.,wn)-.5)*.10; if(r<uLens.w) discard; gGlow=1.-smoothstep(uLens.w,uLens.w+.035,r); }
  if(uLens.z<0.&&length(gl_FragCoord.xy-uLens.xy)>-uLens.z*1.09) discard;
  if(vPV.x<.999){ if(vPV.x<=ign(gl_FragCoord.xy+vTint.w*17.)) discard; }
  if(uGhost<.999){ if(uGhost<=ign(gl_FragCoord.xy)) discard; }
  if(uPeel.w>0.){ // sweeping reveal: xyz direction, w progress distance
    float f=dot(vObj-uPeelC,uPeel.xyz); float n=fbm3(vObj*3.,wn)*.10+fbm3(vObj*11.,wn)*.03;
    float e=uPeel.w-f-n; if(e>0.) discard; gGlow=smoothstep(-.012,0.,e); }
  if(uHoleB.w>0.||uHoleA.w>0.){ vec3 h=uHoleM*(vObj-uHoleC); vec2 q=abs(h.xy)/uHoleA.xy; float s=pow(pow(q.x,uHoleA.z)+pow(q.y,uHoleA.z),1./uHoleA.z);
    if(uHoleA.w>0.&&s>uHoleA.w) discard;
    if(uHoleB.w>0.&&s<1.&&h.z>uHoleB.x&&h.z<uHoleB.y) discard; }
  #endif
  #ifdef CUT
  if(uCapOn>.5){ float sd=dot(vPos,uCut.xyz)-uCut.w; if(sd>0.) discard;
    if(!gl_FrontFacing){ vec3 dir=normalize(vPos-cameraPosition); float den=dot(dir,uCut.xyz);
      if(den<-.001){ float tt=(uCut.w-dot(cameraPosition,uCut.xyz))/den; vec3 h=cameraPosition+dir*tt; gCap=true; gP=h; wn=uCut.xyz;
        float pri=(vT==2||vT==4)?.0012:vT==15?0.:.0007; vec4 cp=projectionMatrixF*viewMatrix*vec4(h-dir*(pri+vPid*.000008),1.); gl_FragDepth=cp.z/cp.w*.5+.5; } else gl_FragDepth=gl_FragCoord.z; } else gl_FragDepth=gl_FragCoord.z;
  } else gl_FragDepth=gl_FragCoord.z;
  #endif
  if(!gl_FrontFacing&&!gCap) wn=-wn;
  gN=wn;
  Tis T=tis(vT); Tis W=tis(vT==3||vT==17?4:2);
  mat3 F=fframe(normalize(vAxis)); vec3 fp=vec3(dot(gP,F[0]),dot(gP,F[1]),dot(gP,F[2])),fn=vec3(dot(wn,F[0]),dot(wn,F[1]),dot(wn,F[2]));
  float ww=smoothstep(.25,.75,vD.y+(texture2D(uD1,vec2(dot(fp.xz,vec2(1.)),fp.y)*14.).r-.5)*.5);
  vec4 d=tri(fp*T.scale,fn), d2=uDet>.5?tri(fp*T.scale*.31+.37,fn):d; float big=fbm3(gP*7.,wn);
  float bt=(vT==3||vT==17)?texture2D(uD2,fp.xy*T.scale+fp.zy*T.scale).g:d.w;
  vec4 pat=mix(T.pat,W.pat,ww); float bump=mix(T.bump,W.bump,ww);
  float h=dot(vec4(d.x*.65+d2.x*.5,d.y,-d.z*.0,bt),vec4(pat.x,pat.y,0.,pat.w))/max(.5,pat.x+pat.y+pat.w);
  float fpx=length(fwidth(gP))*T.scale*1024.; float ff=1.-smoothstep(1.2,7.,fpx); vec4 hp=pat; float hs=T.scale; float amp=bump*mix(.1,1.,ff)/T.scale*.05;
  float mixv=clamp(1.-h*1.05+(big-.5)*.5,0.,1.);
  vec3 col=mix(mix(T.a,T.b,mixv*.85),mix(W.a,W.b,mixv*.6),ww);
  float cap=smoothstep(.25,.7,max(d.z,d2.z*.9))*pat.z;
  vec3 capc=vT==0?uSkin*vec3(.8,.55,.55):hx(0x6d0f12);
  col=mix(col,capc,cap*.55);
  if(vT==8){ col=mix(col,hx(0xc98f86),.25*big); }
  if(vT==10){ col=mix(col,hx(0x3b2a2c),smoothstep(.62,.9,big)*.35*smoothstep(.6,.2,d.y)); }
  if(vT==15){ // epicardial fat follows the atrioventricular groove and the great vessels
    vec3 ax=normalize(uHApexF-uHBaseF); float tt=dot(vObj-uHBaseF,ax); float g=vD.z*1.15;
    float fm=smoothstep(.42,.70,g*(.62+.7*big)*(gCap?0.:1.)); vec4 fd=tri(fp*13.,fn);
    col=mix(col,mix(hx(0xe3c27c),hx(0xa97a3a),1.-fd.y),fm*.9); hp=mix(hp,vec4(0,1,0,0),fm); amp=mix(amp,.0032,fm); if(fm>.5) hs=13.;
  }
  if(vT==15&&dot(uIsch.xyz,vec3(1.))>.001){ // territory of a blocked coronary artery
    const vec3 A=vec3(.623,-.548,.559); vec3 q=vObj-vec3(.012,1.298,.020); float al=dot(q,A)/.093; vec3 r=normalize(q-A*dot(q,A)+1e-5);
    float ed=(big-.5)*.5; float ap=smoothstep(.72,1.02,al+ed*.4);
    float l=max(smoothstep(.15,.55,max(dot(r,vec3(.2,.8,.57)),dot(r,normalize(vec3(-.25,.42,.87)))-.25)+ed),ap)*smoothstep(.22,.42,al);
    float x=smoothstep(.45,.8,dot(r,vec3(.76,.243,-.608))+ed)*(1.-l)*smoothstep(.05,.2,al), y=smoothstep(.25,.6,max(dot(r,vec3(-.2,-.8,-.57)),dot(r,vec3(-.76,-.62,.2)))+ed)*(1.-l*.8);
    float isc=clamp(l*uIsch.x+x*uIsch.y+y*uIsch.z,0.,1.); col=mix(col,mix(hx(0xb49a96),hx(0x6d5a6e),.25+.75*mixv),isc*.86); }
  if(gCap){ // cut surface
    vec3 dk=(vT==3)?mix(hx(0xb5473a),hx(0xe6d6b6),smoothstep(.35,.7,d.y)):vT==8?mix(hx(0xc79688),hx(0xe9dccb),.35):mix(T.a*1.15,T.b*1.2,mixv*.6);
    if(vT==15) dk=mix(hx(0x8a3228),hx(0x5a1c18),mixv*.7); col=dk; amp*=.25; }
  if(ff>.02&&uDet>1.5){ vec3 px=dFdx(gP),py=dFdy(gP); float dn=max(.5,hp.x+hp.y+hp.w); vec4 hw=vec4(hp.x,hp.y,hp.z*.35,hp.w)/dn;
    vec3 fx=vec3(dot(px,F[0]),dot(px,F[1]),dot(px,F[2])),fy=vec3(dot(py,F[0]),dot(py,F[1]),dot(py,F[2]));
    vec4 b0=hs==T.scale?d:tri(fp*hs,fn); float h0=dot(b0,hw),h1=dot(tri((fp+fx)*hs,fn),hw),h2=dot(tri((fp+fy)*hs,fn),hw); gD=vec2(h1-h0,h2-h0)*amp; }
  else { float h0=dot(d,vec4(hp.x,hp.y,hp.z*.35,hp.w))/max(.5,hp.x+hp.y+hp.w); gD=vec2(dFdx(h0),dFdy(h0))*amp*.8; }
  if(vTint.w>0.) col=mix(col,vTint.rgb*(.65+.5*h),clamp(vTint.w,0.,1.));
  col=mix(col,mix(vec3(1.,.27,.015),vec3(.85,.16,.0),mixv),vPV.y*.82);
  float ao=gCap?1.:vD.x; ao=mix(1.,ao,.92);
  diffuseColor.rgb=col*mix(vec3(ao*.9+.1),vec3(1.),.0)*mix(vec3(1.),vec3(1.,.82,.78),(1.-ao)*.6);
  gRough=mix(T.rough,W.rough,ww)*(.8+.45*(1.-h)); gCoat=mix(T.coat,W.coat,ww)*uWet*mix(.55,1.,smoothstep(.2,.7,big))*(.35+.65*ao);
`;

const FNORM = `
  { vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 N0=normalize((viewMatrix*vec4(gN,0.)).xyz);
    vec2 dh=gD*uBump; vec3 r1=cross(sy,N0),r2=cross(N0,sx); float det=dot(sx,r1);
    vec3 g=sign(det)*(dh.x*r1+dh.y*r2); float lim=1.4*abs(det)/max(length(g),1e-12); g*=min(1.,lim);
    normal=normalize(abs(det)*N0-g); nonPerturbedNormal=N0; }
`;

const SSS = `
float dotNL0=dot(geometryNormal,directLight.direction); float dotNL=saturate(dotNL0);
vec3 wr=vec3(.34,.10,.06); vec3 nlw=saturate((dotNL0+wr)/(1.+wr)); vec3 irrW=nlw*directLight.color;
vec3 irradiance=dotNL*directLight.color;`;

export function makeTissue({ parts, mode = 'disc', rest = false, beats = 0, side = THREE.DoubleSide, share = null }) { // mode: fast (solid), disc (peeled, faded or opened), cut (sliced by a plane)
  const own = share?.userData.u || {
    uParts: { value: parts }, uPeel: { value: new THREE.Vector4(0, -1, 0, 0) }, uPeelC: { value: new THREE.Vector3(0, 1.75, 0) },
    uGhost: { value: 1 }, uCut: { value: new THREE.Vector4(0, 0, 1, 9) }, uCapOn: { value: 0 }, uBump: { value: 1 }, uBe: { value: beats }, uXray: { value: 0 }, uLens: { value: new THREE.Vector4(0, 0, 0, 1) },
    uHoleA: { value: new THREE.Vector4(.1, .1, 2, 0) }, uHoleB: { value: new THREE.Vector4(-1, 1, 0, 0) }, uHoleC: { value: new THREE.Vector3() }, uHoleM: { value: new THREE.Matrix3() },
  };
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, clearcoat: 1, clearcoatRoughness: .16, side });
  if (mode !== 'fast') m.defines.DISC = 1; if (mode === 'cut') m.defines.CUT = 1; if (rest) m.defines.REST = 1; m.userData.rest = rest; m.userData.proj = share?.userData.proj || { value: new THREE.Matrix4() };
  m.userData.u = own;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, own, { uHBaseF: U.uHBase, uHApexF: U.uHApex, uTimeF: U.uTime });
    s.uniforms.projectionMatrixF = m.userData.proj;
    s.vertexShader = '#undef USE_BATCHING\n' + s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNormalW;\n' + VPARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMAIN + 'vNormalW=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNormalW; uniform mat4 projectionMatrixF;\n' + FPARS)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
        .replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/, SSS)
        .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert', 'reflectedLight.directDiffuse += irrW * BRDF_Lambert'))
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('directLight.visible && receiveShadow', 'directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > - .2'))
      .replace('#include <map_fragment>', FCLIP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.06,1.);')
      .replace('#include <normal_fragment_maps>', FNORM)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.4));\n#endif')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ vec3 dn=fwidth(normal); float vr=min(.35,dot(dn,dn)*.45); material.roughness=min(1.,sqrt(material.roughness*material.roughness+vr)); material.clearcoatRoughness=min(1.,sqrt(material.clearcoatRoughness*material.clearcoatRoughness+vr*.8)); }\nmaterial.clearcoat=gCoat;')
      .replace('#include <aomap_fragment>', `{ float a=gCap?1.:vD.x; float so=saturate(pow(saturate(dot(geometryNormal,geometryViewDir))+a,exp2(-16.*material.roughness-1.))-1.+a);
         reflectedLight.indirectDiffuse*=mix(.25,1.,a); reflectedLight.indirectSpecular*=so;
         #ifdef USE_CLEARCOAT
         clearcoatSpecularIndirect*=so*a; clearcoatSpecularDirect*=mix(.35,1.,a);
         #endif
       }`)
      .replace('#include <emissivemap_fragment>', `{ float fr=pow(1.-saturate(dot(normalize(vViewPosition),normal)),2.2);
         totalEmissiveRadiance+=vPV.y*(vec3(1.,.42,.06)*(.16+fr*1.1));
         totalEmissiveRadiance+=gGlow*vec3(.7,.12,.05); }`);
    m.userData.shader = s;
  };
  m.customProgramCacheKey = () => 'tissue-' + mode + (rest ? 'r' : '');
  return m;
}

// Matching depth-only and picking materials, so shadows and clicks follow the moved / peeled / cut geometry.
const simpleV = (extra) => `
#include <common>
${VPARS}
varying vec3 vNormalW;
void main(){ vec3 transformed=position; ${VMAIN} vNormalW=normal; ${extra} gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.); }`;
const simpleF = (body) => `
#include <packing>
uniform sampler2D uD2; uniform vec4 uPeel; uniform vec3 uPeelC; uniform vec4 uCut; uniform float uCapOn; uniform vec4 uHoleA,uHoleB,uLens; uniform vec3 uHoleC; uniform mat3 uHoleM; uniform float uGhost;
varying vec3 vObj,vPos,vNormalW; varying vec4 vD; varying vec2 vPV; flat varying int vT; flat varying vec3 vAxis; flat varying vec4 vTint; flat varying vec3 vCen; flat varying float vPid;
flat varying vec4 vId;
float fb(vec3 p,vec3 n){ vec3 w=abs(n);w/=w.x+w.y+w.z+1e-5; return w.x*texture2D(uD2,p.zy).b+w.y*texture2D(uD2,p.xz).b+w.z*texture2D(uD2,p.xy).b; }
void main(){
  if(vPV.x<.5) discard;
  if(uPeel.w>0.){ float f=dot(vObj-uPeelC,uPeel.xyz); float n=fb(vObj*3.,vNormalW)*.10+fb(vObj*11.,vNormalW)*.03; if(uPeel.w-f-n>0.) discard; }
  if(uCapOn>.5&&dot(vPos,uCut.xyz)-uCut.w>0.) discard;
  if(uHoleB.w>0.||uHoleA.w>0.){ vec3 h=uHoleM*(vObj-uHoleC); vec2 q=abs(h.xy)/uHoleA.xy; float s=pow(pow(q.x,uHoleA.z)+pow(q.y,uHoleA.z),1./uHoleA.z); if(uHoleA.w>0.&&s>uHoleA.w) discard; if(uHoleB.w>0.&&s<1.&&h.z>uHoleB.x&&h.z<uHoleB.y) discard; }
  ${body} }`;
export function makeDepth(mat) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...mat.userData.u }, defines: mat.userData.rest ? { REST: 1 } : {}, side: THREE.DoubleSide,
    vertexShader: simpleV('').replace('void main', 'flat varying vec4 vId;\nvoid main').replace('gl_Position', 'vId=vec4(0.); gl_Position'),
    fragmentShader: simpleF('gl_FragColor=packDepthToRGBA(gl_FragCoord.z);'),
  });
}
export function makePick(mat, sysIndex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...mat.userData.u, uSys: { value: sysIndex } }, side: THREE.DoubleSide,
    vertexShader: 'uniform float uSys;\n' + simpleV('').replace('void main', 'flat varying vec4 vId;\nvoid main').replace('gl_Position', 'vId=vec4(mod(aPart,256.),floor(aPart/256.),uSys,255.)/255.; gl_Position'),
    fragmentShader: simpleF('gl_FragColor=vId;'),
  });
}

// Depth laid down first, so that the costly shading above runs once per pixel however many layers lie behind it.
export function makePre(mat, disc) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...mat.userData.u }, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4,
    vertexShader: disc ? simpleV('').replace('vNormalW=normal', 'vNormalW=normalize(mat3(modelMatrix)*normal)') : `
#include <common>
attribute vec4 aData; attribute float aPart; uniform float uBe; uniform sampler2D uParts;
${BEAT}
void main(){ vec3 transformed=position; int row=int(aPart+.5); vec4 t0=texelFetch(uParts,ivec2(0,row),0),t2=texelFetch(uParts,ivec2(2,row),0);
  if(uBe>0.) transformed=mix(transformed,beat(transformed),uBe);
  if(t2.w!=0.){ vec3 c=transformed-t2.xyz; float a=t2.w; c.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*c.xz; transformed=c+t2.xyz; }
  transformed+=t0.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.); }`,
    fragmentShader: disc ? simpleF('gl_FragColor=vec4(0.);').replace('flat varying vec4 vId;', NOISE).replace('if(vPV.x<.5) discard;', `vec3 wn=normalize(vNormalW);
  if(uLens.z>0.){ float r=length(gl_FragCoord.xy-uLens.xy)/uLens.z; r+=(fb(vObj*5.,wn)-.5)*.10; if(r<uLens.w) discard; }
  if(uLens.z<0.&&length(gl_FragCoord.xy-uLens.xy)>-uLens.z*1.09) discard;
  if(vPV.x<.999&&vPV.x<=ign(gl_FragCoord.xy+vTint.w*17.)) discard; if(uGhost<.999&&uGhost<=ign(gl_FragCoord.xy)) discard;`) : 'void main(){ gl_FragColor=vec4(0.); }',
  }); return m;
}
