// A run down a mountain: open at both ends, driven once from the start hut to the finish.
// It is written as pieces, one after the other: [metres, degrees turned (+ left), grade in per cent, half width, name?].
// Bends and changes of slope flow into each other, so the pieces only say what should happen, not how. No rendering in here: it also runs in Node.
import { vnoise } from './track.js';

export const DS = 2;                         // metres between samples; the short circuits use 1
// What the cars get bolted on for speed, used in physics.js. down: downforce, N per (m/s)^2, acting `back` metres behind the middle. side and fin: what a flat flank
// and a fin at the tail do when the car is across. arrow: keeps the nose on the flight path in the air. broad: extra drag when sideways. The rest: stiffer legs.
export const KIT = { down: 0.90, back: 0.10, side: 1.5, fin: 1.7, arrow: 2.2, broad: 1.3, spring: 1.5, damp: 1.3 };
const G = 9.81, MASS = 1040, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// running mean over +-r samples, three times over: close to a bell curve, and linear in time
function soften(a, r, times = 3) {
  const n = a.length, c = new Float64Array(n + 1); for (let q = 0; q < times; q++) { for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i]; for (let i = 0; i < n; i++) { const lo = Math.max(0, i - r), hi = Math.min(n - 1, i + r); a[i] = (c[hi + 1] - c[lo]) / (hi - lo + 1); } } return a;
}

export function layRun(t, def) {
  const R = def.run, P = [...R.top, ...R.course, ...R.out], sum = (l) => l.reduce((s, p) => s + p[0], 0), ds = DS, top = sum(R.top), course = sum(R.course), n = Math.round((top + course + sum(R.out)) / ds) + 1;
  const k = new Float64Array(n), g = new Float64Array(n), w = new Float64Array(n), S0 = Math.round(top / ds), S1 = Math.round((top + course) / ds); t.sections = [];
  { let i = 0, s = 0; for (const [len, turn, grade, half, name] of P) { if (name) t.sections.push({ name, i: Math.round(s / ds), m: s - top }); s += len; for (; i < n && i * ds < s; i++) { k[i] = turn * Math.PI / 180 / len; g[i] = grade / 100; w[i] = half; } } for (; i < n; i++) { k[i] = k[i - 1]; g[i] = g[i - 1]; w[i] = w[i - 1]; } }
  soften(k, Math.round(20 / ds)); soften(g, Math.round((R.ease ?? 52) / ds)); soften(w, Math.round(24 / ds));
  // A jump. A car at speed v can follow a road that bends down by `need` per metre; here it bends down faster for the first third, so the car flies, then slower until
  // road and flight run side by side `gap` metres apart, and then at half of `need`, so the wheels come down softly and slower cars never leave the ground twice.
  t.jumps = []; for (const J of R.jumps || []) {
    const a = S0 + Math.round(J.at / ds), X = (J.len ?? 48) / 3, need = (G + KIT.down * J.v * J.v / MASS) / (J.v * J.v), d = J.gap / (1.5 * X * X), g0 = g[a], out = J.out ?? 90, m = Math.round((3 * X + out) / ds), hold = Math.round((J.hold ?? 80) / ds), join = Math.round((J.join ?? 240) / ds);
    let q = g0; for (let i = 0; i < m; i++) { const x = (i + 0.5) * ds, f = x < X ? need + d : x < 3 * X ? need - d / 2 : need * 0.5; g[a + i] = q; q += f * ds; } const end = q; // slope at the landing
    for (let i = m; i < m + hold + join && a + i < n; i++) { const u = smooth((i - m - hold) / join); g[a + i] = end * (1 - u) + g[a + i] * u; }
    t.jumps.push({ ...J, i: a, land: a + m, from: g0, to: end }); }
  const px = new Float64Array(n), py = new Float64Array(n), pz = new Float64Array(n), tx = new Float64Array(n), tz = new Float64Array(n), s3 = new Float64Array(n), h = new Float64Array(n); h[0] = (def.heading ?? 180) * Math.PI / 180;
  for (let i = 0; i < n; i++) { if (i) { h[i] = h[i - 1] + (k[i - 1] + k[i]) / 2 * ds; const m = (h[i - 1] + h[i]) / 2; px[i] = px[i - 1] + Math.sin(m) * ds; pz[i] = pz[i - 1] + Math.cos(m) * ds; py[i] = py[i - 1] - (g[i - 1] + g[i]) / 2 * ds; } tx[i] = Math.sin(h[i]); tz[i] = Math.cos(h[i]); }
  // the piste is never a ruler: long swells that a car feels at speed, none near the start, the finish or a jump
  for (let i = 0; i < n; i++) { const s = i * ds; let e = smooth((i - S0) * ds / 260 - 0.5) * smooth((S1 - i) * ds / 200); for (const J of t.jumps) e *= smooth(Math.abs(i - J.i - 30) * ds / 90 - 1.4); py[i] += e * ((vnoise(s / 118, 3.3) - 0.5) * 0.62 + (vnoise(s / 47, 8.1) - 0.5) * 0.11); }
  { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, px[i]); b = Math.max(b, px[i]); c = Math.min(c, pz[i]); d = Math.max(d, pz[i]); } const y = py[S1], mx = (a + b) / 2, mz = (c + d) / 2; for (let i = 0; i < n; i++) { px[i] -= mx; pz[i] -= mz; py[i] -= y; } t.bounds = { minX: a - mx, maxX: b - mx, minZ: c - mz, maxZ: d - mz, cx: 0, cz: 0 }; }
  for (let i = 1; i < n; i++) s3[i] = s3[i - 1] + Math.hypot(ds, py[i] - py[i - 1]);
  const bank = new Float64Array(n); for (let i = 0; i < n; i++) bank[i] = clamp(-k[i] * 46, -0.10, 0.10) * smooth((i - S0) / 60) * smooth((S1 + 40 - i) / 60);
  Object.assign(t, { open: true, n, ds, length: n * ds, px, py, pz, tx, tz, k, bank, w, s3, s0: S0, s1: S1, m: S1 - S0, runLength: s3[S1] - s3[S0], drop: py[S0] - py[S1], end: n - Math.round(26 / ds), begin: Math.round(9 / ds) });
  t.splits = (R.splits || []).map((name) => { const s = t.sections.find((q) => q.name === name); return { name, at: s.i - S0 }; }); // where the clock is read on the way down, in samples from the start line
  t.sAt = (m) => S0 * ds + m;
  t.coarse = Math.ceil(n / 16);
}

// The nearest sample to any point, however far away: every 16th sample first, then the ones around the best.
export function nearest(t, x, z) {
  const { n, px, pz } = t; let best = 1e18, b = 0; for (let i = 0; i < n; i += 16) { const dx = x - px[i], dz = z - pz[i], q = dx * dx + dz * dz; if (q < best) { best = q; b = i; } }
  const lo = Math.max(0, b - 16), hi = Math.min(n - 1, b + 16); for (let i = lo; i <= hi; i++) { const dx = x - px[i], dz = z - pz[i], q = dx * dx + dz * dz; if (q < best) { best = q; b = i; } } return b;
}

// The straightest line between the edges: least curvature squared, solved coarse to fine. For an offset d (left +) the line bends by k + d''.
export function lineRun(t) {
  const { n, ds, k, w, px, pz, tx, tz } = t, off = new Float64Array(n); let d = null, H = 0;
  for (const step of [128, 64, 32, 16]) { const q = step / ds, K = Math.ceil((n - 1) / q) + 1, D = new Float64Array(K), c = new Float64Array(K), lim = new Float64Array(K), h2 = step * step; for (let i = 0; i < K; i++) { let s = 0, m = 0, lo = 99; for (let j = Math.max(0, i * q - q / 2); j <= Math.min(n - 1, i * q + q / 2); j++) { s += k[j]; m++; lo = Math.min(lo, w[j]); } c[i] = m ? s / m : 0; lim[i] = Math.max(0.5, (lo > 90 ? w[n - 1] : lo) - 3.4); if (i * q > t.s1) lim[i] *= Math.max(0.15, 1 - (i * q - t.s1) * ds / 160); if (i * q < t.s0 + 20) lim[i] = 0; if (d) { const u = i * step / H, a = Math.min(d.length - 1, Math.floor(u)), b = Math.min(d.length - 1, a + 1); D[i] = d[a] + (d[b] - d[a]) * (u - a); } }
    const r = (i) => (i < 1 || i > K - 2 ? 0 : c[i] + (D[i - 1] - 2 * D[i] + D[i + 1]) / h2);
    for (let it = 0; it < 160; it++) for (let e = 0; e < K; e++) { const i = it & 1 ? K - 1 - e : e, gr = (r(i - 1) - 2 * r(i) + r(i + 1)) * h2; D[i] = clamp(D[i] - gr * 1.45 / 6 - D[i] * 0.0006, -lim[i], lim[i]); } d = D; H = step; }
  const at = (i) => d[clamp(i, 0, d.length - 1)]; for (let i = 0; i < n; i++) { const u = i * ds / H, a = Math.floor(u), f = u - a, p0 = at(a - 1), p1 = at(a), p2 = at(a + 1), p3 = at(a + 2); off[i] = ((1 - f) ** 3 * p0 + (3 * f ** 3 - 6 * f * f + 4) * p1 + (-3 * f ** 3 + 3 * f * f + 3 * f + 1) * p2 + f ** 3 * p3) / 6; }
  const lx = new Float64Array(n), lz = new Float64Array(n), lk = new Float64Array(n); for (let i = 0; i < n; i++) { lx[i] = px[i] + tz[i] * off[i]; lz[i] = pz[i] - tx[i] * off[i]; }
  const q = 8; for (let i = 0; i < n; i++) { const a = Math.max(0, i - q), b = Math.min(n - 1, i + q); if (a === i || b === i) continue; const ax = lx[i] - lx[a], az = lz[i] - lz[a], bx = lx[b] - lx[i], bz = lz[b] - lz[i]; lk[i] = 2 * (az * bx - ax * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz)); }
  Object.assign(t, { line: off, lx, lz, lk });
}
