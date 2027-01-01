// Bodywork breaking and landing. The panels are fibreglass: they crack, tear and slap, and hardly ring at all.
// How fast a knock dies away is what tells the ear its material, so no tone in here lives longer than a few hundredths of a second.
// Plain arrays, so it also runs in Node; audio.js turns them into buffers.
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// a panel: the ways it can bend, low to high; each with its weight and how fast it dies (per second)
const PANEL = [[93, 0.34, 30], [147, 0.42, 36], [214, 0.55, 46], [318, 0.74, 62], [463, 0.90, 84], [655, 1.0, 108], [930, 1.05, 140], [1330, 1.05, 185], [1900, 0.95, 240]];
const SKIN = [[190, 0.35, 46], [330, 0.6, 62], [540, 0.9, 88], [860, 1.1, 120], [1290, 1.2, 160], [1900, 1.2, 210], [2750, 1.1, 270]]; // a thin one

// two-pole ring for every mode, fed by any push
function body(x, sr, modes, stretch, r) {
  const y = new Float32Array(x.length); for (const [f0, g, d0] of modes) { const f = f0 * stretch * (0.93 + r() * 0.14), d = d0 * (0.85 + r() * 0.3), q = Math.exp(-d / sr), c = 2 * q * Math.cos(TAU * f / sr), k = Math.sin(TAU * f / sr) * g; let a = 0, b = 0; for (let i = 0; i < x.length; i++) { const v = x[i] * k + c * a - q * q * b; b = a; a = v; y[i] += v; } } return y;
}
// one blow: hard shell on a hard road, over in less than a millisecond, rough on rough. ms: how long it grinds
function blow(x, sr, t, a, ms, r) { const i0 = (t * sr) | 0, n = Math.max(2, (ms / 1000 * sr) | 0); for (let i = 0; i < n && i0 + i < x.length; i++) x[i0 + i] += a * Math.sin(Math.PI * i / n) ** 0.5 * (r() * 2 - 1) * 1.3; const m = Math.max(2, (ms * 0.00022 * sr) | 0); for (let i = 0; i < m && i0 + i < x.length; i++) x[i0 + i] += a * 1.2 * Math.sin(Math.PI * i / m); }
// fibres letting go: a shower of tiny snaps. rate(t) a second, size(t); bright: how short and sharp they are
function tear(x, sr, from, to, rate, size, bright, r) { let t = from; while (t < to) { t += -Math.log(1 - r() * 0.9999) / Math.max(1, rate(t - from)); const i0 = (t * sr) | 0, a = size(t - from) * (0.15 + r() ** 4 * 1.6), n = ((0.0004 + r() * r() * 0.0035 / bright) * sr) | 0; let y = 0; for (let i = 0; i < n * 4 && i0 + i < x.length; i++) { const w = (r() * 2 - 1) * a * Math.exp(-i / n); y += (w - y) * 0.6 * bright; x[i0 + i] += y; } } }
function thump(x, sr, t, a, f, d) { const i0 = (t * sr) | 0; let p = 0; for (let i = 0; i0 + i < x.length; i++) { const u = i / sr, e = Math.exp(-u * d); if (e < 1e-4) break; p += TAU * f * (0.55 + 0.9 * Math.exp(-u * 34)) / sr; x[i0 + i] += a * Math.sin(p) * e * Math.min(1, u * 900); } }
function level(y, sr, peak = 0.95, soft = 1.5) { let m = 0, dc = 0; for (const v of y) m = Math.max(m, Math.abs(v)); m = m || 1; const k = Math.tanh(soft); for (let i = 0; i < y.length; i++) { const v = Math.tanh(y[i] / m * soft) / k; dc += (v - dc) * 0.003; y[i] = clamp((v - dc) * peak, -1, 1) * Math.min(1, (y.length - i) / (sr * 0.02)); } return y; }
const mix = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * k; return a; };
const rms = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length) || 1; };

// a part tears off: one hard crack, the fibres ripping after it, and the shell booming as it lets go
export function rip(sr, r) {
  const n = (0.62 * sr) | 0, x = new Float32Array(n), hit = new Float32Array(n), low = new Float32Array(n), len = 0.15 + r() * 0.12; blow(hit, sr, 0.001, 1, 2.6, r); blow(hit, sr, 0.012 + r() * 0.02, 0.7, 2, r); blow(hit, sr, len * (0.7 + r() * 0.4), 0.55, 3, r); tear(x, sr, 0.002, 0.03, () => 3200, () => 1.3, 1, r); tear(x, sr, 0.02, len + 0.2, (t) => 1500 * Math.exp(-t * 9) + 120, (t) => 0.95 * Math.exp(-t * 7), 0.9, r);
  thump(low, sr, 0.002, 1, 82, 17); const shell = body(mix(hit, x, 0.35), sr, PANEL, 1.15, r), y = new Float32Array(n); mix(y, x, 0.13 / rms(x)); mix(y, shell, 0.17 / rms(shell)); mix(y, low, 0.42); return level(y, sr, 0.95, 3.0);
}
// a part lands: it slaps down flat or on a corner, then the other end follows
export function slap(sr, r) {
  const n = (0.50 * sr) | 0, hit = new Float32Array(n), x = new Float32Array(n), low = new Float32Array(n); let t = 0.001, a = 1; for (let i = 0, m = 2 + (r() * 3 | 0); i < m; i++) { blow(hit, sr, t, a, 1.6 + r() * 2.4, r); tear(x, sr, t, t + 0.022, () => 1900, (u) => a * Math.exp(-u * 90), 0.8, r); t += 0.028 + r() * 0.065; a *= 0.46 + r() * 0.40; }
  thump(low, sr, 0.001, 1, 96 + r() * 26, 24); const shell = body(hit, sr, PANEL, 1 + r() * 0.35, r), skin = body(hit, sr, SKIN, 0.9 + r() * 0.3, r), y = new Float32Array(n); mix(y, shell, 0.17 / rms(shell)); mix(y, skin, 0.11 / rms(skin)); mix(y, x, 0.065 / rms(x)); mix(y, low, 0.40); return level(y, sr, 0.95, 3.4);
}
// a car runs into it: a heavy blow, the panel crushed against the nose, pieces skipping away
export function smash(sr, r) {
  const n = (0.95 * sr) | 0, hit = new Float32Array(n), x = new Float32Array(n), low = new Float32Array(n), far = new Float32Array(n); blow(hit, sr, 0.001, 1.2, 4, r); blow(hit, sr, 0.022 + r() * 0.02, 0.8, 4, r); blow(hit, sr, 0.06 + r() * 0.03, 0.5, 3, r); tear(x, sr, 0.001, 0.34, (t) => 2600 * Math.exp(-t * 10) + 150, (t) => 1.2 * Math.exp(-t * 9), 0.8, r);
  for (let t = 0.14, k = 0.6, g = 0.05; t < 0.72; t += g * (0.6 + r() * 0.9), g *= 1.16, k *= 0.80) { blow(far, sr, t, k * (0.5 + r() * 0.7), 1.5 + r() * 2, r); tear(x, sr, t, t + 0.012, () => 1600, () => k * 0.4, 1, r); }
  thump(low, sr, 0.001, 1, 66, 13); thump(low, sr, 0.03, 0.5, 108, 22); const shell = body(mix(hit, x, 0.2), sr, PANEL, 0.86, r), bits = body(far, sr, SKIN, 1.1, r), y = new Float32Array(n); mix(y, shell, 0.17 / rms(shell)); mix(y, x, 0.11 / rms(x)); mix(y, bits, 0.07 / rms(bits)); mix(y, low, 0.58); return level(y, sr, 0.95, 3.0);
}
// bodywork folding in a crash: duller and longer than a crack, no single piece stands out
export function fold(sr, r) {
  const n = (0.55 * sr) | 0, x = new Float32Array(n), hit = new Float32Array(n); for (let t = 0.001, k = 1; t < 0.24; t += 0.012 + r() * 0.034, k *= 0.84) blow(hit, sr, t, k * (0.5 + r() * 0.7), 2 + r() * 4, r); tear(x, sr, 0.001, 0.36, (t) => 1900 * Math.exp(-t * 8) + 90, (t) => Math.exp(-t * 8), 0.6, r); const shell = body(mix(hit, x, 0.3), sr, PANEL, 1.3, r), y = new Float32Array(n); mix(y, shell, 0.17 / rms(shell)); mix(y, x, 0.07 / rms(x)); return level(y, sr, 0.95, 1.7);
}
// sliding along the ground: it bites, chatters and lets go. A loop without a seam.
export function scrape(sr, r) {
  const n = (2.1 * sr) | 0, m = (0.3 * sr) | 0, x = new Float32Array(n + m), hit = new Float32Array(n + m); let e = 0.6, w = 0.6, y = 0, z = 0, next = 0; for (let i = 0; i < n + m; i++) { if (i >= next) { w = 0.25 + r() * 0.95; next = i + sr * (0.010 + r() ** 2 * 0.055); if (r() < 0.5) blow(hit, sr, i / sr, w * 0.8, 1 + r() * 2.5, r); } e += (w - e) * 0.004 * 44100 / sr; const v = (r() * 2 - 1) * e; y += (v - y) * 0.42; z += (y - z) * 0.05; x[i] = y - z * 0.7; }
  const shell = body(mix(hit, x, 0.25), sr, SKIN, 1, r); mix(x, shell, rms(x) / rms(shell) * 0.9); const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = i < m ? x[i] * Math.sqrt(i / m) + x[n + i] * Math.sqrt(1 - i / m) : x[i]; let p = 0; for (const v of out) p = Math.max(p, Math.abs(v)); for (let i = 0; i < n; i++) out[i] = clamp(out[i] / p * 1.3, -1, 1) * 0.9; return out;
}
