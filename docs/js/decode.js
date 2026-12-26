// Fetches and unpacks one anatomical system. Runs in a worker so the page never freezes while the body loads.
import { MeshoptDecoder } from './meshopt_decoder.module.js';
const LO = [-.36, -.02, -.2], SZ = [.72, 1.76, .42];
export async function bytes(url, on) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const total = +r.headers.get('content-length') || 0; if (!r.body || !total) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), ch = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; on?.(Math.min(.97, n / total)); }
  const out = new Uint8Array(n); let o = 0; for (const c of ch) { out.set(c, o); o += c.length; } return out;
}
export async function decode(base, name, on) {
  const [meta, buf] = await Promise.all([fetch(base + name + '.json').then(r => { if (!r.ok) throw new Error(name); return r.json(); }), bytes(base + name + '.bin', on), MeshoptDecoder.ready]);
  const lo = meta.lo || LO, sz = meta.sz || SZ, vraw = new Uint8Array(meta.nv * 16); let at = meta.vb; MeshoptDecoder.decodeVertexBuffer(vraw, meta.nv, 16, buf.subarray(0, at));
  const lods = [[meta.ib, meta.ni], ...(meta.lod || [])].map(([len, n]) => { const o = new Uint8Array(n * 4); MeshoptDecoder.decodeIndexBuffer(o, n, 4, buf.subarray(at, at + len)); at += len; return new Uint32Array(o.buffer); });
  let nv = 0; const list = []; for (const m of meta.parts) { list.push([m, 1]); nv += m.r[1]; if (m.m) { list.push([m, -1]); nv += m.r[1]; } }
  const span = (m, k) => k ? m.l[k - 1] : m.i; let ni = 0; lods.forEach((_, k) => list.forEach(([m]) => ni += span(m, k)[1]));
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), dat = new Uint8Array(nv * 4), pid = new Uint16Array(nv), I = new Uint32Array(ni), rng = new Int32Array(list.length * 9), base0 = [];
  const u16 = new Uint16Array(vraw.buffer), i8 = new Int8Array(vraw.buffer); let v = 0;
  list.forEach(([m, sg], k) => { base0.push(v); for (let j = 0; j < m.r[1]; j++, v++) { const o = (m.r[0] + j) * 16, w = o >> 1; pos[v * 3] = (lo[0] + sz[0] * u16[w] / 65535) * sg; pos[v * 3 + 1] = lo[1] + sz[1] * u16[w + 1] / 65535; pos[v * 3 + 2] = lo[2] + sz[2] * u16[w + 2] / 65535; nor[v * 4] = i8[o + 8] * sg; nor[v * 4 + 1] = i8[o + 9]; nor[v * 4 + 2] = i8[o + 10]; dat[v * 4] = vraw[o + 11]; dat[v * 4 + 1] = vraw[o + 12]; dat[v * 4 + 2] = vraw[o + 13]; pid[v] = k; } });
  let q = 0; lods.forEach((src, L) => list.forEach(([m, sg], k) => { const [s, n, e] = span(m, L), d = base0[k] - m.r[0]; rng[k * 9 + L * 3] = q; rng[k * 9 + L * 3 + 1] = n; rng[k * 9 + L * 3 + 2] = L ? e : 0; for (let j = 0; j < n; j += 3) { I[q] = src[s + j] + d; I[q + 1] = src[s + j + (sg > 0 ? 1 : 2)] + d; I[q + 2] = src[s + j + (sg > 0 ? 2 : 1)] + d; q += 3; } }));
  return { meta: { parts: meta.parts.map(({ n, s, m, c, b, ax, a }) => ({ n, s, m, c, b, ax, a })) }, lods: lods.length, pos, nor, dat, pid, I, rng, box: base0 };
}
