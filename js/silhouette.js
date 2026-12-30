// Bodies of the silhouette cars. The skin is a function of space, below zero inside the car, so that bulged arches, shoulders,
// screens and roof flow into one another like moulded panels. Windows, lamps, grille and wheel openings are then cut out of the
// finished surface along exact outlines, which leaves real holes with real edges.
// Body space as in carmodel.js: +Z nose, +X left, Y up. Only the left half is worked out, the right one is its mirror image.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, hyp = Math.hypot;
export const smax = (a, b, k) => { const h = k - Math.abs(a - b); return (a > b ? a : b) + (h > 0 ? h * h / (4 * k) : 0); }, smin = (a, b, k) => -smax(-a, -b, k);
const step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// a curve through [x, value], rounded off over `soft` metres so that reflections run over it without a kink; straight on beyond its ends
function table(pts, soft = 0.05) {
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  const a = pts[0][0], b = pts[n - 1][0], N = 360, h = (b - a) / N, raw = (x) => { if (x <= a) return pts[0][1] + (x - a) * m[0]; if (x >= b) return pts[n - 1][1] + (x - b) * m[n - 1]; let i = 0; while (i < n - 2 && x > pts[i + 1][0]) i++; const w = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / w, p = t * t, q = p * t; return (2 * q - 3 * p + 1) * pts[i][1] + (q - 2 * p + t) * w * m[i] + (-2 * q + 3 * p) * pts[i + 1][1] + (q - p) * w * m[i + 1]; };
  const T = new Float64Array(N + 5), R = 8; for (let i = 0; i < T.length; i++) { const x = a + (i - 2) * h; let s = 0, w = 0; for (let k = -R; k <= R; k++) { const g = Math.exp(-2 * (k / R) ** 2); s += raw(x + k / R * 2 * soft) * g; w += g; } T[i] = s / w; }
  const s0 = (T[3] - T[1]) / (2 * h), s1 = (T[N + 3] - T[N + 1]) / (2 * h);
  return (x) => { if (x <= a) return T[2] + (x - a) * s0; if (x >= b) return T[N + 2] + (x - b) * s1; const u = (x - a) / h, i = Math.min(N - 1, u | 0), t = u - i, A = T[i + 1], B = T[i + 2], C = T[i + 3], D = T[i + 4]; return B + 0.5 * t * (C - A + t * (2 * A - 5 * B + 4 * C - D + t * (3 * (B - C) + D - A))); };
}
// signed distance to a polygon with rounded corners, below zero inside
export function shape(pts, r = 0) {
  const n = pts.length; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0; for (let i = 0; i < n; i++) { const [x, y] = pts[i], [u, v] = pts[(i + 1) % n]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); area += x * v - u * y; }
  let P = pts; if (r) { // pull the sides in by r, the rounding pushes them out again
    const s = Math.sign(area); P = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], l1 = hyp(p[0] - a[0], p[1] - a[1]), l2 = hyp(b[0] - p[0], b[1] - p[1]), n1 = [-(p[1] - a[1]) / l1 * s, (p[0] - a[0]) / l1 * s], n2 = [-(b[1] - p[1]) / l2 * s, (b[0] - p[0]) / l2 * s], k = r / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k]; }); }
  const f = (x, y) => { const ox = Math.max(x0 - x, x - x1), oy = Math.max(y0 - y, y - y1); if (ox > 0.25 || oy > 0.25) return Math.max(ox, oy); let d = 1e9, s = 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = P[i][0], ay = P[i][1], ex = P[j][0] - ax, ey = P[j][1] - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const c1 = y >= ay, c2 = y < P[j][1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d) - r; };
  f.pts = pts; f.r = r; return f;
}

const AXLE = 0.325; // height of the middle of the wheel openings
// the function itself, for x >= 0
export function field(S) {
  const nose = table(S.nose, 0.035), tail = table(S.tail, 0.035), wid = table(S.wid, 0.12), side = table(S.side, 0.04), top = table(S.top, 0.06), bot = table(S.bot, 0.06), roof = table(S.roof, 0.10), gw = table(S.gw, 0.12), A = S.arches, pads = { side: [], front: [], rear: [], top: [] }, sc = S.screen, rr = S.rear, ramp = (t) => smin(smax(t, 0, 0.22), 1, 0.55);
  const bulge = (z, y) => { let b = 0; for (const a of A) { const u = (z - a.z) * a.dir, v = Math.max(y - AXLE, 0) / a.h, w = u > 0 ? u / a.l : 0, r = (v ** a.p + w ** a.p) ** (1 / a.p); b = Math.max(b, a.b * ramp((1 - r) / a.e) * (u < -a.fade ? 1 - step(a.fade, a.fade + 0.35, -u) * a.lose : 1)); } return b; };
  for (const p of S.pads || []) pads[p.seen].push(p); const pad = (list, u, v) => { let q = 0; for (const p of list) { const e = p.f(u, v); if (e < p.soft) q += p.d * (1 - step(-p.soft, p.soft, e)); } return q; };
  const f = (x, y, z) => {
    x = Math.abs(x); let W = wid(z) * side(y) + bulge(z, y); for (const c of S.crease) { const l = c.y0 + (c.y1 - c.y0) * (z - c.z0) / (c.z1 - c.z0), k = step(c.z0 - 0.15, c.z0 + 0.25, z) * (1 - step(c.z1 - 0.25, c.z1 + 0.15, z)); W -= c.d * k * (c.w ? Math.exp(-(((y - l) / c.w) ** 2)) : step(-c.r, c.r, y - l)); }
    let ez = 0, sp = 1, n = 3, s; W += pad(pads.side, z, y); if (z > S.zn) { sp = nose(y) + pad(pads.front, x, y) - S.zn; ez = (z - S.zn) / sp; n = S.nf; } else if (z < S.zt) { sp = S.zt - tail(y) + pad(pads.rear, x, y); ez = (S.zt - z) / sp; n = S.nr; }
    if (ez > 0) { const a = (x / W) ** n, b = ez ** n, q = a + b; s = (q ** (1 / n) - 1) * (W * a + sp * b) / (q || 1); } else s = x - W;
    const u = x / 0.85, T = top(z) - S.drop * u ** 2.4 + S.dome.reduce((q, d) => q + d.h * (1 - step(d.x - d.w, d.x + d.w, x)) * step(d.z0 - d.f, d.z0, z) * (1 - step(d.z1, d.z1 + d.f, z)), 0) + pad(pads.top, z, x);
    let low = smax(s, y - T, S.soft); low = smax(low, bot(z) - y, 0.05); if (y < S.belt - 0.12 - S.kBelt) return low; // from here on the cabin can reach the surface
    // the cabin: two leaning sides, a crowned roof, curved screens
    const h = y - S.belt, up = smax(h, 0, 0.08), g = (x - (gw(z) - S.lean * up - S.barrel * (up / 0.42) * (up / 0.42 - 0.9))) * 0.95, rf = y - (roof(z) - S.crown * (x / 0.6) ** 2), wf = (z - (sc.z - h * sc.s - sc.c * (x / 0.7) ** 2 - sc.b * h * h)) / hyp(1, sc.s), wr = (rr.z + up * rr.s + rr.c * (x / 0.6) ** 2 - z) / hyp(1, rr.s); // below the waistline sides and tail belong to the body alone
    let cab = smax(smax(g, rf, S.kRoof), smax(wf, wr, 0.05), S.kPost); cab = smax(cab, S.belt - 0.12 - y, 0.02); return smin(low, cab, S.kBelt);
  };
  f.grad = (x, y, z, o) => { const e = 0.0016, gx = x < e ? 0 : f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hyp(gx, gy, gz) || 1; o[0] = gx / l; o[1] = gy / l; o[2] = gz / l; o[3] = l / (2 * e); return o; };
  // nearest skin along a line from a (inside) towards b (outside)
  f.hit = (ax, ay, az, dx, dy, dz, far = 1.6) => { let lo = 0, hi = far, a = f(ax, ay, az), b = f(ax + dx * hi, ay + dy * hi, az + dz * hi); for (let i = 0; i < 22 && hi - lo > 2e-5; i++) { let t = i % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * clamp(a / (a - b), 0.04, 0.96); const v = f(ax + dx * t, ay + dy * t, az + dz * t); if (v > 0) { hi = t; b = v; } else { lo = t; a = v; } } return (lo + hi) / 2; };
  return f;
}

// a grid of points on the skin: rings round the car from the middle of the belly over the side to the middle of the roof, closed at both ends by rows that shrink to a line
function lattice(S, F, half, gap, ends) {
  const zs = [], z0 = S.zr + 0.17, z1 = S.zf - 0.17, near = (z) => { let k = 1; for (const a of S.arches) k = Math.min(k, lerp(0.62, 1, step(0.30, 0.55, Math.abs(z - a.z)))); return k * (1 - 0.35 * step(z1 - 0.35, z1, z)) * (1 - 0.35 * step(-z0 - 0.35, -z0, -z)); };
  { let z = z0; const raw = [z]; while (z < z1) raw.push(z += gap * near(z)); const k = (z1 - z0) / (raw[raw.length - 1] - z0); for (const v of raw) zs.push(z0 + (v - z0) * k); }
  const cy = S.core, FINE = 150, ring = (z) => { const X = [], Y = [], t = [0]; for (let i = 0; i <= FINE; i++) { const a = -Math.PI / 2 + Math.PI * i / FINE, c = Math.cos(a), s = Math.sin(a), r = F.hit(0, cy, z, i === 0 || i === FINE ? 0 : c, s, 0); X.push(i === 0 || i === FINE ? 0 : c * r); Y.push(cy + s * r); } const yb = Y[0] + 0.03;
    for (let i = 1; i <= FINE; i++) { const dx = X[i] - X[i - 1], dy = Y[i] - Y[i - 1], l = hyp(dx, dy); let th = 0; if (i < FINE) { const ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i]; th = Math.abs(Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey)); } t.push(t[i - 1] + l / 0.05 * (Y[i] < yb && Y[i - 1] < yb ? 0.28 : 1) + Math.min(th, 0.6) / 0.17); }
    const P = [], all = t[FINE]; for (let j = 0, i = 0; j <= half; j++) { const v = all * j / half; while (i < FINE - 1 && t[i + 1] < v) i++; const u = clamp((v - t[i]) / (t[i + 1] - t[i] || 1), 0, 1); P.push([lerp(X[i], X[i + 1], u), lerp(Y[i], Y[i + 1], u), z]); } P[0][0] = 0; P[half][0] = 0; return P; };
  const rows = zs.map(ring), cap = (R, dir) => { const line = dir > 0 ? S.seam[0] : S.seam[1], out = []; let mid = 0; for (let j = 0; j <= half; j++) if (R[j][0] > R[mid][0]) mid = j; for (let k = 1; k <= ends; k++) { const u = k / ends, t = 1 - (1 - u) ** 1.35; out.push(R.map((p, j) => { const x = lerp(p[0], (j <= mid ? j / mid : (half - j) / (half - mid)) * 0.45, t), y = lerp(p[1], line, t); return [x, y, 0.9 * dir + dir * F.hit(x, y, 0.9 * dir, 0, 0, dir, 1.4)]; })); } return out; };
  const P = [...cap(rows[0], -1).reverse(), ...rows, ...cap(rows[rows.length - 1], 1)]; return P;
}

// the skin as triangles that can be split along outlines
class Mesh {
  constructor(F, P) {
    this.F = F; this.p = []; this.n = []; this.t = []; const R = P.length, C = P[0].length, g = []; for (const r of P) for (const [x, y, z] of r) { F.grad(x, y, z, g); this.p.push(x, y, z); this.n.push(g[0], g[1], g[2]); }
    for (let s = 0; s < R - 1; s++) for (let m = 0; m < C - 1; m++) { const a = s * C + m, b = a + 1, c = a + C, d = c + 1; if ((s + m) & 1) this.#tri(a, b, c, b, d, c); else this.#tri(a, b, d, a, d, c); }
  }
  #tri(...I) { for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (this.gap(a, b) < 1e-5 || this.gap(b, c) < 1e-5 || this.gap(c, a) < 1e-5) continue; const p = this.p, n = this.n, ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2], q = (uy * vz - uz * vy) * (n[a * 3] + n[b * 3] + n[c * 3]) + (uz * vx - ux * vz) * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + (ux * vy - uy * vx) * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]); if (q >= 0) this.t.push(a, b, c); else this.t.push(a, c, b); } }
  gap(a, b) { const p = this.p; return hyp(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); }
  // a new corner between a and b, laid onto the skin
  add(a, b, k) { const p = this.p, F = this.F, g = this.g ||= []; let x = lerp(p[a * 3], p[b * 3], k), y = lerp(p[a * 3 + 1], p[b * 3 + 1], k), z = lerp(p[a * 3 + 2], p[b * 3 + 2], k); const mid = p[a * 3] < 1e-6 && p[b * 3] < 1e-6; for (let i = 0; i < 2; i++) { F.grad(x, y, z, g); const d = clamp(F(x, y, z) / Math.max(g[3], 0.2), -0.02, 0.02); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; } if (mid) x = 0; F.grad(x, y, z, g); p.push(x, y, z); this.n.push(g[0], g[1], g[2]); return p.length / 3 - 1; }
  key(a, b) { return a < b ? a * 1048576 + b : b * 1048576 + a; }
  // halve the edges near an outline wherever it bends, so that its corners come out round; with `turn` also those over which the skin turns by more than that (cosine), unless they lie along a fold G
  refine(H, L, tol = 0.0005, turn = -2, G = []) {
    const p = this.p, V = H.map((h) => { const o = new Float64Array(p.length / 3); for (let i = 0; i < o.length; i++) o[i] = h(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); return o; }), mark = new Map(), want = (a, b) => { const k = this.key(a, b); let v = mark.get(k); if (v !== undefined) return v; const l = this.gap(a, b); v = -1; if (l > L) { const N = this.n; if (N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] < turn) { const x = (p[a * 3] + p[b * 3]) / 2, y = (p[a * 3 + 1] + p[b * 3 + 1]) / 2, z = (p[a * 3 + 2] + p[b * 3 + 2]) / 2; if (!G.some((g) => Math.abs(g(x, y, z)) < 0.010)) v = this.add(a, b, 0.5); mark.set(k, v); return v; } const x = (p[a * 3] + p[b * 3]) / 2, y = (p[a * 3 + 1] + p[b * 3 + 1]) / 2, z = (p[a * 3 + 2] + p[b * 3 + 2]) / 2; for (let j = 0; j < H.length; j++) { const u = V[j][a], w = V[j][b]; if (Math.min(Math.abs(u), Math.abs(w)) > l) continue; const m = H[j](x, y, z); if (Math.abs(m) < l * 0.6 && Math.abs(m - (u + w) / 2) > tol) { v = this.add(a, b, 0.5); break; } } } mark.set(k, v); return v; };
    const T = this.t, O = []; for (let i = 0; i < T.length; i += 3) { let [a, b, c] = [T[i], T[i + 1], T[i + 2]], x = want(a, b), y = want(b, c), z = want(c, a); const n = (x >= 0) + (y >= 0) + (z >= 0); if (!n) { O.push(a, b, c); continue; } if (n === 3) { O.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      if (n === 1) { if (y >= 0) [a, b, c, x] = [b, c, a, y]; else if (z >= 0) [a, b, c, x] = [c, a, b, z]; O.push(a, x, c, x, b, c); continue; } if (x < 0) [a, b, c, x, y] = [b, c, a, y, z]; else if (y < 0) [a, b, c, x, y] = [c, a, b, z, x]; if (this.gap(a, y) < this.gap(x, c)) O.push(x, b, y, a, x, y, a, y, c); else O.push(x, b, y, a, x, c, x, y, c); } this.t = O;
  }
  // split every triangle that h = 0 runs through
  cut(h) {
    const p = this.p, n = p.length / 3, V = this.v = new Float64Array(n), near = new Float64Array(n).fill(1e9); for (let i = 0; i < n; i++) V[i] = h(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const T = this.t; let any = false; for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2]; if (Math.min(V[a], V[b], V[c]) > 0.02 || Math.max(V[a], V[b], V[c]) < -0.02) continue; any = true; for (const [x, y] of [[a, b], [b, c], [c, a]]) { const l = this.gap(x, y); if (l < near[x]) near[x] = l; if (l < near[y]) near[y] = l; } } if (!any) return;
    // corners that nearly touch the outline move onto it: no splinters
    const g = [], F = this.F; for (let i = 0; i < n; i++) { if (near[i] > 1 || Math.abs(V[i]) > near[i] * 0.22) continue; let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; const x0 = x, y0 = y, z0 = z, e = 0.001; for (let k = 0; k < 3; k++) { const v = h(x, y, z); F.grad(x, y, z, g); let gx = (h(x + e, y, z) - v) / e, gy = (h(x, y + e, z) - v) / e, gz = (h(x, y, z + e) - v) / e; const d = gx * g[0] + gy * g[1] + gz * g[2]; gx -= g[0] * d; gy -= g[1] * d; gz -= g[2] * d; if (x0 < 1e-6) gx = 0; const q = gx * gx + gy * gy + gz * gz; if (q < 0.02) break; x -= gx * v / q; y -= gy * v / q; z -= gz * v / q; F.grad(x, y, z, g); const w = F(x, y, z) / Math.max(g[3], 0.2); x -= g[0] * w; y -= g[1] * w; z -= g[2] * w; } if (hyp(x - x0, y - y0, z - z0) > near[i] * 0.45 || Math.abs(h(x, y, z)) > 0.0008) continue; if (x0 < 1e-6) x = 0; F.grad(x, y, z, g); p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; this.n[i * 3] = g[0]; this.n[i * 3 + 1] = g[1]; this.n[i * 3 + 2] = g[2]; V[i] = 0; }
    const at = new Map(), root = (a, b) => { const k = this.key(a, b); let v = at.get(k); if (v !== undefined) return v; if (a > b) [a, b] = [b, a]; const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2]; let lo = 0, hi = 1, fa = V[a], fb = V[b]; for (let i = 0; i < 9; i++) { const t = i % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * clamp(fa / (fa - fb), 0.03, 0.97), q = h(lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t)); if ((q > 0) === (V[a] > 0)) { lo = t; fa = q; } else { hi = t; fb = q; } } v = this.add(a, b, (lo + hi) / 2); at.set(k, v); return v; };
    const O = [], sg = (i) => (V[i] > 0 ? 1 : V[i] < 0 ? -1 : 0); for (let i = 0; i < T.length; i += 3) { let a = T[i], b = T[i + 1], c = T[i + 2], A = sg(a), B = sg(b), C = sg(c); if (A * B >= 0 && B * C >= 0 && C * A >= 0) { O.push(a, b, c); continue; }
      if (!A || !B || !C) { if (!B) [a, b, c] = [b, c, a]; else if (!C) [a, b, c] = [c, a, b]; const q = root(b, c); O.push(a, b, q, a, q, c); continue; } // through a corner
      if (A === C) [a, b, c] = [b, c, a]; else if (A === B) [a, b, c] = [c, a, b]; const x = root(a, b), y = root(c, a); O.push(a, x, y); if (this.gap(x, c) < this.gap(b, y)) O.push(x, b, c, x, c, y); else O.push(x, b, y, b, c, y); } this.t = O;
  }
  // every triangle of a list in four, so that reflections run smoothly over the glass
  halve(I) { const at = new Map(), m = (a, b) => { const k = this.key(a, b); let v = at.get(k); if (v === undefined) at.set(k, v = this.add(a, b, 0.5)); return v; }, O = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], x = m(a, b), y = m(b, c), z = m(c, a); O.push(a, x, z, x, b, y, z, y, c, x, y, z); } return O; }
  mid(i) { const p = this.p, T = this.t, a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3; return [(p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3]; }
}

// where an outline is seen from decides which two coordinates it is drawn in
const SEEN = { side: (f, lim = 0.42) => (x, y, z) => Math.max(f(z, y), lim - x), front: (f, lim = 1.1) => (x, y, z) => Math.max(f(x, y), lim - z), rear: (f, lim = 1.1) => (x, y, z) => Math.max(f(x, y), z + lim), top: (f, lim = 0.62) => (x, y, z) => Math.max(f(z, x), lim - y) };
const both = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])]; // outline across the middle of the car from its left half

export const SKINS = {
  crossover: {
    zf: 2.00, zr: -1.98, zn: 1.36, zt: -1.36, nf: 3.6, nr: 4.0, core: 0.60, seam: [0.56, 0.60], belt: 1.00,
    nose: [[0.10, 1.86], [0.20, 1.925], [0.32, 1.975], [0.46, 2.00], [0.58, 1.99], [0.68, 1.965], [0.84, 1.935], [0.95, 1.90], [1.05, 1.85]],
    tail: [[0.10, -1.80], [0.24, -1.88], [0.38, -1.95], [0.52, -1.98], [0.62, -1.97], [0.68, -1.925], [0.90, -1.89], [1.05, -1.84], [1.2, -1.76]],
    wid: [[-2.0, 0.81], [-1.5, 0.835], [-0.6, 0.828], [0.5, 0.828], [1.4, 0.845], [2.0, 0.83]],
    side: [[0.10, 0.93], [0.20, 0.965], [0.32, 0.985], [0.50, 1.0], [0.66, 1.0], [0.82, 0.988], [0.96, 0.965], [1.10, 0.93]],
    top: [[-1.98, 0.93], [-1.80, 0.99], [-1.2, 1.02], [-0.4, 1.005], [0.5, 1.005], [0.95, 1.01], [1.25, 0.995], [1.55, 0.970], [1.78, 0.935], [1.90, 0.900], [2.0, 0.86]],
    bot: [[-1.98, 0.36], [-1.75, 0.27], [-1.3, 0.225], [1.3, 0.20], [1.75, 0.205], [2.0, 0.24]],
    drop: 0.040, soft: 0.060, dome: [{ x: 0.40, w: 0.045, h: 0.016, z0: 1.10, z1: 1.80, f: 0.12 }],
    pads: [
      { seen: 'front', f: shape(both([[0.540, 0.520], [0.590, 0.225]]), 0.03), d: 0.022, soft: 0.022 },       { seen: 'front', f: shape([[0.625, 0.310], [0.620, 0.455], [0.86, 0.480], [0.86, 0.330]], 0.04), d: -0.018, soft: 0.020 }, { seen: 'front', f: shape(both([[0.480, 0.885], [0.465, 0.675]]), 0.035), d: 0.012, soft: 0.014 },
      { seen: 'rear', f: shape(both([[0.300, 0.885], [0.270, 0.745]]), 0.03), d: -0.024, soft: 0.016 }, { seen: 'rear', f: shape(both([[0.52, 0.500], [0.44, 0.300]]), 0.04), d: -0.026, soft: 0.022 },
    ],
    crease: [{ y0: 0.80, y1: 0.80, z0: -0.85, z1: 0.85, d: 0.012, r: 0.014 }, { y0: 0.43, y1: 0.40, z0: -0.75, z1: 0.75, d: 0.016, w: 0.07 }],
    arches: [{ z: 1.25, dir: -1, h: 0.54, l: 0.68, p: 2.5, b: 0.116, e: 0.135, fade: 0.35, lose: 0.15 }, { z: -1.25, dir: 1, h: 0.58, l: 0.74, p: 2.5, b: 0.124, e: 0.150, fade: 0.35, lose: 0.10 }],
    roof: [[-1.9, 1.35], [-1.5, 1.42], [-1.0, 1.462], [-0.4, 1.480], [0.1, 1.464], [0.45, 1.42], [0.9, 1.34]], gw: [[-1.9, 0.64], [-1.5, 0.70], [-1.0, 0.752], [-0.4, 0.774], [0.4, 0.768], [0.8, 0.735], [1.1, 0.70]],
    lean: 0.32, barrel: 0.018, crown: 0.045, screen: { z: 1.00, s: 1.36, c: 0.13, b: 0.10 }, rear: { z: -1.86, s: 0.52, c: 0.07 }, kRoof: 0.13, kPost: 0.075, kBelt: 0.030,
    eye: [0.33, 1.205, -0.20], hoop: -0.56, stay: -1.46, hinge: [1.00, 1.05], rim: 'five',
    cab: { z1: 1.02, zw: 0.36, zr: -1.62, z0: -1.86, roof: [[-1.86, 1.02], [-1.62, 1.36], [-0.8, 1.44], [0.0, 1.44], [0.36, 1.40], [0.70, 1.20], [1.02, 0.995]], wb: 0.77, wr: 0.63, sides: [[-0.27, 0.72], [-1.44, -0.35]] },
    archR: 0.392, wells: [1.25, -1.25], strip: 1.348, stripR: [1.165, 0.085], plate: [-0.665, 1.235, 0.10], hatch: [[0.300, 1.085], [0.255, 1.200], [0.030, 1.200], [0.030, 1.085]], sill: [1.038, 0.700],
    pane: { windscreen: [-0.75, 1.48, 1.5, 0.5], left: [0.90, 1.44, -2.5, 0.44], right: [-1.60, 1.44, 2.5, 0.44], rearscreen: [0.75, 1.42, -1.5, 0.48], head: [0.40, 0.96, 0.55, 0.40], stop: [0.52, 1.10, 0.42, 0.50] },
    // shut lines of doors, bonnet, bumpers, tailgate and fuel flap
    seams: [
      ['side', [[0.835, 1.030], [0.735, 1.005], [0.675, 0.83], [0.620, 0.60], [0.600, 0.42], [0.575, 0.300], [0.545, 0.262], [-0.265, 0.258], [-0.300, 0.300], [-0.300, 1.030], [-0.270, 1.405], [0.255, 1.392], [0.835, 1.030]]], ['side', [[-0.300, 0.300], [-0.335, 0.258], [-0.720, 0.262], [-0.760, 0.330], [-0.800, 0.520], [-0.905, 0.730], [-1.030, 0.880], [-1.052, 1.040], [-0.985, 1.392], [-0.300, 1.408]]],
      ['side', [[1.600, 0.610], [1.700, 0.632], [1.800, 0.652]]], ['side', [[-1.620, 0.640], [-1.760, 0.646]]], ['front', [[0.86, 0.655], [0.70, 0.664], [0.0, 0.668]]], ['rear', [[0.86, 0.650], [0.60, 0.655], [0.0, 0.655]]], ['rear', [[0.590, 0.700], [0.575, 1.015], [0.625, 1.075], [0.560, 1.372], [0.30, 1.392], [0, 1.396]]], ['rear', [[0.590, 0.700], [0.600, 0.655]]],
      ['top', [[1.050, 0.700], [1.845, 0.655], [1.862, 0.60], [1.872, 0.30], [1.874, 0.0]]], ['top', [[1.050, 0.700], [1.050, 0.62]]], ['top', [[0.98, 0.0], [0.965, 0.30], [0.92, 0.55], [0.88, 0.665]]],
    ],
    pins: [['side', 1.655, 0.592, 0.0075], ['side', -1.680, 0.622, 0.0075], ['front', 0.30, 0.640, 0.0075], ['front', 0.72, 0.640, 0.0075], ['rear', 0.30, 0.632, 0.0075], ['rear', 0.70, 0.632, 0.0075], ['side', 0.88, 0.285, 0.007], ['side', -0.88, 0.285, 0.007]],
    fit: {
      holes: [['head', 0.100, ['#0d0e10', 0.42, 0], ['#08090a', 0.30, 0], ''], ['grille', 0.060, 'black', 'black', ''], ['intake', 0.075, 'black', 'black', 'nose'], ['fog', 0.045, 'black', 'black', 'nose'], ['scuttle', 0.030, 'black', 'black', ''], ['stop', 0.055, 'gloss', ['#2c0605', 0.25, 0.3], '']],
      lamps: [[0.590, 0.793, 0.062, 0.05], [0.742, 0.800, 0.056, 0.22]], blink: [[0.838, 0.768, 0.040, 0.050]], rears: [[0.715, 0.930, 0.050, 'red'], [0.735, 0.805, 0.050, 'white']],
      slats: [[0.725, 0.435, 0.010, 0.022, 'gloss', ''], [0.750, 0.437, 0.010, 0.022, 'gloss', ''], [0.780, 0.440, 0.026, 0.008, 'chrome', ''], [0.810, 0.442, 0.010, 0.022, 'gloss', ''], [0.835, 0.444, 0.010, 0.022, 'gloss', ''], [0.340, 0.500, 0.010, 0.030, 'black', 'nose'], [0.380, 0.485, 0.010, 0.030, 'black', 'nose'], [0.420, 0.470, 0.010, 0.030, 'black', 'nose']],
      fins: [[0.10, 0.305, 0.450, 0.036, 'black', 'nose'], [0.22, 0.305, 0.450, 0.036, 'black', 'nose'], [0.34, 0.305, 0.450, 0.036, 'black', 'nose']], badge: [0.780, 0.047], chin: [0.186, 0.80, 0.050, 0.016], board: [0.835, 0.212, 1.66, 0.100, 0.046, 'base'], flap: 'third', tow: [0.40, 0.42],
      mirror: [0.968, 1.088, 0.600, 0.190, 0.128, 'accent'], handles: [[-0.150, 0.905], [-0.905, 0.930]], handleLook: 'black', catches: [['top', 1.700, 0.455, 'bonnet', 0.5], ['rear', 0.485, 0.930, '', 0]], pulls: [[0.735, 0.955], [0.690, 0.945]], wipers: [[[0.590, 1.082], [0.050, 1.066], [0.120, 1.020]], [[-0.020, 1.066], [-0.530, 1.080], [-0.420, 1.022]]], aerial: [0.0, -1.08],
      extra(S, B, { T, scoop, foil, spot, rbox, turn, aim }) {
        for (const m of [1, -1]) { const [hood, face, throat] = scoop(S, { x: m * 0.175, z0: 0.14, z1: -0.36, w: 0.31, h: 0.066 }); T.one(hood, 'base'); T.one(face, 'base'); T.one(throat, 'black'); T.one(rbox(0.28, 0.004, 0.24, m * 0.175, spot(S, 'top', 0.0, 0.175).p[1] + 0.002, 0.01, 0.001, 1), 'black'); } // roof intakes for the engine behind the seats
        const y = (x) => spot(S, 'top', -1.50, Math.abs(x)).p[1]; T.one(foil(-0.60, 0.60, 14, (x) => { const h = y(Math.min(Math.abs(x), 0.56)); return [[-1.47, h - 0.004], [-1.56, h + 0.016], [-1.74, h + 0.026], [-1.93, h + 0.020], [-1.945, h + 0.036], [-1.962, h + 0.034], [-1.952, h - 0.004], [-1.76, h - 0.002], [-1.58, h - 0.012]]; }), 'second', 'wing'); T.two(foil(0.598, 0.612, 1, () => { const h = y(0.56); return [[-1.60, h + 0.020], [-1.74, h + 0.040], [-1.955, h + 0.052], [-1.975, h + 0.045], [-1.955, h - 0.050], [-1.80, h - 0.055], [-1.64, h - 0.005]]; }), 'base', 'wing'); T.two(rbox(0.010, 0.07, 0.10, 0.30, y(0.30) - 0.030, -1.70, 0.004, 1), 'black', 'wing'); // spoiler over the tailgate
        for (const x of [-0.375, -0.265]) { T.one(aim(turn([[0.044, -0.30], [0.044, -0.004], [0.042, 0], [0.039, -0.004], [0.038, -0.28]], 22), [x, 0.345, -2.03], [0, 0, -1]), 'burnt'); T.one(aim(turn([[0.039, -0.27], [0, -0.26]], 14), [x, 0.345, -2.03], [0, 0, -1]), 'black'); }
      },
    },
    lay: {
      windscreen: shape(both([[0.50, 1.425], [0.555, 1.405], [0.672, 1.055], [0.45, 1.030]]), 0.045), rearscreen: shape(both([[0.47, 1.365], [0.53, 1.345], [0.60, 1.085], [0.40, 1.070]]), 0.05),
      door: shape([[0.745, 1.040], [0.265, 1.372], [-0.225, 1.392], [-0.265, 1.045]], 0.035), back: shape([[-0.345, 1.045], [-0.310, 1.393], [-0.930, 1.380], [-1.005, 1.060]], 0.055), quarter: shape([[-1.075, 1.062], [-1.000, 1.378], [-1.300, 1.350], [-1.440, 1.085]], 0.06),
      head: shape([[0.500, 0.715], [0.515, 0.862], [0.800, 0.885], [0.880, 0.800], [0.845, 0.700]], 0.035), stop: shape([[0.620, 0.720], [0.600, 1.000], [0.760, 1.010], [0.880, 0.930], [0.900, 0.720]], 0.035),
      grille: shape(both([[0.455, 0.860], [0.440, 0.700]]), 0.03), intake: shape(both([[0.46, 0.455], [0.54, 0.300]]), 0.03), fog: shape([[0.640, 0.330], [0.640, 0.420], [0.790, 0.440], [0.770, 0.350]], 0.03), scuttle: shape([[1.265, 0.27], [1.165, 0.31], [1.165, -0.31], [1.265, -0.27]], 0.02),
    },
    lie: { windscreen: 'front', rearscreen: 'rear', door: 'side', back: 'side', quarter: 'side', head: 'front', stop: 'rear', grille: 'front', intake: 'front', fog: 'front', scuttle: 'top' }, reach: { windscreen: 0.2, stop: 1.665, scuttle: 0.8 },
    panels: { bonnet: SEEN.top(shape([[1.050, 0.70], [1.845, 0.655], [1.845, -0.655], [1.050, -0.70]], 0.06), 0.75), nose: SEEN.side(shape([[1.56, 0.0], [1.60, 0.610], [1.86, 0.662], [2.2, 0.670], [2.2, 0.0]]), -1), tail: SEEN.side(shape([[-1.56, 0.0], [-1.62, 0.640], [-2.2, 0.655], [-2.2, 0.0]]), -1) },
  },
  // Lauziere: a low five-door hatch whose short, sloping bonnet runs on into the windscreen
  compact: {
    zf: 1.99, zr: -1.97, zn: 1.26, zt: -1.32, nf: 2.7, nr: 3.4, core: 0.55, seam: [0.48, 0.58], belt: 0.92,
    nose: [[0.10, 1.83], [0.18, 1.90], [0.28, 1.955], [0.40, 1.985], [0.50, 1.99], [0.60, 1.970], [0.68, 1.930], [0.76, 1.870], [0.86, 1.77], [0.96, 1.64]],
    tail: [[0.10, -1.76], [0.22, -1.86], [0.36, -1.94], [0.50, -1.97], [0.60, -1.965], [0.67, -1.925], [0.80, -1.905], [0.95, -1.865], [1.10, -1.80], [1.2, -1.72]],
    wid: [[-2.0, 0.79], [-1.5, 0.815], [-0.6, 0.800], [0.5, 0.800], [1.4, 0.820], [2.0, 0.80]],
    side: [[0.10, 0.925], [0.20, 0.96], [0.32, 0.985], [0.50, 1.0], [0.64, 1.0], [0.80, 0.985], [0.92, 0.955], [1.05, 0.91]],
    top: [[-1.97, 0.885], [-1.80, 0.930], [-1.25, 0.965], [-0.4, 0.925], [0.5, 0.905], [1.0, 0.892], [1.3, 0.862], [1.55, 0.815], [1.75, 0.762], [1.88, 0.715], [1.99, 0.66]],
    bot: [[-1.97, 0.34], [-1.75, 0.26], [-1.3, 0.205], [1.3, 0.185], [1.75, 0.19], [1.99, 0.225]],
    drop: 0.040, soft: 0.060, dome: [],
    pads: [
      { seen: 'top', f: shape([[1.02, 0.44], [1.84, 0.25], [1.84, -0.25], [1.02, -0.44]], 0.05), d: -0.012, soft: 0.035 },
      { seen: 'front', f: shape(both([[0.360, 0.560], [0.480, 0.355]]), 0.03), d: 0.014, soft: 0.018 }, { seen: 'front', f: shape([[0.560, 0.505], [0.640, 0.265], [0.90, 0.265], [0.90, 0.505]], 0.04), d: -0.020, soft: 0.022 },
      { seen: 'rear', f: shape(both([[0.300, 0.865], [0.270, 0.725]]), 0.03), d: -0.024, soft: 0.016 }, { seen: 'rear', f: shape(both([[0.55, 0.470], [0.46, 0.280]]), 0.04), d: -0.026, soft: 0.022 },
    ],
    crease: [{ y0: 0.800, y1: 0.690, z0: -0.85, z1: 0.90, d: 0.012, r: 0.014 }, { y0: 0.40, y1: 0.37, z0: -0.75, z1: 0.75, d: 0.016, w: 0.07 }],
    arches: [{ z: 1.27, dir: -1, h: 0.50, l: 0.68, p: 2.2, b: 0.110, e: 0.16, fade: 0.35, lose: 0.15 }, { z: -1.27, dir: 1, h: 0.61, l: 0.80, p: 2.3, b: 0.118, e: 0.145, fade: 0.35, lose: 0.10 }],
    roof: [[-1.9, 1.215], [-1.5, 1.302], [-1.0, 1.362], [-0.5, 1.390], [-0.1, 1.395], [0.3, 1.366], [0.6, 1.315], [0.9, 1.24]], gw: [[-1.85, 0.60], [-1.5, 0.670], [-1.0, 0.730], [-0.4, 0.755], [0.4, 0.748], [0.8, 0.715], [1.15, 0.67]],
    lean: 0.36, barrel: 0.018, crown: 0.045, screen: { z: 1.07, s: 1.62, c: 0.17, b: 0.35 }, rear: { z: -1.86, s: 0.66, c: 0.09 }, kRoof: 0.13, kPost: 0.075, kBelt: 0.035,
    eye: [0.33, 1.13, -0.22], hoop: -0.58, stay: -1.42, hinge: [1.04, 0.95], rim: 'six',
    cab: { z1: 1.06, zw: 0.30, zr: -1.58, z0: -1.84, roof: [[-1.84, 0.94], [-1.58, 1.24], [-0.8, 1.345], [0.0, 1.355], [0.30, 1.315], [0.66, 1.12], [1.06, 0.915]], wb: 0.745, wr: 0.60, sides: [[-0.24, 0.66], [-1.10, -0.33]] },
    archR: 0.385, wells: [1.27, -1.27], strip: 1.262, stripR: [1.050, 0.075], plate: [-0.660, 1.115, 0.06], hatch: [[0.265, 1.000], [0.225, 1.110], [0.010, 1.110], [0.010, 1.000]], sill: [0.955, 0.690],
    pane: { windscreen: [-0.75, 1.39, 1.5, 0.5], left: [1.00, 1.35, -2.5, 0.44], right: [-1.50, 1.35, 2.5, 0.44], rearscreen: [0.75, 1.32, -1.5, 0.48], head: [0.38, 0.90, 0.55, 0.40], stop: [0.49, 1.00, 0.42, 0.50] },
    seams: [
      ['side', [[0.575, 1.148], [0.585, 0.940], [0.640, 0.800], [0.652, 0.640], [0.640, 0.420], [0.612, 0.290], [0.580, 0.246], [-0.268, 0.242], [-0.304, 0.285], [-0.308, 0.950], [-0.271, 1.332], [0.258, 1.302], [0.575, 1.148]]], ['side', [[-0.304, 0.285], [-0.340, 0.242], [-0.700, 0.246], [-0.742, 0.315], [-0.790, 0.500], [-0.900, 0.710], [-1.020, 0.860], [-1.130, 0.985], [-1.142, 1.075], [-1.085, 1.165], [-0.765, 1.302], [-0.271, 1.332]]],
      ['side', [[1.612, 0.585], [1.700, 0.598], [1.790, 0.620]]], ['side', [[-1.632, 0.612], [-1.760, 0.620]]], ['front', [[0.41, 0.668], [0.36, 0.674], [0.0, 0.680]]], ['rear', [[0.88, 0.624], [0.60, 0.622], [0.0, 0.622]]], ['rear', [[0.500, 0.660], [0.505, 0.900], [0.610, 0.985], [0.545, 1.255], [0.30, 1.276], [0, 1.280]]], ['rear', [[0.500, 0.660], [0.500, 0.622]]],
      ['top', [[1.090, 0.668], [1.500, 0.662], [1.625, 0.605], [1.745, 0.500], [1.808, 0.380], [1.824, 0.200], [1.826, 0.0]]], ['top', [[1.090, 0.668], [1.090, 0.58]]], ['top', [[1.040, 0.0], [1.025, 0.30], [0.985, 0.52], [0.950, 0.650]]],
    ],
    pins: [['side', 1.665, 0.570, 0.0075], ['side', -1.690, 0.592, 0.0075], ['front', 0.22, 0.655, 0.0065], ['rear', 0.30, 0.600, 0.0075], ['rear', 0.70, 0.602, 0.0075], ['side', 0.88, 0.265, 0.007], ['side', -0.88, 0.268, 0.007]],
    fit: {
      holes: [['head', 0.095, ['#9aa1a8', 0.28, 0.7], ['#5d646b', 0.34, 0.6], ''], ['grille', 0.055, 'black', 'black', ''], ['intake', 0.075, 'black', 'black', 'nose'], ['fog', 0.060, 'black', 'black', 'nose'], ['scuttle', 0.028, 'black', 'black', ''], ['stop', 0.055, 'gloss', ['#2c0605', 0.25, 0.3], '']],
      lamps: [[0.590, 0.690, 0.064, 0.10], [0.738, 0.712, 0.056, 0.30]], blink: [[0.838, 0.735, 0.038, 0.052]], rears: [[0.605, 0.800, 0.046, 'white'], [0.592, 0.700, 0.048, 'amber'], [0.760, 0.758, 0.072, 'red']],
      slats: [[0.606, 0.340, 0.008, 0.022, 'gloss', ''], [0.623, 0.345, 0.012, 0.010, 'chrome', ''], [0.641, 0.340, 0.008, 0.022, 'gloss', ''], [0.283, 0.53, 0.008, 0.030, 'black', 'nose'], [0.312, 0.51, 0.008, 0.030, 'black', 'nose']],
      fins: [[0.12, 0.262, 0.335, 0.036, 'black', 'nose'], [0.26, 0.262, 0.335, 0.036, 'black', 'nose'], [0.40, 0.262, 0.335, 0.036, 'black', 'nose']], badge: [0.640, 0.044], chin: [0.172, 0.78, 0.055, 0.016], board: [0.808, 0.196, 1.66, 0.105, 0.048, 'third'], flap: 'accent', tow: [0.42, 0.44],
      mirror: [0.930, 1.020, 0.575, 0.190, 0.125, 'accent'], handles: [[-0.155, 0.850], [-0.830, 0.875]], handleLook: 'base', catches: [['top', 1.600, 0.430, 'bonnet', 0.5], ['rear', 0.400, 0.900, '', 0], ['side', 0.655, 0.320, '', 1.57]], pulls: [[0.625, 0.895], [0.585, 0.880]], wipers: [[[0.560, 1.000], [0.030, 0.990], [0.110, 0.945]], [[-0.040, 0.990], [-0.545, 1.000], [-0.440, 0.945]]], aerial: [0.0, -0.60],
      extra(S, B, { T, scoop, foil, spot, rbox, turn, aim }) {
        const [hood, face, throat] = scoop(S, { x: 0, z0: 0.13, z1: -0.42, w: 0.54, h: 0.058 }), y = (z, x = 0) => spot(S, 'top', z, Math.abs(x)).p[1]; T.one(hood, 'accent'); T.one(face, 'accent'); T.one(throat, 'black'); T.one(rbox(0.016, 0.050, 0.30, 0, y(0.0) + 0.018, -0.03, 0.004, 1), 'accent'); T.one(rbox(0.50, 0.004, 0.24, 0, y(0.0) + 0.002, 0.0, 0.001, 1), 'black'); // one wide intake with a rib in the middle
        const ease = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }, H = (x) => { const a = Math.abs(x); return 1.352 - 0.016 * (a / 0.5) ** 2 - 0.105 * ease((a - 0.485) / 0.145); }; // the wing stands on two struts, its ends turn down to the roof
        T.one(foil(-0.630, 0.630, 30, (x) => { const h = H(x), b = 0.05 * ease((Math.abs(x) - 0.52) / 0.11); return [[-1.470 - b, h - 0.004], [-1.490 - b, h + 0.012], [-1.620, h + 0.024], [-1.800, h + 0.018], [-1.872, h + 0.032], [-1.886, h + 0.027], [-1.880, h + 0.000], [-1.780, h - 0.006], [-1.560, h - 0.010]]; }), 'accent', 'wing');
        for (const x of [0.27]) T.two(foil(x - 0.006, x + 0.006, 1, () => [[-1.545, y(-1.545, x) - 0.01], [-1.560, H(x)], [-1.700, H(x)], [-1.660, y(-1.660, x) - 0.03]]), 'black', 'wing');
        T.one(aim(turn([[0.052, -0.30], [0.052, -0.004], [0.050, 0], [0.047, -0.004], [0.046, -0.28]], 26).scale(1.25, 0.86, 1), [-0.330, 0.318, -2.02], [0, 0, -1]), 'burnt'); T.one(aim(turn([[0.047, -0.27], [0, -0.26]], 14).scale(1.25, 0.86, 1), [-0.330, 0.318, -2.02], [0, 0, -1]), 'black');
      },
    },
    lay: {
      windscreen: shape(both([[0.47, 1.338], [0.525, 1.318], [0.655, 0.975], [0.44, 0.950]]), 0.045), rearscreen: shape(both([[0.43, 1.232], [0.50, 1.212], [0.575, 0.995], [0.42, 0.962]]), 0.05),
      quarter: shape([[0.930, 0.955], [0.610, 1.100], [0.610, 0.955]], 0.018), door: shape([[0.545, 0.955], [0.545, 1.130], [0.250, 1.275], [-0.230, 1.306], [-0.270, 0.955]], 0.030), back: shape([[-0.345, 0.958], [-0.310, 1.305], [-0.750, 1.277], [-1.060, 1.145], [-1.110, 1.068], [-1.020, 0.985]], 0.035),
      head: shape([[0.410, 0.678], [0.500, 0.722], [0.700, 0.782], [0.835, 0.795], [0.885, 0.735], [0.850, 0.620], [0.640, 0.580], [0.440, 0.612]], 0.025), stop: shape([[0.520, 0.640], [0.540, 0.850], [0.700, 0.885], [0.860, 0.840], [0.900, 0.640]], 0.035),
      grille: shape(both([[0.350, 0.655], [0.330, 0.592]]), 0.02), intake: shape(both([[0.50, 0.335], [0.56, 0.262]]), 0.02), fog: shape([[0.665, 0.300], [0.655, 0.330], [0.700, 0.470], [0.775, 0.480], [0.755, 0.315]], 0.015), scuttle: shape([[1.300, 0.46], [1.175, 0.50], [1.175, -0.50], [1.300, -0.46]], 0.02),
    },
    lie: { windscreen: 'front', rearscreen: 'rear', door: 'side', back: 'side', quarter: 'side', head: 'front', stop: 'rear', grille: 'front', intake: 'front', fog: 'front', scuttle: 'top' }, reach: { windscreen: 0.2, stop: 1.60, scuttle: 0.75 },
    panels: { bonnet: SEEN.top(shape([[1.090, 0.668], [1.500, 0.662], [1.625, 0.605], [1.745, 0.500], [1.808, 0.380], [1.824, 0.200], [1.824, -0.200], [1.808, -0.380], [1.745, -0.500], [1.625, -0.605], [1.500, -0.662], [1.090, -0.668]], 0.03), 0.66), nose: SEEN.side(shape([[1.60, 0.0], [1.61, 0.585], [1.80, 0.622], [1.90, 0.668], [2.2, 0.675], [2.2, 0.0]]), -1), tail: SEEN.side(shape([[-1.58, 0.0], [-1.63, 0.612], [-2.2, 0.622], [-2.2, 0.0]]), -1) },
  },
};
for (const S of Object.values(SKINS)) { S.out = {}; for (const k in S.lay) S.out[k] = SEEN[S.lie[k]](S.lay[k], S.reach[k]); }

// every texel of the livery belongs to one of five views of the car, each drawn as it is seen from outside. Metres to pixels:
export const ATLAS = { W: 2048, H: 2352, L: 4.12, sx: 2048 / 4.12, side: 616, y0: 0.12, y1: 1.36, top: 720, x: 0.96, end: 400, e0: 0.10, e1: 1.34 };
const LEFT = 0, RIGHT = 1, TOP = 2, FRONT = 3, REAR = 4;
export const place = (c, x, y, z, o) => { const A = ATLAS; if (c === LEFT || c === RIGHT) { o[0] = (c === LEFT ? A.L / 2 - z : z + A.L / 2) * A.sx; o[1] = c * A.side + (A.y1 - y) / (A.y1 - A.y0) * A.side; } else if (c === TOP) { o[0] = (A.L / 2 - z) * A.sx; o[1] = 2 * A.side + (x + A.x) / (2 * A.x) * A.top; } else { o[0] = (c === FRONT ? x + A.x : A.x - x) / (2 * A.x) * A.W / 2 + (c === REAR ? A.W / 2 : 0); o[1] = 2 * A.side + A.top + (A.e1 - y) / (A.e1 - A.e0) * A.end; } return o; };
export const viewOf = (nx, ny, nz, y, z) => (z > 1.3 && nz > 0.58 && y < 1.02 ? FRONT : z < -1.3 && nz < -0.52 ? REAR : ny > (z > 0.95 || y > 1.345 ? 0.70 : y < 1.02 ? 0.93 : 0.82) ? TOP : nx >= 0 ? LEFT : RIGHT);

// folds in the metal: edges of the mesh are laid along them, or the reflections turn ragged there
function guides(S) {
  const G = []; for (const a of S.arches) for (const r0 of [1, 1 - a.e]) G.push((x, y, z) => { const u = (z - a.z) * a.dir; if (x < 0.5 || u < -a.fade - 0.3) return 1; const v = Math.max(y - AXLE, 0) / a.h, w = u > 0 ? u / a.l : 0; return ((v ** a.p + w ** a.p) ** (1 / a.p) - r0) * 0.55; });
  for (const c of S.crease) if (!c.w) for (const k of [-1, 0, 1]) G.push((x, y, z) => (x < 0.5 || z < c.z0 - 0.1 || z > c.z1 + 0.1 ? 1 : y - (c.y0 + (c.y1 - c.y0) * (z - c.z0) / (c.z1 - c.z0)) + k * c.r)); for (const q of S.pads || []) if (q.soft < 0.03) for (const k of [-0.8, 0, 0.8]) { const lim = { side: (x) => x < 0.45, front: (x, y, z) => z < 1.1, rear: (x, y, z) => z > -1.1, top: (x, y) => y < 0.62 }[q.seen]; G.push((x, y, z) => (lim(x, y, z) ? 1 : (q.seen === 'side' ? q.f(z, y) : q.seen === 'top' ? q.f(z, x) : q.f(x, y)) + k * q.soft)); }
  return G;
}
// cut the skin up: paint by panel, glass, lamp covers and the edges of every opening, both halves
export function build(S, o = {}) {
  const F = S.F ||= field(S), M = new Mesh(F, lattice(S, F, o.half || 42, o.gap || 0.070, o.ends || 8)), R = S.archR, wells = S.wells.map((c) => (x, y, z) => Math.max(y > AXLE ? hyp(z - c, y - AXLE) - R : Math.abs(z - c) - R, 0.50 - x)), names = Object.keys(S.out), H = [...wells, ...names.map((k) => S.out[k])], pn = Object.keys(S.panels), E = [...H, ...pn.map((k) => S.panels[k])];
  const G = o.plain ? [] : guides(S); for (const L of o.fine || [0.03, 0.018, 0.012]) M.refine(L > 0.02 ? [...H, ...G.slice(S.arches.length * 2)] : H, L); for (const h of [...E, ...G]) M.cut(h); if (!o.plain) for (const L of [0.034, 0.024]) M.refine([], L, 0, 0.978, G);
  const T = M.t, set = {}, who = new Int8Array(T.length / 3); for (let i = 0; i < T.length; i += 3) { const [x, y, z] = M.mid(i); let k = H.findIndex((h) => h(x, y, z) < 0); if (k < 0) { k = 100; for (let j = 0; j < pn.length; j++) if (S.panels[pn[j]](x, y, z) < 0) { k = 101 + j; break; } } who[i / 3] = k; const id = k >= 100 ? (k === 100 ? 'body' : pn[k - 101]) : k < wells.length ? 'well' : names[k - wells.length]; (set[id] ||= []).push(T[i], T[i + 1], T[i + 2]); }
  // edges between an opening and the rest, as chains of corners with the opening on the left
  const edge = new Map(), rim = {}; for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3; e++) { const a = T[i + e], b = T[i + (e + 1) % 3], k = M.key(a, b), w = who[i / 3], q = edge.get(k); if (!q) edge.set(k, [w, a, b]); else if (q[0] !== w && (q[0] < 100 || w < 100)) { const [hole, u, v] = w < 100 ? [w, a, b] : [q[0], q[1], q[2]], id = hole < wells.length ? 'well' + hole : names[hole - wells.length]; (rim[id] ||= []).push(u, v); if (w < 100 && q[0] < 100) (rim[q[0] < wells.length ? 'well' + q[0] : names[q[0] - wells.length]] ||= []).push(q[1], q[2]); } }
  const panel = (x, y, z) => { for (const k of pn) if (S.panels[k](x, y, z) < 0) return k; return 'body'; }; return { S, F, M, set, rim, panel };
}
// ---------- finished meshes
const _o = [0, 0], _g = [];
class Out { // corners and faces of one mesh
  constructor() { this.P = []; this.N = []; this.U = []; this.X = []; this.at = {}; }
  v(x, y, z, a, b, c, u, w) { this.P.push(x, y, z); this.N.push(a, b, c); this.U.push(u, w); return this.P.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.X), 1)); return g; }
}
const LIP = { well: 0.050, windscreen: 0.012, rearscreen: 0.012, door: 0.012, back: 0.012, quarter: 0.012 }; // how far the paint folds inwards at an opening
export function shell(B) { // the painted skin; bonnet, nose and tail lie in one piece each, so that they can come off
  const { M, set, rim } = B, o = new Out(), p = M.p, n = M.n, A = ATLAS, to = new Map(), uv = (c, x, y, z) => { place(c, x, y, z, _o); _o[0] /= A.W; _o[1] = 1 - _o[1] / A.H; return _o; };
  const corner = (v, c, m) => { const k = v * 10 + c * 2 + (m > 0 ? 1 : 0); let j = to.get(k); if (j === undefined) { const x = p[v * 3] * m, y = p[v * 3 + 1], z = p[v * 3 + 2]; uv(c, x, y, z); to.set(k, j = o.v(x, y, z, n[v * 3] * m, n[v * 3 + 1], n[v * 3 + 2], _o[0], _o[1])); } return j; }, parts = {};
  for (const id of ['body', 'bonnet', 'nose', 'tail']) { const I = set[id] || [], at = o.X.length; for (const m of [1, -1]) for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], nx = (n[a * 3] + n[b * 3] + n[c * 3]) / 3 * m, ny = (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) / 3, nz = (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]) / 3, y = (p[a * 3 + 1] + p[b * 3 + 1] + p[c * 3 + 1]) / 3, z = (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3, w = viewOf(nx, ny, nz, y, z), q = m > 0 ? [a, b, c] : [a, c, b]; for (const v of q) o.X.push(corner(v, w, m)); }
    for (const r in rim) { const well = r.startsWith('well'), d = LIP[well ? 'well' : r]; if (!d) continue; const E = rim[r]; for (let i = 0; i < E.length; i += 2) { const a = E[i] * 3, b = E[i + 1] * 3, y = (p[a + 1] + p[b + 1]) / 2, z = (p[a + 2] + p[b + 2]) / 2, x = (p[a] + p[b]) / 2, own = B.panel(x, y, z); if (own !== id) continue; for (const m of [1, -1]) { const w = viewOf(n[a] * m, n[a + 1], n[a + 2], y, z), D = (v) => (well ? [-m, 0, 0] : [-n[v] * m, -n[v + 1], -n[v + 2]]), P = (v) => [p[v] * m, p[v + 1], p[v + 2]], A0 = P(a), B0 = P(b), da = D(a), db = D(b), t = [B0[0] - A0[0], B0[1] - A0[1], B0[2] - A0[2]], q = [t[1] * da[2] - t[2] * da[1], t[2] * da[0] - t[0] * da[2], t[0] * da[1] - t[1] * da[0]], l = (hyp(...q) || 1) * m, k = [], c = []; uv(w, ...A0); c.push([..._o]); uv(w, ...B0); c.push([..._o]); for (const [Q, e, u] of [[A0, 0, c[0]], [B0, 0, c[1]], [[A0[0] + da[0] * d, A0[1] + da[1] * d, A0[2] + da[2] * d], 0, c[0]], [[B0[0] + db[0] * d, B0[1] + db[1] * d, B0[2] + db[2] * d], 0, c[1]]]) k.push(o.v(Q[0], Q[1], Q[2], q[0] / l, q[1] / l, q[2] / l, u[0], u[1])); if (m > 0) o.X.push(k[0], k[1], k[2], k[1], k[3], k[2]); else o.X.push(k[0], k[2], k[1], k[1], k[2], k[3]); } } }
    if (id !== 'body') parts[id] = [at, o.X.length - at]; }
  const g = o.geo(); g.userData.parts = parts; g.setAttribute('aDm', new THREE.BufferAttribute(new Float32Array(o.P.length / 3), 1)); return g;
}
// glass and lamp covers share one sheet: windscreen, left side, right side, rear screen, head and tail lamp covers. [left, top, width, height] in pixels; the metres each one shows stand in the skin: S.pane
export const PANE = { N: 1024, windscreen: [0, 0, 1024, 340], left: [0, 344, 1024, 180], right: [0, 528, 1024, 180], rearscreen: [0, 712, 560, 180], head: [568, 712, 220, 160], stop: [796, 712, 160, 190] };
export const pane = (S, id, u, v) => { const q = PANE[id], m = S.pane[id]; return [q[0] + (u - m[0]) / m[2] * q[2], q[1] + (m[1] - v) / m[3] * q[3]]; };
export function glazing(B, plain) { // plain: without the extra points that make reflections run smoothly, for cars far away
  const { M, set } = B, o = new Out(), p = M.p, n = M.n, L = []; for (const id of ['windscreen', 'rearscreen', 'door', 'back', 'quarter', 'head', 'stop']) { const cover = id === 'head' || id === 'stop', deep = cover ? 0.001 : 0.007, I = cover || plain ? set[id] || [] : M.halve(set[id] || []); for (const m of [1, -1]) { const to = new Map(); for (let i = 0; i < I.length; i += 3) for (const v of m > 0 ? [I[i], I[i + 1], I[i + 2]] : [I[i], I[i + 2], I[i + 1]]) { let j = to.get(v); if (j === undefined) { const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], [a, b, c] = [n[v * 3], n[v * 3 + 1], n[v * 3 + 2]], w = id === 'windscreen' || id === 'rearscreen' ? pane(B.S, id, x * m, y) : cover ? pane(B.S, id, x, y) : pane(B.S, m > 0 ? 'left' : 'right', z, y); to.set(v, j = o.v((x - a * deep) * m, y - b * deep, z - c * deep, a * m, b, c, w[0] / PANE.N, 1 - w[1] / PANE.N)); L.push(id === 'head' ? (m > 0 ? 0 : 1) : id === 'stop' ? (m > 0 ? 2 : 3) : 9); } o.X.push(j); } } }
  const g = o.geo(); g.setAttribute('aLm', new THREE.Float32BufferAttribute(L, 1)); return g;
}
// plain triangles of a set, both halves: straight in by `deep`, or along dir
export function patch(B, id, deep = 0, dir = null) { const M = B.M, I = B.set[id] || [], to = new Map(), P = [], N = [], X = []; for (const v of I) { let j = to.get(v); if (j === undefined) { to.set(v, j = to.size); const n = [M.n[v * 3], M.n[v * 3 + 1], M.n[v * 3 + 2]], d = dir || [-n[0], -n[1], -n[2]]; P.push(M.p[v * 3] + d[0] * deep, M.p[v * 3 + 1] + d[1] * deep, M.p[v * 3 + 2] + d[2] * deep); N.push(...n); } X.push(j); } return mirror(P, N, X); }
function mirror(P, N, I) { const n = P.length / 3, m = I.length, p = new Float32Array(n * 6), q = new Float32Array(n * 6), x = new Uint32Array(m * 2); p.set(P); q.set(N); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { p[(n + i) * 3 + k] = k ? P[i * 3 + k] : -P[i * 3]; q[(n + i) * 3 + k] = k ? N[i * 3 + k] : -N[i * 3]; } for (let i = 0; i < m; i += 3) { x[i] = I[i]; x[i + 1] = I[i + 1]; x[i + 2] = I[i + 2]; x[m + i] = I[i] + n; x[m + i + 1] = I[i + 2] + n; x[m + i + 2] = I[i + 1] + n; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setIndex(new THREE.BufferAttribute(x, 1)); return g; }
// the wall that runs inwards from the edge of an opening. dir: fixed direction, or straight in
export function wall(B, id, deep, dir = null) { const M = B.M, E = B.rim[id] || [], P = [], N = [], I = []; for (let i = 0; i < E.length; i += 2) { const a = E[i] * 3, b = E[i + 1] * 3, p = M.p, n = M.n, k = P.length / 3, A = [p[a], p[a + 1], p[a + 2]], C = [p[b], p[b + 1], p[b + 2]], d = (v) => dir || [-n[v], -n[v + 1], -n[v + 2]], da = d(a), db = d(b), t = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], q = [t[1] * da[2] - t[2] * da[1], t[2] * da[0] - t[0] * da[2], t[0] * da[1] - t[1] * da[0]], l = hyp(...q) || 1; P.push(...A, ...C, A[0] + da[0] * deep, A[1] + da[1] * deep, A[2] + da[2] * deep, C[0] + db[0] * deep, C[1] + db[1] * deep, C[2] + db[2] * deep); for (let j = 0; j < 4; j++) N.push(q[0] / l, q[1] / l, q[2] / l); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } return mirror(P, N, I); }

export function skin(S, { half = 60, gap = 0.052, ends = 11 } = {}) {
  const F = S.F ||= field(S), M = new Mesh(F, lattice(S, F, half, gap, ends)); return M;
}
export function raw(M) { // both halves, without cuts: for looking at the shape
  const n = M.p.length / 3, P = new Float32Array(n * 6), N = new Float32Array(n * 6), I = new Uint32Array(M.t.length * 2); P.set(M.p); N.set(M.n); for (let i = 0; i < n; i++) { P[(n + i) * 3] = -M.p[i * 3]; P[(n + i) * 3 + 1] = M.p[i * 3 + 1]; P[(n + i) * 3 + 2] = M.p[i * 3 + 2]; N[(n + i) * 3] = -M.n[i * 3]; N[(n + i) * 3 + 1] = M.n[i * 3 + 1]; N[(n + i) * 3 + 2] = M.n[i * 3 + 2]; } const m = M.t.length; for (let i = 0; i < m; i += 3) { I[i] = M.t[i]; I[i + 1] = M.t[i + 1]; I[i + 2] = M.t[i + 2]; I[m + i] = M.t[i] + n; I[m + i + 1] = M.t[i + 2] + n; I[m + i + 2] = M.t[i + 1] + n; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
