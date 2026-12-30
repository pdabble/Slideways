// The lie of the land beside an open run: one function gives the height of the ground anywhere on the mountain.
// Close to the piste the ground is level with it, like a shelf cut into the slope. Further out it follows the fall of the mountain, which always runs down towards -Z,
// and its cross-section comes from the table below: a glacier, a cleft in the rock, a knife edge above the clouds, a wooded valley. No rendering in here.
import { BERM_H, fbm, vnoise } from './track.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const area = (e, a, w) => { const t = (e - a) / w; return t <= 0 ? 0 : t < 1 ? w * t * t * t * (1 - t / 2) : e - a - w / 2; }; // the integral of smooth(a, a + w)

// metres from the start line, then for the left and the right of the piste: slope over the first 45 m, to 250 m, beyond; height of a cliff at the edge.
// rock: how much of it breaks through the snow. hill, drift: size of the hills and of the drifts, metres. wood: trees per side. ice: glacier.
const LIE = [
  { m: -900, L: [-0.30, -0.70, -0.9, 0], R: [-0.10, -0.60, -0.9, 0], rock: 0.9, hill: 60, drift: 2.0 },
  { m: -160, L: [-0.10, -0.55, -0.9, 0], R: [0.12, 0.05, -0.8, 0], rock: 0.75, hill: 46, drift: 1.4 },
  { m: 40, L: [-0.04, -0.42, -0.9, 0], R: [0.03, 0.06, -0.5, 0], rock: 0.55, hill: 34, drift: 1.0 },
  { m: 420, L: [0.00, -0.14, -0.72, 0], R: [0.05, 0.24, 0.66, 0], rock: 0.45, hill: 34, drift: 1.4, ice: 0.3 },
  { m: 1300, L: [0.02, -0.06, -0.62, 0], R: [0.05, 0.20, 0.74, 0], rock: 0.40, hill: 34, drift: 2.0, ice: 0.6 },
  { m: 1700, L: [0.06, 0.05, -0.50, 0], R: [0.06, 0.16, 0.70, 0], rock: 0.18, hill: 26, drift: 6.5, ice: 1 },
  { m: 2300, L: [0.08, 0.06, -0.50, 0], R: [0.08, 0.16, 0.66, 0], rock: 0.15, hill: 26, drift: 6.0, ice: 1 },
  { m: 2400, L: [0.05, 0.02, -0.50, 17], R: [0.05, 0.12, 0.62, 18], rock: 0.10, hill: 26, drift: 3.0, ice: 1 },
  { m: 2700, L: [0.05, 0.02, -0.55, 17], R: [0.05, 0.10, 0.62, 18], rock: 0.10, hill: 26, drift: 3.0, ice: 1 },
  { m: 2830, L: [0.00, -0.18, -0.80, 0], R: [0.02, 0.10, 0.60, 0], rock: 0.35, hill: 30, drift: 1.2, ice: 0.9 },
  { m: 3560, L: [0.02, -0.16, -0.80, 0], R: [0.04, 0.16, 0.60, 0], rock: 0.55, hill: 34, drift: 1.4, ice: 0.6 },
  { m: 3780, L: [0.16, 0.30, -0.80, 52], R: [0.20, 0.42, 0.40, 66], rock: 1, hill: 44, drift: 1.0 },
  { m: 4160, L: [0.16, 0.26, -0.70, 48], R: [0.16, 0.30, 0.10, 58], rock: 1, hill: 44, drift: 1.0 },
  { m: 4340, L: [0.12, 0.30, 0.10, 7], R: [-0.06, -0.62, -0.90, 0], rock: 0.7, hill: 30, drift: 1.4 },
  { m: 4600, L: [0.03, 0.10, -0.35, 0], R: [-0.02, -0.30, -0.90, 0], rock: 0.4, hill: 24, drift: 1.4 },
  { m: 5060, L: [0.00, -0.05, -0.70, 0], R: [-0.03, -0.34, -0.90, 0], rock: 0.4, hill: 20, drift: 1.2 },
  { m: 5330, L: [-0.34, -0.86, -0.95, 0], R: [-0.30, -0.80, -0.95, 0], rock: 0.8, hill: 20, drift: 0.8 },
  { m: 6400, L: [-0.30, -0.80, -0.95, 0], R: [-0.36, -0.84, -0.95, 0], rock: 0.75, hill: 22, drift: 0.8 },
  { m: 6900, L: [-0.05, -0.30, -0.50, 0], R: [-0.08, -0.34, -0.50, 0], rock: 0.4, hill: 26, drift: 1.4, wood: 0.10 },
  { m: 7360, L: [0.04, 0.08, 0.30, 0], R: [-0.02, -0.12, 0.20, 0], rock: 0.25, hill: 26, drift: 1.6, wood: 0.70 },
  { m: 7700, L: [0.06, 0.22, 0.62, 0], R: [0.00, -0.05, 0.50, 0], rock: 0.25, hill: 28, drift: 1.6, wood: 1 },
  { m: 9300, L: [0.05, 0.20, 0.60, 0], R: [0.02, 0.02, 0.52, 0], rock: 0.25, hill: 28, drift: 1.6, wood: 1 },
  { m: 9500, L: [0.03, 0.12, 0.60, 0], R: [0.02, 0.06, 0.52, 0], rock: 0.25, hill: 20, drift: 1.2, wood: 0.55 },
  { m: 9800, L: [0.05, 0.22, 0.60, 0], R: [0.03, 0.08, 0.50, 0], rock: 0.25, hill: 20, drift: 1.2, wood: 0.60 },
  { m: 10040, L: [0.20, 0.46, 0.55, 0], R: [0.05, 0.14, 0.40, 0], rock: 0.25, hill: 20, drift: 1.2, wood: 0.65 },
  { m: 10400, L: [0.06, 0.24, 0.55, 0], R: [0.02, 0.05, 0.40, 0], rock: 0.18, hill: 22, drift: 1.2, wood: 0.30 },
  { m: 11300, L: [0.03, 0.10, 0.50, 0], R: [0.01, 0.00, 0.40, 0], rock: 0.12, hill: 22, drift: 1.0, wood: 0.16 },
  { m: 11620, L: [0.01, 0.05, 0.46, 0], R: [0.00, 0.02, 0.40, 0], rock: 0.05, hill: 12, drift: 0.6, wood: 0.10 },
  { m: 12250, L: [0.01, 0.05, 0.46, 0], R: [0.01, 0.04, 0.42, 0], rock: 0.05, hill: 12, drift: 0.6, wood: 0.10 },
  { m: 12500, L: [0.04, 0.14, 0.50, 0], R: [0.03, 0.10, 0.46, 0], rock: 0.10, hill: 20, drift: 1.0, wood: 0.40 },
  { m: 13600, L: [0.03, 0.12, 0.50, 0], R: [0.03, 0.10, 0.46, 0], rock: 0.10, hill: 18, drift: 0.8, wood: 0.34 },
  { m: 14300, L: [0.05, 0.20, 0.50, 0], R: [0.05, 0.20, 0.46, 0], rock: 0.10, hill: 24, drift: 1.0, wood: 0.45 },
  { m: 15600, L: [0.10, 0.30, 0.40, 0], R: [0.10, 0.30, 0.40, 0], rock: 0.20, hill: 40, drift: 1.4, wood: 0.60 },
];
const LID = { y: 1268, soft: 34, m: [6480, 6640, 7460, 7680], e: [200, 400] }; // where the run dives into the clouds the shoulders of the valley stay below them, or they would stand in the white sea as pale islands
const P = 13, STEP = 16;                      // numbers per row of the worked-out table, metres between its rows
export const RIM = 780;                       // out here the ribbon of land folds down behind its own skyline

export class Slope {
  constructor(t) {
    this.t = t; const { n, ds, px, py, pz, tx, tz } = t; this.seed = t.def.seed * 13.7; this.z0 = pz[0]; this.z1 = pz[n - 1];
    // which sample lies at a given z; the way down never turns back up, so there is just one
    const Z = this.zi = new Float32Array(Math.ceil((pz[0] - pz[n - 1]) / 4) + 2); { let i = 0; for (let q = 0; q < Z.length; q++) { const z = pz[0] - q * 4; while (i < n - 2 && pz[i + 1] > z) i++; Z[q] = clamp(i + (pz[i] - z) / Math.max(1e-6, pz[i] - pz[i + 1]), 0, n - 1); } }
    const cs = this.cs = new Float32Array(n), c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + Math.abs(tz[i]); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 160), b = Math.min(n - 1, i + 160); cs[i] = (c[b + 1] - c[a]) / (b - a + 1); } // how much of a step sideways really leads away from the piste
    // the table, smoothly drawn out along the run: from 900 m behind the start to 1600 m past the last sample
    this.m0 = -900; const N = this.N = Math.ceil((n * ds + 2500) / STEP), T = this.tab = new Float32Array(N * P); let k = 0; for (let q = 0; q < N; q++) { const m = this.m0 + q * STEP; while (k < LIE.length - 2 && LIE[k + 1].m < m) k++; const A = LIE[k], B = LIE[k + 1], u = smooth(A.m, B.m, m), v = (g) => lerp(g(A), g(B), u); for (let j = 0; j < 4; j++) { T[q * P + j] = v((r) => r.L[j]); T[q * P + 4 + j] = v((r) => r.R[j]); } T[q * P + 8] = v((r) => r.rock); T[q * P + 9] = v((r) => r.hill); T[q * P + 10] = v((r) => r.drift); T[q * P + 11] = v((r) => r.wood || 0); T[q * P + 12] = v((r) => r.ice || 0); }
    this.o = {}; this.v = new Float32Array(P); this.vf = new Float32Array(P);
    // the same table and the height of the run once more, both drawn out softly: used far from the piste
    const F = this.far = T.slice(), R = 14, tmp = new Float64Array(N + 1); for (let j = 0; j < P; j++) for (let pass = 0; pass < 2; pass++) { for (let q = 0; q < N; q++) tmp[q + 1] = tmp[q] + F[q * P + j]; for (let q = 0; q < N; q++) { const a = Math.max(0, q - R), b = Math.min(N - 1, q + R); F[q * P + j] = (tmp[b + 1] - tmp[a]) / (b - a + 1); } }
    this.sy0 = -480; const M = this.sn = Math.ceil((n + 480 + 900) / 8) + 1, Y = this.sy = new Float64Array(M), tq = {}; for (let q = 0; q < M; q++) Y[q] = this.line(this.sy0 + q * 8, tq).y; const cy = new Float64Array(M + 1); for (let pass = 0; pass < 2; pass++) { for (let q = 0; q < M; q++) cy[q + 1] = cy[q] + Y[q]; for (let q = 0; q < M; q++) { const r = Math.min(9, q, M - 1 - q); Y[q] = (cy[q + r + 1] - cy[q - r]) / (2 * r + 1); } }
    this.pads = []; // level places for buildings: [x, z, radius, height]
  }
  // the run drawn on past both its ends: x, height, z at sample i (may be a fraction, below 0 or past the last one)
  line(i, o) { const t = this.t, { n, ds } = t; if (i < 0) { const s = -i * ds; o.x = t.px[0] - t.tx[0] * s; o.z = t.pz[0] - t.tz[0] * s; o.y = t.py[0] + s * 0.05 + area(s, 40, 130) * 0.52 - area(s, 330, 160) * 1.35; return o; } if (i > n - 1) { const s = (i - n + 1) * ds; o.x = t.px[n - 1] + t.tx[n - 1] * s; o.z = t.pz[n - 1] + t.tz[n - 1] * s; o.y = t.py[n - 1] + s * 0.17 + area(s, 60, 300) * 0.16 - area(s, 900, 260) * 0.8; return o; } const a = Math.min(n - 2, Math.floor(i)), f = i - a; o.x = lerp(t.px[a], t.px[a + 1], f); o.y = lerp(t.py[a], t.py[a + 1], f); o.z = lerp(t.pz[a], t.pz[a + 1], f); return o; }
  soft(i) { const q = clamp((i - this.sy0) / 8, 0, this.sn - 1.001), a = Math.floor(q); return lerp(this.sy[a], this.sy[a + 1], q - a); }
  row(i, v = this.v, T = this.tab) { const q = clamp((((i - this.t.s0) * this.t.ds) - this.m0) / STEP, 0, this.N - 1.001), a = Math.floor(q), f = q - a; for (let j = 0; j < P; j++) v[j] = T[a * P + j] + (T[(a + 1) * P + j] - T[a * P + j]) * f; return v; }
  // sample beside a point, going straight across the fall of the mountain
  level(z) { const t = this.t; if (z > this.z0) return (this.z0 - z) / t.ds / Math.abs(t.tz[0]); if (z < this.z1) return t.n - 1 + (this.z1 - z) / t.ds / Math.abs(t.tz[t.n - 1]); const q = (this.z0 - z) / 4, a = Math.floor(q); return lerp(this.zi[a], this.zi[Math.min(this.zi.length - 1, a + 1)], q - a); }
  // the nearest point of the run: sample i and fraction f, offset d (left +), and e, how far past the edge
  find(x, z, o = this.o) {
    const t = this.t, { n, ds, px, pz, tx, tz, k } = t; let i = clamp(Math.round(this.level(z)), 0, n - 1), a = 0;
    for (let q = 0; q < 9; q++) { const dx = x - px[i], dz = z - pz[i]; a = dx * tx[i] + dz * tz[i]; const d = dx * tz[i] - dz * tx[i], st = Math.round(a / ds / clamp(1 - k[i] * d, 0.4, 2.5)); if (!st) break; const j = clamp(i + st, 0, n - 1); if (j === i) break; i = j; }
    const dx = x - px[i], dz = z - pz[i]; o.i = i; o.f = clamp((dx * tx[i] + dz * tz[i]) / ds, -1, 1); o.d = dx * tz[i] - dz * tx[i]; o.off = a; o.e = Math.abs(o.d) - t.w[i]; return o;
  }
  // rise of the ground from the edge of the piste outwards, before hills and drifts
  #cross(v, side, e) { if (e <= 0) return 0; const o = side > 0 ? 0 : 4, a = v[o], b = v[o + 1], c = v[o + 2]; return a * e + (b - a) * area(e, 18, 50) + (c - b) * area(e, 170, 160) - (1.4 + c) * area(e, RIM - 60, 260); }
  // hills, rock ribs, cliffs and drifts on top of that
  #rough(v, side, e, x, z) {
    if (e < 2) return 0; const s = this.seed; let y = 0; const H = v[(side > 0 ? 0 : 4) + 3], far = smooth(16, 230, e);
    if (H > 0.3) { const but = 1 - Math.abs(vnoise(x * 0.034 + s, z * 0.034) * 2 - 1), g = e - 2.5 + but * 7 * smooth(4, 14, e) - 3.4 * vnoise(x * 0.09, z * 0.09 + s), w = H > 30 ? 25 : 8; y += H * (0.80 + 0.42 * vnoise(x * 0.012 + 9, z * 0.012)) * smooth(0, w, g) ** 0.86 * (1 + 0.10 * but); }
    if (far > 0) y += v[9] * (fbm(x * 0.0036 + s, z * 0.0036, 4) * 2 - 0.95) * far;
    if (v[8] > 0.05 && e > 14) { const q = 1 - Math.abs(fbm(x * 0.0085 + s * 2, z * 0.0085 + 4, 4) * 2 - 1); y += v[8] * (q * q * 40 - 13) * smooth(26, 210, e); }
    return y + v[10] * (vnoise(x * 0.034 + 3, z * 0.034 + s) + vnoise(x * 0.085, z * 0.085 + 7) * 0.45 - 0.62) * smooth(5, 26, e);
  }
  // Ground at a point. e: metres past the edge if already known together with the sample (from find()).
  at(x, z, q = null) {
    const t = this.t, o = q || this.find(x, z, this.o), d = o.d, ad = Math.abs(d), side = d > 0 ? 1 : -1, ends = Math.abs(o.off) > t.ds * 1.5, u = ends ? 1 : smooth(24, 104, ad); let y = 0, r = 0;
    if (u < 1) { const e = o.e, v = this.row(o.i); y = t.baseHeight(o.i, o.f, side * t.w[o.i]) + BERM_H * (1 - 0.30 * smooth(2.4, 6, e)) + (vnoise(x * 0.9 + 5, z * 0.9) - 0.5) * 0.30 * smooth(0.7, 1.6, e) * smooth(60, 20, e) + this.#cross(v, side, e); r = this.#rough(v, side, e, x, z); }
    if (u > 0) {
      const p = this.p ||= {}, i0 = this.level(z); this.line(i0, p); const n1 = t.n - 1, k0 = clamp(Math.round(i0), 0, n1), dx = x - p.x, sd = dx < 0 ? 1 : -1, e = Math.max(0, Math.abs(dx) * this.cs[k0] - t.w[k0]), m = smooth(70, 460, e); let i = i0, v = this.row(i0), y0 = p.y;
      if (m > 0) { const wp = (fbm(x * 0.0017 + 31, z * 0.0017 + this.seed, 3) - 0.47) * 620 * m; i = this.level(z + wp); const f = this.row(i, this.vf, this.far); for (let j = 0; j < P; j++) v[j] += (f[j] - v[j]) * m; y0 += (this.soft(i0) + (this.soft(i) - this.soft(i0)) * 0.35 - y0) * m; }
      const yf = y0 + 0.8 + this.#cross(v, sd, e), rf = this.#rough(v, sd, e, x, z); y = lerp(y, yf, u); r = lerp(r, rf, u);
      const mm = (i0 - t.s0) * t.ds, lid = smooth(LID.e[0], LID.e[1], e) * smooth(LID.m[0], LID.m[1], mm) * smooth(LID.m[3], LID.m[2], mm), top = y + r - LID.y + LID.soft; if (lid > 0 && top > 0) r -= lid * (top - LID.soft * (1 - Math.exp(-top / LID.soft))); }
    y += r; for (const b of this.pads) { const g = Math.hypot(x - b[0], z - b[1]); if (g < b[2] * 1.9) y = lerp(b[3], y, smooth(b[2], b[2] * 1.9, g)); } return y;
  }
  // slope of the ground, for standing things on it
  tilt(x, z, h = 2) { return [(this.at(x + h, z) - this.at(x - h, z)) / (2 * h), (this.at(x, z + h) - this.at(x, z - h)) / (2 * h)]; }
}
