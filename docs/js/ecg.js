// Schematic electrocardiogram and cardiac-cycle curves. Time in seconds from the start of contraction, cycle 0.8 s.
const G = (t, c, w, a) => a * Math.exp(-(((t - c) / w) ** 2));
const AX = { I: [.10, -.05, .8, -.15, .25], II: [.16, -.06, 1.2, -.2, .32], III: [.08, -.05, .6, -.2, .15], aVR: [-.12, .05, -.95, .15, -.26], aVL: [.05, -.08, .5, -.12, .12], aVF: [.12, -.05, .85, -.2, .24], V1: [.07, 0, .25, -1.0, -.1], V2: [.08, 0, .45, -1.4, .4], V3: [.08, -.03, .8, -1.0, .45], V4: [.09, -.08, 1.35, -.6, .42], V5: [.09, -.1, 1.25, -.3, .35], V6: [.09, -.1, .95, -.12, .28] };
export const LEADS = Object.keys(AX);
export function ecg(t, lead = 'II', st = 0) { t = ((t % .8) + .8) % .8; const a = AX[lead]; let v = 0; for (const s of [0, .8]) { const x = t - s; v += G(x, -.115, .022, a[0]) + G(x, -.034, .007, a[1]) + G(x, -.018, .0095, a[2]) + G(x, .001, .009, a[3]) + G(x, .235, .045, a[4] + st * .12) + (st ? st * .22 * (1 / (1 + Math.exp(-(x - .012) / .006))) * (1 / (1 + Math.exp((x - .24) / .025))) : 0); } return v; }
const curve = pts => { // monotone cubic
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return t => { t = ((t % .8) + .8) % .8; let i = 0; while (i < n - 2 && t > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], s = (t - pts[i][0]) / h, a = s * s * (3 - 2 * s), b = s * s * s - s * s; return pts[i][1] * (1 - a) + pts[i + 1][1] * a + h * (m[i] * (b - s * s + s) + m[i + 1] * b); };
};
export const LV = curve([[0, 10], [.025, 38], [.06, 80], [.10, 109], [.14, 120], [.18, 119], [.22, 114], [.30, 103], [.37, 90], [.41, 42], [.45, 8], [.50, 3], [.60, 5], [.72, 6], [.765, 12], [.80, 10]]);
export const AO = curve([[0, 81], [.06, 80], [.10, 107], [.14, 119], [.18, 118.5], [.22, 114], [.30, 104.5], [.37, 94], [.385, 91], [.405, 96], [.48, 93], [.62, 87], [.80, 81]]);
export const LA = curve([[0, 8], [.03, 12], [.07, 6], [.15, 5], [.30, 8], [.44, 12], [.50, 6], [.60, 5], [.72, 6], [.76, 11], [.80, 8]]);
export const VOL = curve([[0, 120], [.06, 120], [.12, 100], [.17, 77], [.22, 62], [.30, 53], [.37, 50], [.45, 50], [.50, 68], [.55, 86], [.60, 95], [.72, 101], [.76, 113], [.80, 120]]);
export const atrial = t => { t = ((t % .8) + .8) % .8; return t > .70 ? Math.sin(Math.min(1, (t - .70) / .10) * Math.PI) : 0; };
export function monitor(cv, st, dt, rhythm, bpm, colour = '#8fe3b0') { // scrolling strip
  const w = cv.width, h = cv.height, c = cv.getContext('2d'); st.b ||= []; st.x = (st.x || 0); st.t = (st.t || 0); let n = Math.min(12, dt * 150); st.r = (st.r || 0) + n; while (st.r >= 1) { st.r--; st.t += 1 / 150; st.c = ((st.c || 0) + (bpm || 60) / 60 / 150) % 1; let v = 0; if (rhythm === 'sinus') { const P = 60 / bpm, x = st.c * P; v = ecg(x > P - .22 ? x - P + .8 : Math.min(x, .56)); } else if (rhythm === 'vf') v = .45 * Math.sin(st.t * 31 + Math.sin(st.t * 7) * 2) + .3 * Math.sin(st.t * 43 + Math.sin(st.t * 3.1) * 3); else v = .02 * Math.sin(st.t * 9); st.b[st.x] = v; st.x = (st.x + 1) % w; }
  c.clearRect(0, 0, w, h); c.strokeStyle = colour; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); let up = true; for (let x = 0; x < w; x++) { const gap = (x - st.x + w) % w < 14; if (gap || st.b[x] === undefined) { up = true; continue; } const y = h * .68 - st.b[x] * h * .46; up ? c.moveTo(x, y) : c.lineTo(x, y); up = false; } c.stroke();
}
