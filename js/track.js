// Track geometry: closed spline -> uniform samples, projection, surface height, racing line.
// No rendering code in here so it can also run in Node (see tools/).
import { Ground, layGround } from './ground.js';
import { layRun, lineRun, nearest } from './run.js';
import { pools } from './neon-map.js';

export const BERM_H = 1.05;          // snow wall height, m
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Snow wall cross-section: e = metres past the edge of the ice.
export function bermProfile(e) {
  if (e <= 0) return 0;
  if (e < 0.9) return BERM_H * smooth(e / 0.9);
  return BERM_H;
}

// What a wheel feels out there: it digs into the bank and rides up only a little, or a brush with the wall would fire the car into the air.
export const climb = (e) => (e <= 0 ? 0 : 0.20 * smooth(e / 1.3));

// Cheap smooth 2D value noise, deterministic.
function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * (vnoise(x * f, z * f) - 0.5); a *= 0.5; f *= 2.03; }
  return s * 2;
}

export class Track {
  constructor(def) {
    this.def = def;
    if (def.run) { layRun(this, def); layGround(this, def, this.sAt); lineRun(this); return; } // from a mountain top to the valley, not a lap (run.js)
    this.#sample(def);
    this.#line();
    if (def.film) pools(this); // where the rain stands
  }

  #sample(def) {
    const P = def.pts, m = P.length;
    // dense Catmull-Rom (centripetal-ish through uniform parameter is fine for even points)
    const dense = [];
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < m; i++) {
      const p0 = P[(i + m - 1) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        dense.push([0, 1, 2].map((j) => cr(p0[j], p1[j], p2[j], p3[j], t)));
      }
    }
    let L = 0; const cum = [0];
    for (let i = 0; i < dense.length; i++) {
      const a = dense[i], b = dense[(i + 1) % dense.length];
      L += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(L);
    }
    const n = Math.round(L), ds = L / n;
    this.n = n; this.ds = ds; this.length = L;
    const px = new Float64Array(n), pz = new Float64Array(n), py = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
      const a = dense[j], b = dense[(j + 1) % dense.length];
      px[i] = a[0] + (b[0] - a[0]) * t; pz[i] = a[1] + (b[1] - a[1]) * t; py[i] = a[2] + (b[2] - a[2]) * t;
    }
    const relax = (arr, it, w) => { for (let q = 0; q < it; q++) { const c = arr.slice(); for (let i = 0; i < n; i++) arr[i] = c[i] * (1 - w) + 0.5 * w * (c[(i + 1) % n] + c[(i + n - 1) % n]); } };
    relax(px, 30, 0.5); relax(pz, 30, 0.5); relax(py, def.even ?? 160, 0.5);
    const tx = new Float64Array(n), tz = new Float64Array(n), k = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz);
      tx[i] = dx / l; tz[i] = dz / l;
    }
    for (let i = 0; i < n; i++) { // signed curvature, + = left
      const a = (i + n - 2) % n, b = (i + 2) % n;
      const cr2 = tz[a] * tx[b] - tx[a] * tz[b];
      k[i] = Math.asin(clamp(cr2, -1, 1)) / (4 * ds);
    }
    relax(k, 8, 0.6);
    const bank = new Float64Array(n);
    for (let i = 0; i < n; i++) bank[i] = clamp(-k[i] * 0.55, -0.045, 0.045); // height slope per metre to the left
    relax(bank, 60, 0.6);
    const w = new Float64Array(n).fill(def.halfWidth); if (def.town || def.street) { for (let i = 0, j = 0; i < n; i++) { const s = i * ds; while (cum[j + 1] < s) j++; const a = Math.floor(j / 40), u = smooth(j / 40 - a); w[i] = (P[a][3] ?? def.halfWidth) * (1 - u) + (P[(a + 1) % m][3] ?? def.halfWidth) * u; } relax(w, 60, 0.6); }
    Object.assign(this, { px, pz, py, tx, tz, k, bank, w });
    this.sAt = (p) => cum[Math.round(p * 40) % dense.length]; layGround(this, def, this.sAt); // layout point to metres along the lap
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) { minX = Math.min(minX, px[i]); maxX = Math.max(maxX, px[i]); minZ = Math.min(minZ, pz[i]); maxZ = Math.max(maxZ, pz[i]); }
    this.bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
  }

  // Racing line: lateral offsets on knots every ~7 m, coordinate descent on curvature squared.
  #line() {
    const { n, px, pz, tx, tz, w } = this;
    const K = Math.round(n / 7), kn = new Float64Array(K), off = new Float64Array(n);
    const evalOff = (i) => {
      const u = (i / n) * K, a = Math.floor(u), t = u - a;
      const p0 = kn[(a + K - 1) % K], p1 = kn[a % K], p2 = kn[(a + 1) % K], p3 = kn[(a + 2) % K];
      // uniform B-spline: always inside the hull of its knots, so the line can't leave the ice
      return ((1 - t) ** 3 * p0 + (3 * t ** 3 - 6 * t * t + 4) * p1 + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * p2 + t ** 3 * p3) / 6;
    };
    const X = new Float64Array(n), Z = new Float64Array(n);
    const put = (i) => { off[i] = evalOff(i); X[i] = px[i] + tz[i] * off[i]; Z[i] = pz[i] - tx[i] * off[i]; };
    for (let i = 0; i < n; i++) put(i);
    const h = 4; let gentle = false;
    const cost = (from, to) => {
      let c = 0;
      for (let q = from; q <= to; q += 2) {
        const i = ((q % n) + n) % n, a = (i + n - h) % n, b = (i + h) % n;
        const ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i];
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        const k = 2 * (az * bx - ax * bz) / (la * lb * Math.hypot(ax + bx, az + bz));
        c += gentle ? k * k * 400 : la * Math.sqrt(Math.sqrt(k * k + 0.00026)) + k * k * 60;
      }
      return c;
    };
    const lim = (q) => w[Math.round(q * n / K) % n] - 1.9;
    for (const step of this.def.ground ? [-3, -1.5, -0.75, -0.3, 1.2, 0.6, 0.3, 0.12] : [2.4, 1.2, 0.6, 0.3, 0.12]) { gentle = step < 0; // newer layouts start from the smoothest line, or close hairpins trap the search
      for (let it = 0; it < 26; it++) {
        let moved = 0;
        for (let q = 0; q < K; q++) {
          const c0 = Math.round(q * n / K), from = c0 - 24, to = c0 + 24, old = kn[q];
          const upd = () => { for (let i = from + 6; i <= to - 6; i++) put(((i % n) + n) % n); };
          let best = cost(from, to), bv = old;
          for (const v of [old - step, old + step]) {
            kn[q] = clamp(v, -lim(q), lim(q)); upd();
            const c = cost(from, to); if (c < best - 1e-9) { best = c; bv = kn[q]; }
          }
          kn[q] = bv; upd(); if (bv !== old) moved++;
        }
        if (!moved) break;
      }
    }
    for (let i = 0; i < n; i++) put(i);
    this.line = off;
    const lx = new Float64Array(n), lz = new Float64Array(n), lk = new Float64Array(n);
    for (let i = 0; i < n; i++) { lx[i] = X[i]; lz[i] = Z[i]; }
    for (let i = 0; i < n; i++) {
      const q = 4, a = (i + n - q) % n, b = (i + q) % n;
      const ax = lx[i] - lx[a], az = lz[i] - lz[a], bx = lx[b] - lx[i], bz = lz[b] - lz[i];
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(ax + bx, az + bz);
      lk[i] = 2 * (az * bx - ax * bz) / (la * lb * lc);
    }
    Object.assign(this, { lx, lz, lk });
  }

  // The sample `o` further on: round again on a lap, stopping at the ends of a run.
  ix(i) { const n = this.n; return this.open ? (i < 0 ? 0 : i >= n ? n - 1 : i) : ((i % n) + n) % n; }

  // Project a world point. hint = previous index (or -1 for global search).
  project(x, z, hint = -1, out = {}) {
    const { n, px, pz, tx, tz } = this;
    let best = 1e18, bi = 0;
    if (hint < 0 && this.open) bi = nearest(this, x, z);
    else if (hint < 0) {
      for (let i = 0; i < n; i++) { const dx = x - px[i], dz = z - pz[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
    } else {
      for (let o = -7; o <= 7; o++) { const i = (hint + o + n) % n; const dx = x - px[i], dz = z - pz[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
    }
    const dx = x - px[bi], dz = z - pz[bi];
    const along = clamp(dx * tx[bi] + dz * tz[bi], -this.ds, this.ds);
    out.i = bi; out.f = along / this.ds;
    out.s = bi * this.ds + along;
    out.d = dx * tz[bi] - dz * tx[bi];
    return out;
  }

  // Smooth height at (index, fraction, lateral)
  baseHeight(i, f, d) {
    const n = this.n, t = Math.abs(f); let j = f >= 0 ? (i + 1) % n : (i + n - 1) % n; if (this.open && Math.abs(j - i) > 1) j = i;
    const y = this.py[i] * (1 - t) + this.py[j] * t, b = this.bank[i] * (1 - t) + this.bank[j] * t;
    return y + b * d;
  }
  // Washboard and ruts, metres. Tiny, but the suspension feels it.
  bumps(x, z, i = 0) { return ((vnoise(x * 0.42, z * 0.42) - 0.5) * 0.040 + (vnoise(x * 1.3 + 9, z * 1.3) - 0.5) * 0.014) * (this.mix ? this.rough[i] : 1) + (this.mix && this.weight.cobble[i] > 0.01 ? this.weight.cobble[i] * (vnoise(x * 3.1, z * 3.1 + 40) - 0.5) * 0.011 : 0); } // setts: sunk patches, and stones standing proud

  height(x, z, hint, tmp = {}) {
    const p = this.project(x, z, hint, tmp);
    const e = Math.abs(p.d) - this.w[p.i];
    return this.baseHeight(p.i, p.f, p.d) + this.bumps(x, z, p.i) + climb(e);
  }
  // Grip multiplier: the line is polished, the edges carry loose snow.
  grip(i, d) {
    const w = this.w[i], e = w - Math.abs(d);
    const off = Math.abs(d - this.line[i]);
    let g = 0.975 + 0.05 * smooth((off - 0.8) / 2.2);
    if (this.mix) g += (1 - g) * this.dry[i];
    if (e < 0.9) g *= 1 - 0.16 * smooth((0.9 - e) / 0.9);
    return g;
  }
  pointAt(s, d = 0) {
    const n = this.n; let f = this.open ? clamp(s / this.ds, 0, n - 1.001) : ((s / this.ds) % n + n) % n; const i = Math.floor(f), j = (i + 1) % n; f -= i;
    const tx = this.tx[i] * (1 - f) + this.tx[j] * f, tz = this.tz[i] * (1 - f) + this.tz[j] * f, l = Math.hypot(tx, tz);
    const x = this.px[i] * (1 - f) + this.px[j] * f + tz / l * d, z = this.pz[i] * (1 - f) + this.pz[j] * f - tx / l * d;
    return { x, z, yaw: Math.atan2(tx, tz), i, y: this.baseHeight(i, f, d) };
  }
}
Object.assign(Track.prototype, Ground);
