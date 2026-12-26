import { decode } from './decode.js';
onmessage = async ({ data: { id, base, name } }) => {
  try { const d = await decode(base, name, p => postMessage({ id, p })); postMessage({ id, d }, [d.pos.buffer, d.nor.buffer, d.dat.buffer, d.pid.buffer, d.I.buffer, d.rng.buffer]); } catch (e) { postMessage({ id, e: String(e) }); }
};
