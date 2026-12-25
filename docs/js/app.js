import { U } from './tissue.js';
import { Stage, V, ss, clamp, quality, reduced } from './engine.js';
import { Film } from './view-film.js';
import { Atlas } from './view-atlas.js';
import { Heart } from './view-heart.js';
import { OpView } from './view-op.js';
import { Viva } from './view-viva.js';
import { OPS } from './content.js';
import { sources } from './sources.js';
const $ = q => document.querySelector(q), curtain = $('#curtain');
const fail = m => { curtain.classList.remove('off'); $('#load-text').textContent = m; $('.bar').hidden = true; };
let st; try { st = new Stage($('#c')); } catch (e) { fail('Viva needs WebGL 2, which this browser or device does not offer. Try a current version of Chrome, Edge, Firefox or Safari.'); throw e; }
window.st = st; const prog = {}; let asked = [];
const show = () => { const a = asked.length ? asked : ['base'], v = a.reduce((s, n) => s + (prog[n] || 0), 0) / a.length; $('#load-bar').style.width = Math.round(v * 100) + '%'; $('.bar').setAttribute('aria-valuenow', Math.round(v * 100)); };
const app = {
  view: null, id: null,
  async need(names) { const miss = names.filter(n => !st.systems[n]); if (!miss.length) return; asked = miss; show(); const up = curtain.classList.contains('off'); let tm; if (up) tm = setTimeout(() => { curtain.classList.add('veil'); $('#load-text').textContent = 'Fetching anatomy'; curtain.classList.remove('off'); }, 250); await st.load(miss); clearTimeout(tm); if (up) curtain.classList.add('off'); },
  tags(list) { const root = $('#tags'); root.replaceChildren(); this.tl = list.map(([n, p]) => { const d = document.createElement('div'), i = document.createElement('i'), u = document.createElement('u'), b = document.createElement('b'); b.textContent = n; d.append(i, u, b); root.append(d); return { d, u, b, p: typeof p === 'function' ? p : () => p, y: null }; }); },
};
const views = {}; const make = { home: () => new Film(st), atlas: () => new Atlas(st, app), heart: () => Object.assign(new Heart(st), { app }), op: () => new OpView(st, app), viva: () => new Viva(st, app), theatre: () => ({ enter() { const s = st.systems.heart; s.show(innerWidth > 1000); st.rig.free = false; st.rig.home(); st.rig.shot({ t: [.022, 1.29, .03], yaw: .12, pitch: .06, dist: .62, fov: 28, shift: [innerWidth > 1000 ? .31 : .1, 0] }); st.rig.snap(); }, leave() { st.systems.heart.reset(); U.uBeat.value.set(0, 0, 0, 0); }, frame(dt, t) { const ph = reduced ? .7 : (t * 1.15) % 1; U.uBeat.value.set(ss(0, .16, ph) * (1 - ss(.30, .46, ph)), ss(.80, .88, ph) * (1 - ss(.92, 1, ph)), 1, 0); st.rig.yaw = .12 + (reduced ? 0 : Math.sin(t * .3) * .2); } }) };
st.alive = v => app.view === v;
const sys = { home: Film.systems, atlas: Atlas.systems, heart: Heart.systems, viva: Viva.systems, theatre: ['heart'] };
let turn = 0; async function go() {
  const id = (location.hash.slice(1) || 'home').split('/')[0], my = ++turn; const kind = OPS[id] ? 'op' : ['home', 'atlas', 'heart', 'theatre', 'viva', 'sources'].includes(id) ? id : 'home'; if (app.id === id) return;
  $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', false); $('#load-text').textContent = { op: 'Preparing the theatre', home: 'Laying out the body', heart: 'Opening the heart' }[kind] || 'Laying out the body'; curtain.classList.remove('off', 'veil'); app.tags([]);
  try {
    await boot; if (app.id) await new Promise(r => setTimeout(r, reduced ? 0 : 320)); if (my !== turn) return; if (app.view) { app.view.leave(); app.view = null; } let v = null;
    if (make[kind]) { if (sys[kind]) await app.need(sys[kind]); v = views[kind] ||= make[kind](); if (kind === 'op') await v.load(id); } if (my !== turn) return;
    app.id = id; app.view = v; document.body.dataset.view = kind; scrollTo(0, 0); st.resize(); document.querySelectorAll('#nav a').forEach(a => { const h = a.hash.slice(1); (h === kind || (kind === 'op' && h === 'theatre')) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); st.quiet = kind === 'sources'; if (st.quiet) { for (const k in st.systems) st.systems[k].reset(); st.rig.free = false; }
    if (v) v.enter(); st.frame(); await new Promise(r => setTimeout(r, 60)); curtain.classList.add('off'); window.ready = 1; if (/hold/.test(location.search)) window.hold = 1;
  } catch (e) { console.error(e); if (my === turn) fail('Something did not load. Check the connection and reload the page.'); }
}
st.progress = () => { }; const boot = st.init((n, d) => { prog[n] = d; show(); });
$('#menu').onclick = () => { const o = $('#nav').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', o); };
$('#ops').append(...Object.entries(OPS).map(([k, o]) => { const li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), p = document.createElement('p'), e = document.createElement('em'); a.href = '#' + k; b.textContent = o.title; p.textContent = o.pick; e.textContent = o.steps.length + ' steps'; a.append(b, p, e); li.append(a); return li; })); sources($('#src'));
// 3D-anchored labels: a dot on the structure, a line, and text pushed to the nearer side
const v3 = V(); function labels() {
  if (!app.tl?.length) return; const w = innerWidth, h = innerHeight, small = w < 761, L = []; for (const t of app.tl) { v3.copy(t.p()).project(st.camera); const x = (v3.x * .5 + .5) * w, y = (.5 - v3.y * .5) * h; const on = v3.z < 1 && x > (small ? 10 : 20) && x < w - 20 && y > 70 && y < h - 90; t.d.className = on ? 'on' : ''; if (on) L.push({ t, x, y }); }
  if (!L.length) return; const op = document.body.dataset.view === 'op', mx = L.reduce((s, l) => s + l.x, 0) / L.length, off = small ? 34 : 70, gap = small ? 32 : 42, pl = op && !small ? 412 : 8, pr = document.body.dataset.view === 'heart' && !small ? Math.min(440, w * .42) + 40 : 8, mon = op && !small ? w - (w < 1000 ? 268 : 312) : 1e9;
  for (const l of L) { l.bw = l.t.w ||= l.t.b.offsetWidth; const lf = l.x - off - l.bw > pl, rt = l.x + off + l.bw < w - pr; l.s = small ? (l.x < mx ? -1 : 1) : l.x < mx ? (lf || !rt ? -1 : 1) : (rt || !lf ? 1 : -1); }
  for (const s of [-1, 1]) { const g = L.filter(l => l.s === s).sort((a, b) => a.y - b.y); let last = -1e9, over = 0; for (const l of g) { l.gy = Math.max(l.y - 12, last + gap, l.x + off * s + (s > 0 ? l.bw : 0) > mon ? 290 : 0); last = l.gy; over = Math.max(over, l.gy - l.y); } for (const l of g) { const { t } = l, gy = l.gy - over * .5; t.y = t.y === null ? gy : t.y + (gy - t.y) * .25; t.d.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px)`; const dy = t.y - l.y, dx = (small ? Math.max(12, Math.min(off, s > 0 ? w - 8 - l.x - l.bw : l.x - l.bw - 8)) : off) * s; t.u.style.width = Math.hypot(dx, dy) + 'px'; t.u.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; t.b.style.left = dx + 'px'; t.b.style.top = dy + 'px'; t.d.className = 'on' + (s < 0 ? ' l' : ''); } }
}
let slow = 0, seen = 0; st.updates.add((dt, t) => app.view?.frame(dt, t)); function tick() {
  requestAnimationFrame(tick); if (window.hold || document.hidden || !app.id || (st.quiet && ++st.idle > 2)) return; if (!st.quiet) st.idle = 0; const a = performance.now(); st.frame(); labels(); const raw = a - (tick.p || a); tick.p = a; if (raw < 400) { seen++; slow += raw; } if (seen === 50) { if (slow / seen > 30 && quality.dpr > .75 && !/lite/.test(location.search)) { quality.dpr = Math.max(.75, quality.dpr * .8); st.resize(); } seen = slow = 0; }
}
addEventListener('hashchange', go); try { const h = window.claude?.hot; h?.snapshot?.(() => ({ T: views.op?.T })); h?.ready?.then?.(s => { if (s?.T && views.op) views.op.T = s.T; }); } catch { } go(); tick();
