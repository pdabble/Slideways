// Canal Néon on paper: where the concrete river runs, how deep it is, and where the water stands. No rendering in here, so the physics and the tests can use it too.
import { vnoise } from './track.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// The river: a trough of concrete as in Los Angeles, where such reaches are 125 to 200 ft wide at the top (LA County, river master plan). Flat bed, sloping sides, and a shallow stream down one side of the bed.
export const BED = 16, TOP = 26.5, FLOOR = -6.5;   // half the width of the bed and of the top, and how deep it lies under the streets, metres
const COURSE = [[6, -560], [4, -470], [0, -380], [-1, -270], [1, -160], [1, -50], [-1, 60], [-2, 160], [-4, 235], [-16, 300], [-46, 358], [-94, 402], [-156, 430], [-226, 444], [-300, 452], [-390, 456], [-500, 470], [-600, 478]];

// a smooth curve through the points, one sample every two metres: [x, z, direction x, direction z]
export function flow(P = COURSE, st = 2) {
  const D = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), at = (i) => P[clamp(i, 0, P.length - 1)];
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 60; k++) D.push([0, 1].map((j) => cr(at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j], k / 60))); D.push(P[P.length - 1]);
  const R = [D[0]]; let left = st; for (let i = 1; i < D.length; i++) { let [ax, az] = D[i - 1]; const [bx, bz] = D[i]; let l = Math.hypot(bx - ax, bz - az); while (l >= left) { const f = left / l; ax += (bx - ax) * f; az += (bz - az) * f; R.push([ax, az]); l -= left; left = st; } left -= l; }
  return R.map((p, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0], p[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
}
export const RIVER = flow();
const CELL = 32, NEAR = new Map(); RIVER.forEach((p, i) => { const a = Math.floor(p[0] / CELL), b = Math.floor(p[1] / CELL); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const k = (a + u) * 4096 + b + v; if (!NEAR.has(k)) NEAR.set(k, []); NEAR.get(k).push(i); } });
// v: metres from the middle of the river, positive to the left looking downstream; u: metres along it. Far away from it v is 99.
export function river(x, z, o = {}) {
  const L = NEAR.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); o.v = 99; o.u = 0; o.i = 0; if (!L) return o; let b = 1e9, q = 0; for (const i of L) { const p = RIVER[i], d = (x - p[0]) ** 2 + (z - p[1]) ** 2; if (d < b) { b = d; q = i; } }
  const p = RIVER[q], dx = x - p[0], dz = z - p[1]; o.i = q; o.v = dx * p[3] - dz * p[2]; o.u = q * 2 + dx * p[2] + dz * p[3]; if (Math.abs(o.v) > 60 || b > 3700) o.v = 99; return o;
}
// the town is flat, the river is cut into it
export const lie = (v) => { v = Math.abs(v); return v >= TOP ? 0 : v <= BED ? FLOOR : FLOOR * (TOP - v) / (TOP - BED); };
// the stream: where its middle runs, and how deep it is at v
export const thread = (u) => 5.5 * Math.sin(u / 74) + 2.2 * Math.sin(u / 31 + 1);
const Q = {};
export function stream(x, z) { const q = river(x, z, Q); if (Math.abs(q.v) > BED) return 0; const e = Math.abs(q.v - thread(q.u)); return 0.045 * smooth((2.7 - e + (vnoise(x * 0.5, z * 0.5) - 0.5) * 1.2) / 1.5); }

// How deep the water stands, metres: nothing but a film on most of the street, puddles in the hollows, the stream on the river bed. Bends are laid to drain, so little stands there.
export const HOLLOW = (x, z) => vnoise(x * 0.10, z * 0.10) * 0.62 + vnoise(x * 0.29 + 7, z * 0.29) * 0.38;
export function pools(t) {
  const n = t.n, dry = new Float32Array(n), wide = new Float32Array(n); for (let i = 0; i < n; i++) { let k = 0; for (let q = -14; q <= 14; q += 2) k = Math.max(k, Math.abs(t.k[t.ix(i + q)])); dry[i] = Math.min(0.30, k * 9); wide[i] = t.py[i] < FLOOR + 0.35 ? 1 : 0; if (t.py[i] < -0.4 && t.py[i] > FLOOR + 0.35) dry[i] = 0.4; } // nothing stands on a ramp
  for (let r = 0; r < 12; r++) { const a = dry.slice(), b = wide.slice(); for (let i = 0; i < n; i++) { const p = t.ix(i - 1), q = t.ix(i + 1); dry[i] = (a[p] + a[i] * 2 + a[q]) / 4; wide[i] = (b[p] + b[i] * 2 + b[q]) / 4; } }
  t.film = (x, z, p) => { const i = p.i, h = 0.034 * smooth((HOLLOW(x, z) - 0.585 - dry[i] + 0.03 * wide[i]) / 0.13); return wide[i] > 0.02 ? Math.max(h, wide[i] * stream(x, z)) : h; };
  t.pool = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (const e of [-0.8, 0, 0.8]) for (let q = -2; q <= 2; q += 2) { const j = t.ix(i + q), d = t.line[j] + e; s += t.film(t.px[j] + t.tz[j] * d, t.pz[j] - t.tx[j] * d, { i: j }) / 9; } t.pool[i] = s; } // on the driven line, for those who plan ahead
}
