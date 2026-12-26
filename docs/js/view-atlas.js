import { V, clamp, lerp } from './engine.js';
import { snd } from './sound.js';
import { U } from './tissue.js';
const NAMES = { skin: 'Skin', fascia: 'Fascia', muscle: 'Muscles', bone: 'Bones', joint: 'Joints', vessel: 'Vessels', nerve: 'Nerves', organ: 'Organs', heart: 'Heart', brain: 'Brain', lymph: 'Lymphatic' };
const SING = { skin: 'Skin region', fascia: 'Fascia', muscle: 'Muscle', bone: 'Bone', joint: 'Joint or ligament', vessel: 'Blood vessel', nerve: 'Nerve', organ: 'Organ', heart: 'Heart', brain: 'Brain and spinal cord', lymph: 'Lymphatic structure', vheart: 'Heart' };
const TONES = ['#e0b394', '#c08a66', '#9a6848', '#7a4e38', '#4d3024'];
const REACH = { skin: .95, fascia: .85, muscle: .62, vessel: .26, nerve: .30, bone: .40, joint: .40, organ: .30, heart: .22, brain: .34, lymph: .34 };
const $ = q => document.querySelector(q); let TXT = null; export const text = () => TXT ||= fetch('data/text.json').then(r => r.json()); let NM = null; export const names = () => NM ||= fetch('data/names.json').then(r => r.json());
export class Atlas {
  static systems = ['muscle', 'bone'];
  constructor(st, app) {
    this.st = st; this.app = app; this.on = new Set(['muscle', 'bone']); this.ex = 0; this.iso = null; this.sel = null; const box = $('#sys');
    for (const k in NAMES) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = this.on.has(k); i.dataset.k = k; l.append(i, NAMES[k]); box.append(l); i.onchange = () => this.toggle(k, i.checked); }
    $('#explode').oninput = e => { const v = +e.target.value; if (Math.abs(v - this.ex) > .002) snd.play('whoosh', .45); this.ex = v; this.apply(); };
    const tn = $('#tone'); const sp = document.createElement('span'); sp.textContent = 'Skin tone'; tn.append(sp); TONES.forEach((c, i) => { const b = document.createElement('button'), d = document.createElement('i'); d.style.background = c; b.setAttribute('aria-label', 'Skin tone ' + (i + 1) + ' of 5'); b.setAttribute('aria-pressed', i === 3); b.append(d); b.onclick = () => { U.uSkin.value.set(c); tn.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (!this.on.has('skin')) this.toggle('skin', true); try { localStorage.vivaTone = c; } catch { } }; tn.append(b); }); try { if (TONES.includes(localStorage.vivaTone)) { U.uSkin.value.set(localStorage.vivaTone); [...tn.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-pressed', TONES[i] === localStorage.vivaTone)); } } catch { }
    $('#a-reset').onclick = () => this.reset(); $('.card .x').onclick = () => this.select(null); $('#c-iso').onclick = () => { this.iso = this.iso ? null : this.sel; this.apply(); this.btn(); if (this.iso) this.focus(this.sel); }; $('#c-focus').onclick = () => this.focus(this.sel); $('#c-hide').onclick = () => { this.sel.hid = true; this.select(null); };
    const f = $('#find'); f.oninput = () => this.search(f.value); f.onkeydown = e => { if (e.key === 'Enter') $('#hits button')?.click(); };
  }
  enter() { const r = this.st.rig; r.free = true; r.home(); r.speed = 3.2; this.home(); r.snap(); r.onclick = e => this.click(e); r.onhover = null; U.uBeat.value.set(0, 0, 0, 0); this.apply(); names(); }
  leave() { this.select(null, true); this.iso = null; for (const k in this.st.systems) this.st.systems[k].reset(); this.st.rig.onclick = null; }
  home() { this.st.rig.shot({ t: [0, .92, 0], yaw: .28, pitch: .04, dist: 3.9, fov: 28, shift: [.02, 0] }); }
  reset() { this.on = new Set(['muscle', 'bone']); this.ex = 0; $('#explode').value = 0; this.iso = null; for (const k in this.st.systems) for (const p of this.st.systems[k].parts) p.hid = false; this.select(null); this.sync(); this.st.rig.home(); this.home(); this.apply(); }
  sync() { document.querySelectorAll('#sys input').forEach(i => i.checked = this.on.has(i.dataset.k)); }
  async toggle(k, v) { v ? this.on.add(k) : this.on.delete(k); this.sync(); if (v && !this.st.systems[k]) await this.app.need([k]); this.apply(); }
  apply() {
    if (!this.st.alive(this)) return; const only = this.iso; for (const k in this.st.systems) { const s = this.st.systems[k]; if (!NAMES[k]) { s.show(false); continue; } const on = this.on.has(k); s.show(on); if (!on) continue; s.u.uCapOn.value = 0;
      for (const p of s.parts) { const h = Math.hypot(p.c.x, p.c.z); const e = this.ex * REACH[k], j = 1 + .35 * ((p.i * 7) % 5) / 5; p.off.set(p.c.x / (h + .05) * e * (.45 + h * 2.2) * j, (p.c.y - 1) * e * .55, (p.c.z - .01) / (h + .05) * e * (.45 + h * 2.2) * j); if (p === only) p.off.set(0, 0, 0); p.vis = p.hid || (only && p !== only) ? 0 : 1; p.hi = p === this.sel && !only ? 1 : 0; } s.touch(); }
  }
  btn() { $('#c-iso').textContent = this.iso ? 'Show the rest' : 'Isolate'; }
  click(e) { if (this.iso) return; const p = this.st.pick(e.clientX, e.clientY, [...this.on]); if (p) snd.play('open'); this.select(p); }
  async select(p, quiet) {
    this.sel = p; if (!p) this.iso = null; $('#card').hidden = !p; $('#a-hint').hidden = !!p; $('.tools-l').classList.toggle('under', !!p); if (!quiet) this.apply(); if (!p) return; this.btn(); $('#c-name').textContent = p.label; $('#c-latin').textContent = ''; $('#c-text').textContent = ''; $('#c-meta').textContent = SING[p.sys.name]; const t = await text(); if (this.sel !== p) return; $('#c-latin').textContent = t.latin[p.name] || ''; let d = t.text[p.name] || 'No note is recorded for this structure.'; const cut = d.length > 430 ? d.slice(0, 380).replace(/[^.]*$/, '') || d.slice(0, 380) + ' …' : d; $('#c-text').textContent = cut; $('#c-more').hidden = cut === d; $('#c-more').onclick = () => { $('#c-text').textContent = d; $('#c-more').hidden = true; };
  }
  focus(p) { if (!p) return; const r = this.st.rig, c = p.c.clone().add(p.off), wide = innerWidth > 760; r.home(); const back = c.z < -.03 ? Math.PI : 0, side = Math.abs(c.x) > .05 ? Math.sign(c.x) * .5 : .2; r.shot({ t: c, yaw: back + (back ? -side : side), pitch: .08, dist: clamp(p.size.length() * (innerWidth < 1000 ? 3.4 : 2.7), .13, 3.6), shift: [wide ? -.02 : 0, 0] }); }
  async search(q) {
    const ul = $('#hits'); q = q.trim().toLowerCase(); if (q.length < 2) { ul.replaceChildren(); return; } const [N, T] = await Promise.all([names(), text()]); if ($('#find').value.trim().toLowerCase() !== q) return;
    const w = q.split(/\s+/), hit = N.map(n => { const a = n[0].toLowerCase(), l = (T.latin[n[0]] || '').toLowerCase(); const ok = w.every(x => a.includes(x) || l.includes(x)); return ok ? [n, (a === q ? 0 : a.startsWith(q) ? 1 : a.includes(q) ? 2 : 3) + a.length / 100] : null; }).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 7);
    ul.replaceChildren(...(hit.length ? hit.map(([n]) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.append(n[0]); s.textContent = NAMES[n[1]]; b.append(s); b.onclick = () => this.go(n[0], n[1]); li.append(b); return li; }) : [Object.assign(document.createElement('li'), { textContent: 'Nothing matches. Try one word, in English or Latin.' })]));
  }
  async go(name, sys) { $('#hits').replaceChildren(); $('#find').value = ''; $('#find').blur(); if (!this.on.has(sys)) await this.toggle(sys, true); const p = this.st.systems[sys].find(name); this.iso = null; if (sys !== 'skin') this.on.delete('skin'); if (!['skin', 'fascia', 'muscle'].includes(sys)) { this.on.delete('muscle'); this.on.delete('fascia'); } this.sync(); p.hid = false; this.select(p); this.focus(p); }
  frame() { return false; }
}
