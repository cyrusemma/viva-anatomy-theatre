import { clamp } from './engine.js';
import { MCQ, SPOT, OPS } from './content.js';
import { LIFE, LIFE_MCQ } from './life-text.js';
import { snd } from './sound.js';
import { text } from './view-atlas.js';
const $ = q => document.querySelector(q), h = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; }, shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const BACK = { bone: ['bone'], muscle: ['bone', 'muscle'], organ: ['bone', 'organ'], lymph: ['bone', 'organ', 'lymph'], vessel: ['bone', 'vessel'], nerve: ['bone', 'nerve'], brain: ['brain', 'bone'] };
const ALL = [...MCQ, ...LIFE_MCQ], see = k => k === 'heart' ? 'See it in the heart' : k === 'life' ? 'See how a baby is formed' : 'See the operation';
const ORAL = Object.entries({ ...OPS, life: LIFE }).flatMap(([k, o]) => o.steps.map(s => ({ q: s.q, a: s.a, k, n: o.title, t: s.t })));
export class Viva {
  static systems = ['bone', 'muscle'];
  constructor(st, app) { this.st = st; this.app = app; this.mode = 'spot'; this.score = { spot: [0, 0], mcq: [0, 0] }; this.bag = {}; document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => this.set(b.dataset.q)); }
  enter() { this.st.rig.free = true; this.st.rig.home(); this.st.rig.speed = 2.6; this.st.rig.shot({ t: [0, .95, 0], yaw: .3, pitch: .04, dist: 3.8, fov: 28, shift: [innerWidth > 760 ? -.14 : 0, .04] }); this.st.rig.snap(); this.set(this.mode); }
  leave() { this.cancel = {}; for (const k in this.st.systems) this.st.systems[k].reset(); }
  set(m) { this.mode = m; document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-selected', b.dataset.q === m)); this.next(); }
  draw(k, src) { if (!this.bag[k]?.length) this.bag[k] = shuffle(src); return this.bag[k].pop(); }
  tally() { const s = this.score[this.mode]; $('#q-score').textContent = s ? (s[1] ? `${s[0]} right out of ${s[1]}` : '') : 'Answer aloud first, as you would to an examiner. Then check.'; }
  options(list, right, done) { const box = h('div', { className: 'opts' }); for (const o of list) box.append(h('button', { textContent: o, onclick: e => { const s = this.score[this.mode]; s[1]++; const ok = o === right; if (ok) s[0]++; [...box.children].forEach(b => { b.disabled = true; if (b.textContent === right) b.className = 'good'; else if (b === e.currentTarget) b.className = 'bad'; }); this.tally(); snd.play(ok ? 'good' : 'bad'); done(ok); } })); return box; }
  async next() {
    const b = $('#q-body'), my = this.cancel = {}; this.tally(); const more = (l = 'Next') => h('p', { className: 'row' }, h('button', { className: 'btn', textContent: l, onclick: () => this.next() }));
    if (this.mode === 'mcq') { const q = this.draw('mcq', ALL); this.backdrop(); b.replaceChildren(h('h2', { textContent: q.q }), this.options(shuffle(q.o), q.o[q.a], ok => { const r = more(); r.append(h('a', { className: 'btn quiet', href: '#' + q.r, textContent: see(q.r) })); b.append(h('p', { textContent: (ok ? 'Correct. ' : 'Not quite. ') + q.e }), r); r.firstChild.focus({ preventScroll: true }); })); return; }
    if (this.mode === 'oral') { const q = this.draw('oral', ORAL); this.backdrop(); const r = h('p', { className: 'row' }, h('button', { className: 'btn', textContent: 'Show the answer', onclick: () => { const m = more('Next question'); m.append(h('a', { className: 'btn quiet', href: '#' + q.k, textContent: see(q.k) })); r.replaceWith(h('p', { textContent: q.a }), m); } })); b.replaceChildren(h('p', { className: 'meta', textContent: q.n + ': ' + q.t.toLowerCase() }), h('h2', { textContent: q.q }), r); return; }
    const q = this.draw('spot', SPOT), [sys, name, side, re] = q; b.replaceChildren(h('h2', { textContent: 'Finding the next structure' })); await this.app.need(BACK[sys]); if (this.cancel !== my || !this.st.alive(this)) return;
    const S = this.st.systems[sys], hit = S.parts.filter(p => (re ? re.test(p.name) : p.name === name) && (!side || p.side === side)); if (!hit.length) return this.next();
    for (const k in this.st.systems) this.st.systems[k].reset(); for (const n of BACK[sys]) this.st.systems[n].show(true); const bone = this.st.systems.bone; if (sys === 'brain') { for (const p of bone.parts) p.vis = p.c.y < 1.6 && p.c.y > 1.2 ? 1 : 0; } for (const p of hit) p.hi = 1; if (sys === 'muscle' || sys === 'organ' || sys === 'brain' || sys === 'lymph') { for (const n of BACK[sys]) if (n !== 'bone') for (const p of this.st.systems[n].parts) if (!hit.includes(p)) p.vis = sys === 'muscle' ? .30 : .34; } if (sys === 'organ' || sys === 'lymph') for (const p of bone.parts) if (/rib|stern|costal/i.test(p.name)) p.vis = .25; for (const n of BACK[sys]) this.st.systems[n].touch();
    const c = hit[0].c.clone().multiplyScalar(0); let r = 0; hit.forEach(p => c.addScaledVector(p.c, 1 / hit.length)); hit.forEach(p => r = Math.max(r, p.c.distanceTo(c) + p.size.length() / 2)); const w = innerWidth > 760; this.st.rig.home(); this.st.rig.shot({ t: c, yaw: c.z < -.035 && Math.abs(c.x) < .25 ? Math.PI - Math.sign(c.x || 1) * .5 : (Math.sign(c.x) || 1) * .45, pitch: .06, dist: clamp(r * 5.5, .5, 3.2), fov: 28, shift: [w ? -.15 : 0, w ? 0 : .06] });
    const pool = shuffle(SPOT.filter(x => x[0] === sys && x[1] !== name)).slice(0, 3).map(x => x[1]); while (pool.length < 3) { const x = SPOT[Math.random() * SPOT.length | 0][1]; if (x !== name && !pool.includes(x)) pool.push(x); }
    b.replaceChildren(h('h2', { textContent: 'What is the lit structure?' }), this.options(shuffle([name, ...pool]), name, async ok => { const t = await text(), key = hit[0].name, lat = t.latin[key], d = t.text[key]; if (this.cancel !== my) return; b.append(h('p', {}, (ok ? 'Correct. ' : 'It is ' + name + '. '), lat ? h('span', { className: 'latin', textContent: lat }) : '')); if (d) b.append(h('p', { textContent: d.length > 330 ? d.slice(0, 330).replace(/\s\S*$/, '') + ' …' : d })); b.append(more()); }));
  }
  backdrop() { for (const k in this.st.systems) this.st.systems[k].reset(); for (const n of ['bone', 'muscle']) this.st.systems[n].show(true); this.st.rig.home(); this.st.rig.shot({ t: [0, 1.25, 0], yaw: .5, pitch: .04, dist: 1.9, fov: 28, shift: [innerWidth > 760 ? -.15 : 0, 0] }); }
  frame() { return false; }
}
