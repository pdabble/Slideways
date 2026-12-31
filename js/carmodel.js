// Procedural race cars. Bodies are lofted from side/plan profile curves; arches are cut by the loft itself.
// Body space: +Z nose, +X left, Y up, origin on the ground midway between the axles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';
import { detail, OPT } from './render.js';
import { TYRE, WIDE, stance } from './cars-data.js';
import { Flame } from './exhaust.js';
import { Wreck } from './wreck.js';
import { SKINS } from './silhouette.js';
import { assemble, slicks } from './moulded.js';

const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
function curve(pts) { // monotone cubic through [z, value]
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return (x) => { x = clamp(x, pts[0][0], pts[n - 1][0]); let i = 0; while (i < n - 2 && x > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * pts[i][1] + (b - 2 * a + t) * h * m[i] + (-2 * b + 3 * a) * pts[i + 1][1] + (b - a) * h * m[i + 1]; };
}

export const SHAPES = {
  hatch: {
    zf: 1.95, zr: -1.88, capF: 0.10, capR: 0.05, shoulder: 0.085, crown: 0.045, flare: 0.075, archR: 0.392, tumble: 0.05,
    top: [[-1.88, 0.90], [-1.7, 0.98], [-1.0, 0.985], [0, 0.955], [0.6, 0.93], [1.0, 0.875], [1.4, 0.80], [1.75, 0.70], [1.95, 0.58]],
    bot: [[-1.88, 0.34], [-1.65, 0.25], [-1.3, 0.19], [1.3, 0.165], [1.7, 0.15], [1.95, 0.17]],
    hw: [[-1.88, 0.76], [-1.65, 0.825], [-1.2, 0.85], [0, 0.825], [1.2, 0.85], [1.62, 0.82], [1.85, 0.745], [1.95, 0.68]],
    cab: { z1: 1.02, zw: 0.24, zr: -1.38, z0: -1.83, roof: [[-1.83, 0.965], [-1.68, 1.18], [-1.38, 1.375], [-0.7, 1.425], [0.0, 1.425], [0.24, 1.385], [0.62, 1.185], [1.02, 0.90]], wb: 0.785, wr: 0.60, sides: [[-0.44, 0.52], [-1.30, -0.54]] },
    eye: [0.30, 1.115, -0.24],
  },
  coupe: {
    zf: 1.97, zr: -1.90, capF: 0.13, capR: 0.07, shoulder: 0.12, crown: 0.055, flare: 0.085, archR: 0.396, tumble: 0.075,
    top: [[-1.90, 0.90], [-1.78, 0.955], [-1.2, 0.93], [0, 0.895], [0.6, 0.865], [1.0, 0.80], [1.4, 0.72], [1.75, 0.615], [1.97, 0.50]],
    bot: [[-1.90, 0.36], [-1.65, 0.24], [-1.3, 0.18], [1.3, 0.155], [1.7, 0.14], [1.97, 0.16]],
    hw: [[-1.90, 0.76], [-1.65, 0.84], [-1.25, 0.865], [0, 0.82], [1.2, 0.86], [1.62, 0.82], [1.85, 0.73], [1.97, 0.63]],
    cab: { z1: 1.08, zw: 0.20, zr: -0.62, z0: -1.80, roof: [[-1.80, 0.935], [-1.45, 1.05], [-1.0, 1.215], [-0.62, 1.30], [-0.1, 1.335], [0.20, 1.30], [0.62, 1.12], [1.08, 0.83]], wb: 0.775, wr: 0.56, sides: [[-0.55, 0.50], [-1.20, -0.66]] },
    eye: [0.30, 1.035, -0.26],
  },
  box: {
    zf: 1.90, zr: -1.90, capF: 0.045, capR: 0.035, shoulder: 0.045, crown: 0.025, flare: 0.012, archR: 0.40, tumble: 0.02,
    top: [[-1.90, 0.90], [-1.82, 0.93], [-1.2, 0.925], [0, 0.905], [0.6, 0.89], [1.0, 0.86], [1.5, 0.815], [1.82, 0.775], [1.90, 0.74]],
    bot: [[-1.90, 0.34], [-1.65, 0.27], [-1.3, 0.20], [1.3, 0.18], [1.7, 0.17], [1.90, 0.18]],
    hw: [[-1.90, 0.775], [-1.7, 0.80], [-1.2, 0.80], [0, 0.795], [1.2, 0.80], [1.7, 0.80], [1.84, 0.785], [1.90, 0.76]],
    cab: { z1: 0.80, zw: 0.30, zr: -0.98, z0: -1.42, roof: [[-1.42, 0.92], [-1.2, 1.16], [-0.98, 1.325], [-0.5, 1.365], [0.1, 1.365], [0.30, 1.33], [0.55, 1.12], [0.80, 0.885]], wb: 0.755, wr: 0.625, sides: [[-0.36, 0.44], [-0.98, -0.46]] },
    eye: [0.29, 1.085, -0.24],
  },
  ...SKINS, // the silhouette cars, see silhouette.js
};

function grid(P, uvs, keep, kind) { // P[s][m] = [x,y,z] -> smooth geometry
  const S = P.length, M = P[0].length, pos = [], nor = [], uv = [], idx = [], kd = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  for (let s = 0; s < S; s++) for (let m = 0; m < M; m++) {
    const p = P[s][m], s0 = P[Math.max(0, s - 1)][m], s1 = P[Math.min(S - 1, s + 1)][m], m0 = P[s][Math.max(0, m - 1)], m1 = P[s][Math.min(M - 1, m + 1)];
    a.set(s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]); b.set(m1[0] - m0[0], m1[1] - m0[1], m1[2] - m0[2]); n.crossVectors(b, a); if (n.lengthSq() < 1e-12) n.set(0, 0, s > S / 2 ? 1 : -1); n.normalize();
    pos.push(...p); nor.push(-n.x, -n.y, -n.z); uv.push(...uvs(p, s, m));
    if (s < S - 1 && m < M - 1 && (!keep || keep(s, m))) { const q = s * M + m; idx.push(q, q + 1, q + M, q + 1, q + M + 1, q + M); if (kind) { const k = kind(s, m); kd.push(k, k); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (kind) g.userData.kinds = kd;
  return g;
}
// drop the corners no face uses
function tight(g) {
  const to = new Map(), I = g.index.array, J = []; for (const v of I) { if (!to.has(v)) to.set(v, to.size); J.push(to.get(v)); } for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, out = new Float32Array(to.size * n); for (const [v, j] of to) for (let c = 0; c < n; c++) out[j * n + c] = a.array[v * n + c]; g.setAttribute(k, new THREE.BufferAttribute(out, n)); } g.setIndex(J); return g;
}
// Make sure faces wind the same way as the supplied normals; flips normals that point inward.
function orient(g, outward) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); q.fromBufferAttribute(n, i); if (q.dot(outward(a, b)) < 0) n.setXYZ(i, -q.x, -q.y, -q.z); }
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); q.fromBufferAttribute(n, ix[i]).add(c.fromBufferAttribute(n, ix[i + 1])).add(c.fromBufferAttribute(n, ix[i + 2])); if (b.dot(q) < 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  return g;
}

function bodyGeometry(S, wb) {
  const top = curve(S.top), bot = curve(S.bot), hw = curve(S.hw), ax = [wb / 2, -wb / 2], yc = 0.325, R = S.archR, NS = 14, NC = 5, NT = 9;
  const zs = []; for (let i = 0; i <= 132; i++) zs.push(lerp(S.zr, S.zf, i / 132)); for (const c of ax) for (const e of [-1, 1]) for (const f of [0.9995, 0.97, 0.92, 1.0005]) zs.push(c + e * R * f); zs.sort((a, b) => a - b);
  const section = (z) => {
    let yb = bot(z); const yt = top(z); for (const c of ax) { const d = Math.abs(z - c); if (d < R) yb = Math.max(yb, yc + Math.sqrt(R * R - d * d)); }
    yb = Math.min(yb, yt - S.shoulder - 0.012); const ys = yt - S.shoulder, w = hw(z), L = [];
    const wide = (y) => { const t = clamp((y - 0.2) / (yt - 0.2), 0, 1); let x = w * (1 - S.tumble * (2 * t - 0.75) ** 2 * (t > 0.375 ? 1 : 0.5)) + 0.010 * Math.exp(-(((y - (yt - 0.21)) / 0.035) ** 2)); for (const c of ax) { const q = Math.hypot(z - c, y - yc) - R; x += S.flare * Math.exp(-((Math.max(q, 0) / 0.13) ** 2)) * clamp((y - 0.1) / 0.25, 0, 1); } return x; };
    for (let j = 0; j <= NS; j++) { const y = lerp(yb, ys, j / NS); L.push([wide(y), y, z]); }
    const xs = wide(ys), r = S.shoulder; for (let j = 1; j <= NC; j++) { const a = j / NC * Math.PI / 2; L.push([xs - r + Math.cos(a) * r, ys + Math.sin(a) * r, z]); }
    const xt = xs - r; for (let j = 1; j <= NT; j++) { const x = xt * (1 - j / NT); L.push([x, yt + S.crown * (1 - (x / xt) ** 2), z]); }
    const out = L.map((p) => [...p]); for (let j = L.length - 2; j >= 0; j--) out.push([-L[j][0], L[j][1], L[j][2]]); return out;
  };
  const rows = zs.map(section), cap = (row, z, b, n) => { const y0 = row.reduce((s, p) => s + p[1], 0) / row.length, R = []; for (let k = 1; k <= n; k++) { const a = k / n * Math.PI / 2, s = Math.cos(a); R.push(row.map((p) => [p[0] * (0.0 + s), y0 + (p[1] - y0) * s, z + b * Math.sin(a)])); } return R; };
  const f = cap(rows[rows.length - 1], S.zf, S.capF, 7), r = cap(rows[0], S.zr, -S.capR, 6).reverse(); const P = [...r, ...rows, ...f], M = P[0].length, k1 = NS + 2, k2 = M - 1 - k1;
  const cab = S.cab, hole = (s, m) => { const z = P[s][m][2], z2 = P[s + 1][m][2], x = Math.abs(P[s][m][0]); return z > cab.z0 + 0.14 && z2 < cab.z1 - 0.20 && m > NS + NC && m < M - 1 - NS - NC && x < 2; };
  const parts = []; // three strips with their own UVs
  const low = Math.round(NS * 0.66), panel = (s, m) => { const z = (P[s][m][2] + P[s + 1][m][2]) / 2, lo = m < low || m >= M - 1 - low; return z > cab.z1 - 0.20 && z < S.zf - 0.11 && m > NS + NC && m < M - 2 - NS - NC ? 1 : z > S.zf - 0.27 && lo ? 2 : z < S.zr + 0.26 && lo ? 3 : 0; };
  const strip = (m0, m1, row) => { const g = grid(P, (p, s, m) => { const u = (p[2] + 2) / 4; if (row === 1) return [u, (1 + 0.5 + p[0] / 1.8 * 1) / 3]; const v = clamp(p[1] / 1.15, 0, 1); return [u, row === 0 ? (2 + v) / 3 : v / 3]; }, (s, m) => m >= m0 && m < m1 && !hole(s, m), panel); parts.push(tight(g)); };
  strip(0, k1, 0); strip(k1, k2, 1); strip(k2, M - 1, 2);
  const g = mergeGeometries(parts); orient(g, (p, o) => { const z = clamp(p.z, S.zr + 0.35, S.zf - 0.35); return o.set(p.x, (p.y - 0.55) * 1.2, (p.z - z) * 2); });
  const K = parts.flatMap((q) => q.userData.kinds), ix = g.index.array, by = [[], [], [], []]; for (let i = 0; i < K.length; i++) by[K[i]].push(ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]); g.setIndex(by.flat()); let at = by[0].length; g.userData.parts = {}; ['bonnet', 'nose', 'tail'].forEach((id, i) => { const c = by[i + 1].length; g.userData.parts[id] = [at, c]; at += c; });
  g.setAttribute('aDm', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g;
}
function cabGeometry(S) {
  const c = S.cab, roof = curve(c.roof), belt = curve(S.top), NS = 9, NC = 6, NT = 8, P = [], N = 64;
  for (let i = 0; i <= N; i++) { const z = lerp(c.z0, c.z1, i / N), yb = belt(z) - 0.035, yr = Math.max(roof(z), yb + 0.02), h = yr - yb, full = 0.47, k = clamp(h / full, 0, 1), end = clamp((z - c.zw) / (c.z1 - c.zw), 0, 1), endR = clamp((c.zr - z) / (c.zr - c.z0), 0, 1); const wb = c.wb - 0.07 * end ** 2 - 0.05 * endR ** 2, wr = lerp(wb - 0.02, c.wr, k), r = Math.min(0.09, h * 0.42), L = [];
    for (let j = 0; j <= NS; j++) { const t = j / NS; L.push([lerp(wb, wr + 0.012, t) + 0.018 * Math.sin(t * Math.PI), lerp(yb, yr - r, t), z]); }
    for (let j = 1; j <= NC; j++) { const a = j / NC * Math.PI / 2; L.push([wr + 0.012 - r + Math.cos(a) * r, yr - r + Math.sin(a) * r, z]); }
    const xt = wr + 0.012 - r; for (let j = 1; j <= NT; j++) { const x = xt * (1 - j / NT); L.push([x, yr + 0.022 * k * (1 - (x / xt) ** 2), z]); }
    const o = L.map((p) => [...p]); for (let j = L.length - 2; j >= 0; j--) o.push([-L[j][0], L[j][1], L[j][2]]); P.push(o); }
  const M = P[0].length, V = (m) => { const h = (M - 1) / 2, q = m <= h ? m : M - 1 - m; let v; if (q <= NS) v = q / NS * 0.34; else if (q <= NS + NC) v = 0.34 + (q - NS) / NC * 0.045; else v = 0.385 + (q - NS - NC) / NT * 0.115; return m <= h ? v : 1 - v; };
  const g = grid(P, (p, s, m) => [s / N, 1 - V(m)]); return orient(g, (p, o) => o.set(p.x, p.y - 0.55, 0));
}

// split long faces (always at the middle of the longest edge, so neighbours still meet) to let them bend
function split(g, L) {
  const A = ['position', 'normal', 'uv'].map((k) => g.attributes[k]), rd = (i) => A.flatMap((a) => Array.from(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize))), Q = [], out = [[], [], []], d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  for (let i = 0; i < A[0].count; i += 3) Q.push([rd(i), rd(i + 1), rd(i + 2)]);
  while (Q.length) { const [a, b, c] = Q.pop(), x = d(a, b), y = d(b, c), z = d(c, a), m = Math.max(x, y, z); if (m <= L * L) { for (const p of [a, b, c]) { out[0].push(p[0], p[1], p[2]); out[1].push(p[3], p[4], p[5]); out[2].push(p[6], p[7]); } } else if (m === x) { const p = mid(a, b); Q.push([a, p, c], [p, b, c]); } else if (m === y) { const p = mid(b, c); Q.push([b, p, a], [p, c, a]); } else { const p = mid(c, a); Q.push([c, p, b], [p, a, b]); } }
  const h = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach((k, i) => h.setAttribute(k, new THREE.Float32BufferAttribute(out[i], A[i].itemSize))); return h;
}
const bare = (g) => { for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }, pt = new THREE.Vector3();
// share equal corners: a fifth of the points to bend and to draw
function knit(g) {
  const A = ['position', 'normal', 'uv'].map((k) => g.attributes[k]), [P, N, U] = A.map((a) => a.array), n = P.length / 3, size = 2 << Math.ceil(Math.log2(n + 1)), tab = new Int32Array(size).fill(-1), I = new Uint32Array(n), keep = [];
  for (let i = 0; i < n; i++) { let h = 0; for (let k = 0; k < 3; k++) h = Math.imul(h ^ Math.round(P[i * 3 + k] * 2e4), 1540483477) ^ Math.round(N[i * 3 + k] * 500); h = Math.imul(h ^ (h >>> 15), 668265263); let s = (h ^ (h >>> 13)) & (size - 1), j;
    for (;;) { j = tab[s]; if (j < 0) break; let d = Math.abs(U[i * 2] - U[j * 2]) + Math.abs(U[i * 2 + 1] - U[j * 2 + 1]); for (let k = 0; k < 3; k++) d += Math.abs(P[i * 3 + k] - P[j * 3 + k]) + Math.abs(N[i * 3 + k] - N[j * 3 + k]) * 0.1; if (d < 2e-4) break; s = (s + 1) & (size - 1); } if (j < 0) { tab[s] = i; I[i] = keep.push(i) - 1; } else I[i] = I[j]; }
  const o = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach((k, q) => { const a = A[q], c = a.itemSize, out = new Float32Array(keep.length * c); keep.forEach((v, j) => { for (let e = 0; e < c; e++) out[j * c + e] = a.array[v * c + e]; }); o.setAttribute(k, new THREE.BufferAttribute(out, c)); }); o.setIndex(new THREE.BufferAttribute(I, 1)); return o;
}
// merge pieces; stiff lists [first corner, corners] of those too small to bend, sizes the corners and index entries of each
function weld(a, L = 0.19) { const stiff = [], sizes = []; let at = 0; const out = a.map((g) => { bare(g).computeBoundingBox(); const big = g.boundingBox.getSize(pt).length() > 0.44, q = big ? knit(split(g.index ? g.toNonIndexed() : g, L)) : g.index ? g : knit(g), n = q.attributes.position.count; if (!big) stiff.push([at, n]); at += n; sizes.push([n, q.index.count]); return q; }), m = mergeGeometries(out); m.userData.stiff = stiff; m.userData.sizes = sizes; return m; }

// finished shapes by car type: every car of a type bends its own copy, and only the first one takes time to build
const MOULD = new Map(), RIMS = {};
const mould = (key, make) => { let m = MOULD.get(key); if (!m) MOULD.set(key, m = make()); const o = new THREE.BufferGeometry(); for (const k in m.attributes) { const a = m.attributes[k]; o.setAttribute(k, new THREE.BufferAttribute(k === 'uv' || k === 'aLm' || k === 'color' || k === 'aRm' ? a.array : a.array.slice(), a.itemSize)); } o.setIndex(new THREE.BufferAttribute(m.index.array.slice(), 1)); o.userData = m.userData; return o; };

function wheelMeshes(shape, wide) { // wide: width of a slick; its spokes sit deeper in the rim
  const r = TYRE.r, w = wide ? wide - 0.020 : 0.165, h = w / 2, deep = (w - 0.165) * 0.32;
  const prof = [[0.204, -h + 0.012], [0.216, -h + 0.002], [0.262, -h - 0.004], [0.292, -h + 0.002], [r - 0.012, -h + 0.014], [r, -h + 0.032], [r + 0.002, 0], [r, h - 0.032], [r - 0.012, h - 0.014], [0.292, h - 0.002], [0.262, h + 0.004], [0.216, h - 0.002], [0.204, h - 0.012]].map(([a, b]) => new THREE.Vector2(a, b));
  const tyre = new THREE.LatheGeometry(prof, 48).rotateZ(-Math.PI / 2); { const p = tyre.attributes.position, u = tyre.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i); u.setXY(i, u.getX(i) * 2, Math.hypot(p.getY(i), p.getZ(i)) > r - 0.006 ? 0.5 + x / w * 0.86 : 0.985); } }
  const studs = []; const rr = TX.rng(4); for (let i = 0; i < 125; i++) { const a = i / 125 * Math.PI * 2 * 1, x = (((i * 5) % 9) / 8 - 0.5) * 0.115 + (rr() - 0.5) * 0.008; studs.push(new THREE.CylinderGeometry(0.0028, 0.0042, 0.012, 5).translate(0, r + 0.004, 0).rotateX(a).translate(x, 0, 0)); }
  const lip = new THREE.LatheGeometry([[0.140, 0.0275 - h], [0.188, -h + 0.03], [0.204, -h + 0.012], [0.214, -h + 0.004], [0.208, -h + 0.03], [0.188, 0], [0.190, h - 0.05], [0.206, h - 0.02], [0.214, h - 0.002], [0.204, h - 0.010]].map(([a, b]) => new THREE.Vector2(a, b)), 40).rotateZ(-Math.PI / 2);
  const parts = [lip.toNonIndexed()], n = { hatch: 8, coupe: 5, box: 4 }[shape], sp = { hatch: 0.032, coupe: 0.060, box: 0.085 }[shape];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const mk = (off, wd) => { const g = new RoundedBoxGeometry(0.026, 0.178, wd, 2, 0.008).translate(0.028 + deep, 0.112, off); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setX(k, p.getX(k) + (y - 0.03) * 0.13); } g.computeVertexNormals(); return g.rotateX(a).toNonIndexed(); }; if (shape === 'coupe') { parts.push(mk(-0.03, 0.026), mk(0.03, 0.026)); } else parts.push(mk(0, sp)); }
  parts.push(new THREE.CylinderGeometry(0.05, 0.058, 0.05, 20).rotateZ(-Math.PI / 2).translate(0.035 + deep, 0, 0).toNonIndexed()); for (let i = 0; i < 5; i++) parts.push(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6).rotateZ(Math.PI / 2).translate(0.065 + deep, 0.034, 0).rotateX(i / 5 * 6.283).toNonIndexed());
  return { tyre, studs: mergeGeometries(studs), rim: mergeGeometries(parts), disc: new THREE.CylinderGeometry(0.142, 0.142, 0.02, 28).rotateZ(Math.PI / 2).translate(-0.03, 0, 0) };
}

const shared = {};
export const CRACK = `#include <common>
  varying vec3 oP;uniform vec4 uCr[3];float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float crack(vec3 p,vec4 c,vec3 k){if(c.w<.02)return 0.;vec2 d=vec2(p.x-c.x,(p.y-c.y)*1.0-(p.z-c.z)*.55);float r=length(d),a=atan(d.y,d.x)*3.2,i=floor(a),f=fract(a),o=h2(vec2(i,3.))*.6+.2,w=abs(f-o-.10*sin(r*23.+i*4.))*r/3.2,reach=c.w*(.35+.9*h2(vec2(i,9.)));
    float ray=smoothstep(.0045,.0010,w)*step(r,reach),ring=smoothstep(.006,.0015,abs(r-(.07+.13*floor(h2(vec2(i,1.))*3.))-.02*sin(a*7.)))*step(r,reach*.8),core=1.-smoothstep(.015,.02+.09*c.w,r);return min(1.,max(max(ray,ring*.8),core*.85));}
  float craze(vec3 p,float v){if(v<.02)return 0.;vec2 q=vec2(p.z,p.y)*46.;vec2 i=floor(q),f=fract(q);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(h2(i+g),h2(i+g+7.));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return (smoothstep(.16,.03,b-a)*.75+.22)*smoothstep(0.,.35,v);}`;
export function sharedMats(env) {
  if (!shared.tread) { shared.tread = TX.treadTexture(); shared.treadN = TX.bumpFrom(shared.tread.image, 5, { blur: 0.6 }); shared.carbon = TX.carbon(); shared.carbonN = TX.bumpFrom(shared.carbon.image, 6); }
  const dt = TX.detailMap, v2 = (k) => new THREE.Vector2(k, k);
  return {
    tyre: new THREE.MeshStandardMaterial({ map: shared.tread, normalMap: shared.treadN, normalScale: v2(0.9), roughness: 0.82, envMapIntensity: env }), stud: new THREE.MeshStandardMaterial({ color: '#dfe4ea', roughness: 0.25, metalness: 1, envMapIntensity: env * 1.5 }),
    dark: detail(new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.68, envMapIntensity: env * 0.6 }), dt('grain'), { scale: 14, k: 0.3, rough: 0.35 }), carbon: new THREE.MeshPhysicalMaterial({ map: shared.carbon, normalMap: shared.carbonN, normalScale: v2(0.45), color: '#b8bcc2', roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: env }),
    disc: new THREE.MeshStandardMaterial({ color: '#8c9096', roughness: 0.35, metalness: 1, envMapIntensity: env }), metal: detail(new THREE.MeshStandardMaterial({ color: '#c6cbd1', roughness: 0.27, metalness: 1, envMapIntensity: env }), dt('crease'), { scale: 5, k: 0.05, rough: 0.3 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#b9c6cf', roughness: 0.06, metalness: 0.55, clearcoat: 1, envMapIntensity: env * 1.4, emissive: '#fff4dc', emissiveIntensity: 0 }), black: new THREE.MeshPhysicalMaterial({ color: '#07090b', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: env }),
  };
}

export class CarModel {
  constructor(spec, livery, M, env, night, slick) {
    this.slick = +slick || 0; // what is on the wheels: 0 studs, 1 slicks, 2 rain tyres
    const S = this.shape = SHAPES[spec.shape], paint = livery.paint, wb = spec.wheelbase; this.spec = spec; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.zc = (spec.wheelbase * (1 - spec.frontWeight) - spec.wheelbase * spec.frontWeight) / 2; // body midpoint ahead of the CG
    const inner = this.inner = new THREE.Group(); inner.position.z = this.zc; this.body.add(inner); const own0 = !!SKINS[spec.shape], flakes = own0 ? '*smoothstep(.01,.10,dot(diffuseColor.rgb,vec3(.33)))' : '', oQ = own0 ? '(oP*mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6))' : 'oP'; // turned, so that the grid of the noise never lies along a panel
    const uS = this.uSnow = { value: 0.25 }; this.uDirt = { value: new THREE.Color(0.86, 0.91, 0.97) }; const dyn = this.dyn = { tex: { value: null }, k: { value: new THREE.Vector2(0, 0.6) } }; const flk = { value: new THREE.Vector4(0, 0, 0, 0) }; if (paint.metal) { const c = new THREE.Color(paint.base); flk.value.set(c.r, c.g, c.b, paint.metal); } const snowy = (m) => { m.defines.RIM = ''; m.onBeforeCompile = (s) => { s.uniforms.uS = uS; s.uniforms.uSc = this.uDirt; s.uniforms.uFlk = flk; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDm;varying float vDm;varying vec3 oP;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position;vDm=aDm;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vDm;varying vec3 oP;uniform float uS;uniform vec3 uSc;uniform vec4 uFlk;uniform samplerCube dynE;uniform vec2 uDyn;uniform mat3 normalMatrix;float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}float cake,scar;`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat flk=uFlk.a*smoothstep(.10,.03,distance(diffuseColor.rgb,uFlk.rgb));scar=0.;if(vDm>.01){float ch=n3(oP*31.)*.50+n3(oP*83.)*.26+n3(oP*7.)*.36+vDm*.30,ln=n3(vec3(oP.x*58.,oP.y*118.,oP.z*3.6))*.75+n3(oP*21.)*.25,bare=smoothstep(1.02,1.05,ch),rim=smoothstep(.985,1.02,ch),scr=smoothstep(.60,.76,ln)*smoothstep(.04,.45,vDm);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.62+.05,smoothstep(.3,1.,vDm)*.55);diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.50,.49,.47),max(scr*.62,rim*.8)),vec3(.06,.06,.065),bare);scar=max(max(rim,scr*.8),vDm*.45);}float q=n3(' + oQ + '*9.)*.6+n3(' + oQ + '*31.)*.4;float zone=smoothstep(.62,.12,oP.y)*.95+smoothstep(-1.2,-2.,oP.z)*.75;cake=smoothstep(1.-uS*.62,1.12-uS*.5,q*.62+zone*.55);diffuseColor.rgb=mix(diffuseColor.rgb,uSc*(.8+.3*q),cake*.93);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(clamp(roughnessFactor+(q-.5)*.22+zone*.10,.2,1.),.78,scar),.95,cake);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(max(metalnessFactor,flk),0.,max(cake,scar));').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat pf=smoothstep(9.,2.,vViewPosition.z);vec3 fl=vec3(hh(floor(oP*620.)),hh(floor(oP*620.)+3.),hh(floor(oP*620.)+7.))-.5;vec3 lump=vec3(n3(oP*34.),n3(oP*34.+9.),n3(oP*34.+21.))-.5;normal=normalize(normal+fl*(.10+.16*flk)*pf*(1.-cake)' + flakes + '+lump*(.9*cake));if(vDm>.04){vec3 w=oP*8.5;float r0=abs(n3(w)-.5);vec3 gr=(vec3(abs(n3(w+vec3(.14,0.,0.))-.5),abs(n3(w+vec3(0.,.14,0.))-.5),abs(n3(w+vec3(0.,0.,.14))-.5))-r0)/.14;normal=normalize(normal-normalMatrix*gr*(1.1*vDm)*(1.-cake));} // sharp creases in beaten panels').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nclearcoatNormal=normalize(clearcoatNormal+(vec3(n3(oP*95.),n3(oP*95.+5.),n3(oP*95.+11.))-.5)*.022*pf);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-cake)*(1.-scar);').replace('#include <opaque_fragment>', `
      #ifdef USE_CLEARCOAT
      { float cnv=clamp(dot(geometryClearcoatNormal,geometryViewDir),0.,1.),cf=.04+.96*pow(1.-cnv,5.);vec3 rd=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix); // lacquer: scenery probe, or the live view around your own car
        if(uDyn.x>0.)clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,clamp(textureCube(dynE,rd,uDyn.y).rgb,0.,30.)*cf,uDyn.x);
        outgoingLight+=clearcoatSpecularIndirect*material.clearcoat*.55*(1.-smoothstep(1.5,5.,max(clearcoatSpecularIndirect.r,clearcoatSpecularIndirect.b))); }
      #endif
      #include <opaque_fragment>`); s.uniforms.dynE = dyn.tex; s.uniforms.uDyn = dyn.k; }; return m; };
    const add = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; inner.add(o); return o; }, flat = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: env, ...o });
    const uCr = this.uCrack = { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) }, dm = M.dark.clone(), second = flat(paint.second), hoodY = curve(S.top), moulded = !!SKINS[spec.shape]; dm.side = THREE.DoubleSide;
    this.lens = M.lens.clone(); this.brakeMat = new THREE.MeshStandardMaterial({ color: '#4d0705', emissive: '#ff1a0a', emissiveIntensity: night ? 1.6 : 0.15, roughness: 0.3 }); const uLm = this.uLamp = { value: [1, 1, 1, 1, 1] }; for (const m of [this.lens, this.brakeMat]) m.onBeforeCompile = (s) => { s.uniforms.uLm = uLm; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLm;varying float vLm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLm=aLm;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLm;uniform float uLm[5];').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{float ok=uLm[int(vLm+.5)];totalEmissiveRadiance*=ok;diffuseColor.rgb=mix(vec3(.035),diffuseColor.rgb,.15+.85*ok);}'); }; this.night = night; this.lens.emissiveIntensity = night ? 7 : 0.22;
    let own = null; if (moulded) own = assemble(this, spec, livery, M, env, night, { add, mould, snowy, small: !OPT.fine }); else {
    const mP = this.paintMat = snowy(new THREE.MeshPhysicalMaterial({ map: TX.liveryTexture(paint, livery.number, spec.shape, spec.name), roughness: 0.40, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: env }));
    this.bodyMesh = add(mould(spec.id + 'body', () => bodyGeometry(S, wb)), mP); const spc = { ...S.cab, z0: S.cab.z0, z1: S.cab.z1, roofColor: spec.shape === 'coupe' ? 'base' : spec.shape === 'hatch' ? 'second' : 'base' };
    this.cabMat = new THREE.MeshPhysicalMaterial({ map: TX.glassTexture(paint, spc, livery.number), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: env * 1.15 }); this.cabMat.onBeforeCompile = (s) => { s.uniforms.uCr = uCr; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', CRACK).replace('#include <color_fragment>', `#include <color_fragment>
        float web=0.;if(uCr[0].w+uCr[1].w+uCr[2].w>0.&&max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))<.012){vec3 gn=normalize(cross(dFdx(oP),dFdy(oP)));if(abs(gn.x)>.72)web=craze(oP,oP.x>0.?uCr[1].w:uCr[2].w);else if(oP.z>.1)web=crack(oP,uCr[0],vec3(1.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.68,.72),web);}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.7,web);'); }; this.cab = add(mould(spec.id + 'cab', () => cabGeometry(S)), this.cabMat); this.outer = [this.cab];
    }
    // belly, wells
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z); const dk = moulded ? [B(1.10, 0.30, 3.2, 0, 0.38, 0)] : [B(1.10, 0.34, 3.2, 0, 0.38, 0), B(1.56, 0.03, wb - 0.82, 0, 0.17, 0), B(1.45, 0.03, 0.62, 0, 0.165, S.zf - 0.34), B(1.5, 0.05, 0.35, 0, 0.26, S.zr + 0.1)];
    for (const z of [wb / 2, -wb / 2]) for (const s of [-1, 1]) { const a = new THREE.CylinderGeometry(S.archR - 0.004, S.archR - 0.004, moulded ? 0.39 : 0.30, 24, 1, true, -0.22, Math.PI + 0.44).rotateZ(Math.PI / 2).translate(s * (moulded ? 0.70 : 0.71), 0.325, z); dk.push(a, new THREE.CircleGeometry(S.archR, 24, -0.22, Math.PI + 0.44).rotateY(s * Math.PI / 2).translate(s * 0.565, 0.325, z)); }
    add(mould(spec.id + 'floor', () => weld(dk, 0.24)), dm);
    if (!moulded) {
    const third = flat(paint.third, { roughness: 0.6, clearcoat: 0.3 }); const lens = [], dark = [], carb = [], sec = [], brk = [], met = [], thr = [], bas = []; const T = (part, g, lamp) => { g.userData.part = part; g.userData.lamp = lamp; return g; }, LR = (s, a, b) => (s > 0 ? a : b);
    const arch = (out, th, x0) => { for (const z of [wb / 2, -wb / 2]) for (const s of [-1, 1]) { const sh = new THREE.Shape(), R0 = S.archR, R1 = R0 + th; sh.absarc(0, 0, R1, -0.12, Math.PI + 0.12, false); sh.absarc(0, 0, R0, Math.PI + 0.12, -0.12, true); const g = new THREE.ExtrudeGeometry(sh, { depth: out, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 22 }).rotateY(Math.PI / 2); g.translate(s > 0 ? x0 : -x0 - out, 0.325, z); (spec.shape === 'box' ? bas : thr).push(g); } };
    if (spec.shape === 'hatch') {
      arch(0.095, 0.020, 0.822);
      for (const s of [-1, 1]) { lens.push(T('', new THREE.SphereGeometry(1, 24, 14).scale(0.155, 0.062, 0.10).rotateY(-s * 0.62).rotateZ(s * 0.10).translate(s * 0.555, 0.625, 1.90), LR(s, 0, 1))); brk.push(T('', new RoundedBoxGeometry(0.16, 0.20, 0.08, 2, 0.025).rotateY(s * 0.25).translate(s * 0.655, 0.80, -1.885), LR(s, 2, 3))); lens.push(T('nose', new THREE.CylinderGeometry(0.052, 0.052, 0.05, 20).rotateX(Math.PI / 2).translate(s * 0.55, 0.36, 2.0), LR(s, 0, 1))); }
      dark.push(new RoundedBoxGeometry(0.72, 0.085, 0.08, 2, 0.02).translate(0, 0.555, 2.01), T('nose', new RoundedBoxGeometry(0.86, 0.17, 0.10, 2, 0.03).translate(0, 0.335, 2.005)), T('tail', new RoundedBoxGeometry(1.0, 0.16, 0.06, 2, 0.03).translate(0, 0.42, -1.91)));
      thr.push(T('nose', new RoundedBoxGeometry(1.42, 0.022, 0.24, 2, 0.01).translate(0, 0.150, 1.93)), T('skirtL', B(0.03, 0.09, 1.5, 0.86, 0.19, 0)), T('skirtR', B(0.03, 0.09, 1.5, -0.86, 0.19, 0)));
      carb.push(new RoundedBoxGeometry(0.44, 0.15, 0.62, 3, 0.05).translate(0, 1.47, -0.42)); dark.push(new RoundedBoxGeometry(0.37, 0.095, 0.04, 2, 0.02).translate(0, 1.475, -0.10)); // roof scoop feeds the mid engine
      this.#wing(sec, thr, { w: 1.44, y: 1.46, z: -1.93, c: 0.30, plate: 0.26, struts: 'plate' }); met.push(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 18, 1, true).rotateX(Math.PI / 2).translate(0.13, 0.33, -1.96), new THREE.CylinderGeometry(0.045, 0.045, 0.14, 18, 1, true).rotateX(Math.PI / 2).translate(-0.13, 0.33, -1.96));
      this.#pod(lens, dark, 4, 0.80, 1.72, 0.085);
    } else if (spec.shape === 'coupe') {
      arch(0.095, 0.018, 0.835);
      for (const s of [-1, 1]) { lens.push(T('', new RoundedBoxGeometry(0.36, 0.026, 0.05, 2, 0.012).rotateY(-s * 0.50).rotateZ(s * 0.07).translate(s * 0.50, 0.565, 1.985), LR(s, 0, 1))); lens.push(T('nose', new RoundedBoxGeometry(0.10, 0.12, 0.05, 2, 0.02).rotateY(-s * 0.7).translate(s * 0.62, 0.40, 1.93), LR(s, 0, 1))); }
      lens.push(T('', new RoundedBoxGeometry(0.62, 0.012, 0.02, 1, 0.005).translate(0, 0.548, 2.075), 4)); for (const s of [-1, 1]) brk.push(T('', new RoundedBoxGeometry(0.69, 0.035, 0.05, 2, 0.015).translate(s * 0.345, 0.80, -1.945), LR(s, 2, 3)), T('', new RoundedBoxGeometry(0.05, 0.16, 0.06, 2, 0.015).rotateY(s * 0.3).translate(s * 0.69, 0.73, -1.915), LR(s, 2, 3)));
      dark.push(T('nose', new RoundedBoxGeometry(0.98, 0.13, 0.10, 2, 0.04).translate(0, 0.285, 2.035)), T('tail', new RoundedBoxGeometry(1.05, 0.16, 0.06, 2, 0.03).translate(0, 0.40, -1.95))); thr.push(T('nose', new RoundedBoxGeometry(1.30, 0.02, 0.26, 2, 0.009).translate(0, 0.140, 1.95)), T('skirtL', B(0.03, 0.08, 1.45, 0.86, 0.18, 0)), T('skirtR', B(0.03, 0.08, 1.45, -0.86, 0.18, 0)));
      for (const x of [-0.45, -0.15, 0.15, 0.45]) thr.push(T('tail', B(0.015, 0.16, 0.32, x, 0.27, -1.90))); this.#wing(carb, thr, { w: 1.50, y: 1.19, z: -1.84, c: 0.25, plate: 0.15, struts: 'swan' });
    } else {
      arch(0.105, 0.036, 0.765);
      for (const s of [-1, 1]) { for (const q of [0, 1]) lens.push(T('', new THREE.CylinderGeometry(0.076, 0.076, 0.05, 24).rotateX(Math.PI / 2).translate(s * (0.44 + q * 0.175), 0.655, 1.935), LR(s, 0, 1))); brk.push(T('', new RoundedBoxGeometry(0.34, 0.115, 0.04, 2, 0.012).translate(s * 0.56, 0.76, -1.935), LR(s, 2, 3))); }
      dark.push(new RoundedBoxGeometry(1.46, 0.185, 0.06, 2, 0.02).translate(0, 0.655, 1.905), T('nose', new RoundedBoxGeometry(1.1, 0.16, 0.06, 2, 0.02).translate(0, 0.32, 1.92))); sec.push(T('nose', new RoundedBoxGeometry(1.60, 0.12, 0.10, 2, 0.03).translate(0, 0.475, 1.95)), T('tail', new RoundedBoxGeometry(1.60, 0.14, 0.10, 2, 0.03).translate(0, 0.52, -1.95))); thr.push(T('nose', new RoundedBoxGeometry(1.52, 0.025, 0.2, 2, 0.01).translate(0, 0.165, 1.87)));
      carb.push(T('bonnet', new RoundedBoxGeometry(0.62, 0.075, 0.42, 3, 0.03).translate(0, 0.895, 1.02))); dark.push(T('bonnet', new RoundedBoxGeometry(0.54, 0.045, 0.03, 2, 0.012).translate(0, 0.90, 1.225))); // bonnet scoop
      this.#wing(sec, thr, { w: 1.36, y: 1.23, z: -1.80, c: 0.27, plate: 0.31, struts: 'plate' }); met.push(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 18, 1, true).rotateX(Math.PI / 2).translate(-0.52, 0.27, -1.95)); this.#pod(lens, dark, 4, 0.845, 1.80, 0.092);
    }
    { const yb = curve(S.bot), w = curve(S.hw); (spec.shape === 'box' ? bas : thr).push(T('tail', new RoundedBoxGeometry(w(S.zr) * 2 - 0.10, 0.34, 0.09, 2, 0.03).translate(0, yb(S.zr) + 0.15, S.zr - S.capR + 0.055)), T('nose', new RoundedBoxGeometry(w(S.zf) * 2 - 0.14, 0.24, 0.09, 2, 0.03).translate(0, yb(S.zf) + 0.115, S.zf + S.capF - 0.075))); }
    // mirrors, mudflaps, tow loops, aerial
    for (const s of [-1, 1]) { const y = hoodY(0.62) + 0.13; { const id = LR(s, 'mirrorL', 'mirrorR'); carb.push(T(id, new RoundedBoxGeometry(0.16, 0.10, 0.10, 3, 0.035).translate(s * 0.93, y, 0.60)), T(id, B(0.13, 0.018, 0.035, s * 0.84, y - 0.045, 0.62))); } thr.push(B(0.20, 0.26, 0.012, s * 0.79, 0.26, -wb / 2 - 0.43)); met.push(T('nose', new THREE.TorusGeometry(0.035, 0.009, 6, 16).translate(s * 0.4, 0.30, S.zf + S.capF + 0.02))); }
    dark.push(new THREE.CylinderGeometry(0.004, 0.006, 0.42, 5).rotateX(-0.4).translate(0.22, curve(S.cab.roof)(-0.8) + 0.2, -0.9));
    const nI = (a, lamps) => { const by = new Map(), parts = {}; for (const g of a) { const id = g.userData.part || ''; if (!by.has(id)) by.set(id, []); by.get(id).push(g); } // everything that comes off together lies together
      const list = [...by.values()].flat(), m = weld(list), Z = m.userData.sizes; if (lamps) { let i = 0; const v = new Float32Array(m.attributes.position.count); list.forEach((g, k) => v.fill(g.userData.lamp ?? 4, i, i += Z[k][0])); m.setAttribute('aLm', new THREE.BufferAttribute(v, 1)); }
      let k = 0, at = 0; for (const [id, gs] of by) { let c = 0; for (let j = 0; j < gs.length; j++) c += Z[k++][1]; if (id) parts[id] = [at, c]; at += c; } m.userData.parts = parts; return m; };
    let n = 0; for (const [a, m] of [[lens, this.lens], [dark, M.black], [carb, M.carbon], [sec, second], [brk, this.brakeMat], [met, M.metal], [thr, third], [bas, flat(paint.base)]]) if (a.length) { const o = add(mould(spec.id + n++, () => nI(a, a === lens || a === brk)), m); if (a === carb || a === dark || a === sec || a === thr) o.userData.ext = 1; }
    }
    this.hinge = S.hinge || [hoodY(S.cab.z1 - 0.20), S.cab.z1 - 0.20]; this.#guts(S, spec, M, dm, second, add); this.wreck = new Wreck(this, inner.children.filter((o) => o.isMesh && !o.userData.same));
    if (spec.pipes) { const f = this.flame = new Flame(spec.pipes, spec.engine.kind === 'turbo' ? 1.25 : 1), g = new THREE.Group(); inner.add(f.mesh); g.position.z = this.zc; g.add(f.glow); this.root.add(g); }
    // wheels
    const wheels = own ? null : this.slick ? [0, 1].map((b) => (RIMS[spec.shape + b] ||= wheelMeshes(spec.shape, WIDE[b].w))) : [0, 1].map(() => (RIMS[spec.shape] ||= wheelMeshes(spec.shape))), rim = new THREE.MeshPhysicalMaterial({ color: paint.rim, roughness: 0.35, metalness: 0.25, clearcoat: 0.7, envMapIntensity: env }); this.wheels = [];
    for (let i = 0; i < 4; i++) { const hub = new THREE.Group(), spin = new THREE.Group(), l = i % 2 === 0, back = i >> 1, out = stance(spec, this.slick, back) * (l ? 1 : -1); if (own) { this.wheels.push(own.wheel(hub, spin, l, back)); hub.position.set(out, TYRE.r, 0); this.root.add(hub); continue; } const W = wheels[back], sk = this.slick ? slicks(M, env, back, this.slick) : null, t = new THREE.Mesh(sk ? sk.near : W.tyre, sk ? sk.mat : M.tyre), r = new THREE.Mesh(W.rim, rim), s = sk ? new THREE.Group() : new THREE.Mesh(W.studs, M.stud), d = new THREE.Mesh(W.disc, M.disc); t.castShadow = r.castShadow = true; for (const o of [r, d]) if (!l) o.rotation.y = Math.PI; spin.add(t, r, s, d); hub.add(spin); hub.position.set(out, TYRE.r, 0); this.root.add(hub); this.wheels.push({ hub, spin }); }
  }
  #wing(foil, plates, o) { const f0 = foil.length, p0 = plates.length;
    const sh = new THREE.Shape(); sh.moveTo(-o.c / 2, 0.02); sh.bezierCurveTo(-o.c * .2, 0.0, o.c * .3, -0.015, o.c / 2, 0.012); sh.bezierCurveTo(o.c * .52, 0.035, o.c * .2, 0.05, -o.c / 2, 0.028);
    foil.push(new THREE.ExtrudeGeometry(sh, { depth: o.w, bevelEnabled: false, curveSegments: 10 }).rotateY(-Math.PI / 2).translate(o.w / 2, 0, 0).rotateX(-0.13).translate(0, o.y, o.z), new THREE.BoxGeometry(o.w, 0.05, 0.01).rotateX(0.3).translate(0, o.y + 0.065, o.z - o.c / 2 + 0.01));
    for (const s of [-1, 1]) { plates.push(new RoundedBoxGeometry(0.018, o.plate, o.c + 0.10, 2, 0.008).translate(s * (o.w / 2 + 0.008), o.y - o.plate / 2 + 0.09, o.z)); if (o.struts === 'swan') plates.push(new THREE.BoxGeometry(0.02, 0.26, 0.10).rotateX(-0.25).translate(s * 0.42, o.y - 0.12, o.z + 0.04)); else plates.push(new THREE.BoxGeometry(0.02, 0.40, 0.12).rotateX(0.2).translate(s * 0.45, o.y - 0.18, o.z + 0.10)); }
    for (const g of [...foil.slice(f0), ...plates.slice(p0)]) g.userData.part = 'wing';
  }
  #pod(lens, dark, n, y, z, r) { const l0 = lens.length, d0 = dark.length; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * r * 2.35; dark.push(new THREE.CylinderGeometry(r, r * 0.72, 0.11, 24).rotateX(Math.PI / 2).translate(x, y + r * 0.62, z)); lens.push(new THREE.SphereGeometry(r * 0.92, 20, 10, 0, 6.29, 0, 0.9).rotateX(Math.PI / 2).translate(x, y + r * 0.62, z - r * 0.18)); } for (const g of [...lens.slice(l0), ...dark.slice(d0)]) { g.userData.part = 'pod'; g.userData.lamp = 4; } }
  // what is behind the skin: seen only once the bonnet or a bumper has gone
  #guts(S, spec, M, dm, second, add) {
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), R = (w, h, d, x, y, z, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z), top = curve(S.top), tube = (a, b, r = 0.019) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r, r, l, 10).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(A.x, A.y, A.z); };
    const zf = S.zf, z0 = S.cab.z1 - 0.20, mid = (z0 + zf - 0.12) / 2, y = (z) => top(z) - 0.05, dk = [B(1.30, 0.02, zf - 0.12 - z0, 0, 0.52, mid), B(1.34, 0.46, 0.02, 0, 0.38, zf - 0.40), B(1.40, 0.40, 0.02, 0, 0.42, S.zr + 0.30), B(1.26, 0.30, 0.02, 0, 0.66, z0 + 0.01)], me = [], bl = [], cl = [];
    for (const s of [-1, 1]) { { const w = new THREE.BoxGeometry(0.02, 1, zf - 0.13 - z0, 1, 1, 8).translate(0, 0, mid), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), f = clamp((z - z0) / (zf - z0), 0, 1); p.setXYZ(i, p.getX(i) + s * lerp(0.62, 0.54, f), p.getY(i) > 0 ? y(z) - 0.015 : 0.44, z); } dk.push(w); } me.push(R(0.07, 0.07, 0.22, s * 0.42, 0.40, zf - 0.27, 0.01), R(0.07, 0.07, 0.18, s * 0.42, 0.45, S.zr + 0.22, 0.01), tube([s * 0.56, y(z0) - 0.03, z0 + 0.03], [s * 0.40, 0.57, zf - 0.30]), tube([s * 0.56, 0.56, z0 + 0.03], [s * 0.40, 0.57, zf - 0.30])); }
    me.push(R(1.18, 0.085, 0.06, 0, 0.40, zf - 0.13, 0.02), R(1.12, 0.09, 0.06, 0, 0.45, S.zr + 0.11, 0.02), tube([-0.42, 0.60, zf - 0.32], [0.42, 0.60, zf - 0.32]), tube([0.30, 0.60, zf - 0.34], [0.34, 0.66, mid - 0.15], 0.024)); bl.push(R(0.86, 0.28, 0.05, 0, 0.42, zf - 0.22, 0.01)); for (let i = 0; i < 9; i++) me.push(B(0.80, 0.004, 0.012, 0, 0.30 + i * 0.030, zf - 0.192));
    bl.push(R(0.34, 0.20, 0.30, 0, 0.46, S.zr + 0.26)); const k = spec.engine.kind;
    if (k === 'ev') { me.push(R(0.56, 0.15, 0.40, 0, 0.61, mid - 0.06, 0.03)); for (let i = 0; i < 6; i++) me.push(B(0.50, 0.018, 0.012, 0, 0.69, mid - 0.22 + i * 0.06)); for (const x of [-0.12, 0, 0.12]) cl.push(tube([x, 0.62, mid + 0.14], [x * 1.6, 0.57, zf - 0.34], 0.016)); }
    else if (spec.frontWeight > 0.5) { bl.push(R(0.36, 0.22, 0.58, 0, 0.62, mid - 0.02, 0.03)); cl.push(R(0.20, 0.06, 0.52, 0, Math.min(0.76, y(mid) - 0.04), mid - 0.02, 0.025)); for (let i = 0; i < 4; i++) me.push(tube([-0.16, 0.66, mid - 0.20 + i * 0.13], [-0.36, 0.64, mid - 0.20 + i * 0.13], 0.022)); me.push(tube([-0.36, 0.64, mid - 0.26], [-0.36, 0.64, mid + 0.24], 0.036), new THREE.TorusGeometry(0.065, 0.034, 10, 20).rotateY(Math.PI / 2).translate(0.32, 0.63, mid + 0.06)); }
    else { bl.push(R(0.52, 0.17, 0.34, 0.02, 0.61, mid - 0.10, 0.03), R(0.17, 0.13, 0.20, -0.42, 0.60, mid + 0.10, 0.015)); me.push(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 18).translate(0.42, 0.61, mid + 0.08)); cl.push(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 14).translate(0.42, 0.705, mid + 0.08)); }
    this.guts = [[dk, dm], [me, M.metal], [bl, M.black], [cl, k === 'ev' ? (this.cable = new THREE.MeshPhysicalMaterial({ color: '#ff6a10', roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: second.envMapIntensity })) : second]].filter(([a]) => a.length).map(([a, m], i) => { const o = add(mould(spec.id + 'inside' + i, () => weld(a)), m); o.visible = false; return o; });
    this.backMat = M.dark.clone(); this.backMat.side = THREE.BackSide; add(new THREE.PlaneGeometry(0.01, 0.01).translate(0, 0.4, 0), this.backMat).visible = false; // the bare inside of a loose panel; hung in now so its shader is ready
  }

  // on the mountain the car lies along the slope: the simulation places the wheels on the map, here they go where the axles are
  #steep(c) {
    const W = c.wheels, sl = (W[0].h + W[1].h - W[2].h - W[3].h) / 2 / (c.wx[0] - c.wx[2]), a = Math.atan(sl), th = Math.atan(c.pitch), r = TYRE.r; this.body.rotation.x = -th;
    for (let i = 0; i < 4; i++) { const w = W[i], m = this.wheels[i].hub, air = w.fz <= 0, q = air ? th : a, z = c.wx[i] * Math.cos(q) - r * Math.sin(q); let y = w.h + (z - c.wx[i] + c.u / 240) * sl + r / Math.cos(a) - 0.006; /* the ground was read before the last step moved the car: at 300 km/h that is a third of a metre up the hill */ if (air) y = Math.max(y, c.y + c.wx[i] * Math.sin(th) + c.wy[i] * c.roll + r * Math.cos(th) - 0.12); m.position.y = y; m.position.z = z; m.rotation.x = -q; }
  }
  // copy the simulation onto the meshes
  pose(c) {
    const cg = c.spec.cgH; this.root.position.set(c.x, 0, c.z); this.root.rotation.set(0, c.yaw, 0);
    this.body.position.y = c.y; this.body.rotation.set(-c.pitch, 0, c.roll, 'YXZ');
    for (let i = 0; i < 4; i++) { const w = c.wheels[i], m = this.wheels[i]; m.hub.position.y = w.h + TYRE.r - 0.006; if (w.fz <= 0) m.hub.position.y = Math.max(m.hub.position.y, c.y + c.wx[i] * c.pitch + c.wy[i] * c.roll + TYRE.r - 0.12); m.hub.position.z = c.wx[i]; m.hub.rotation.y = w.steer; m.spin.rotation.x = w.rot; m.hub.rotation.z = (i & 1 ? 1 : -1) * this.wreck.bent[i] * 0.14; }
    if (c.run) this.#steep(c); this.flame?.show(c.fire, c, this.zc);
    if (this.head) { let a = c.speed > 3 ? Math.atan2(c.vx, c.vz) - c.yaw : 0; a = clamp(Math.atan2(Math.sin(a), Math.cos(a)) * 0.85, -0.85, 0.85); this.look = (this.look || 0) + (a - (this.look || 0)) * 0.12; this.head.rotation.y = this.look; this.head.rotation.z = -c.roll * 0.6; this.rimIn.rotation.z = -(c.sw || 0); } // the driver looks where the car is going, not where it points
    this.brakeMat.emissiveIntensity = c.brake > 0.05 ? (this.night ? 6 : 9) : this.night ? 1.3 : 0.12;
  }
  setInside(on) { // cockpit view: the cabin skin still casts its shadow but is not drawn
    if (this.cabin) { this.within = on; this.cab.visible = !on && !this.level; this.farCab.visible = !on && !!this.level; for (const o of this.cabin) o.visible = !on && !this.level; return; }
    this.cabMat.colorWrite = !on; this.cabMat.depthWrite = !on; this.inner.traverse((o) => { if (o.userData.ext) o.visible = true; });
  }
}
