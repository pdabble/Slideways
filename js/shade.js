// Shadows of houses and trees under a sun that stands still. For every spot in town this works out once how high the shadow reaches, and the
// renderer compares (sunReach in render.js). A low sun throws shadows of fifty metres and more, far past the area the live shadow map
// covers; this way they are there at any distance and at every quality level, for one texture read.
// The map is laid out along the light: columns run away from the sun, so one sweep per row does it and the edges come out straight.
import * as THREE from 'three';
import { SHADE } from './render.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Shade {
  // near, soft: how far a surface keeps clear of its own shade, and how much softer an edge gets per metre
  constructor(sun, { x0, x1, z0, z1 }, N, near = 0.4, soft = [0.05, 0.0052, 1.4]) {
    this.near = near; this.soft = soft;
    const h = Math.hypot(sun.x, sun.z); this.sx = sun.x / h; this.sz = sun.z / h; this.tan = sun.y / h; this.N = N; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const x of [x0, x1]) for (const z of [z0, z1]) { const [u, v] = this.uv(x, z); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
    this.u0 = a; this.v0 = c; this.du = (b - a) / N; this.dv = (d - c) / N; this.G = new Float32Array(N * N); this.H = new Float32Array(N * N).fill(-1e4); this.trees = [];
  }
  uv(x, z) { return [-(x * this.sx + z * this.sz), z * this.sx - x * this.sz]; }
  xz(i, j) { const u = this.u0 + (i + 0.5) * this.du, v = this.v0 + (j + 0.5) * this.dv; return [-u * this.sx - v * this.sz, v * this.sx - u * this.sz]; }
  // the lie of the land, sampled every eight texels
  ground(f) {
    const { N, G } = this, S = 8, M = N / S + 1, g = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const [x, z] = this.xz(i * S, j * S); g[j * M + i] = f(x, z); }
    for (let j = 0; j < N; j++) { const v = j / S, q = v | 0, b = v - q; for (let i = 0; i < N; i++) { const u = i / S, p = u | 0, a = u - p, k = q * M + p; G[j * N + i] = (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + M] * (1 - a) + g[k + M + 1] * a) * b; } }
  }
  // a mountain side: every texel by itself, but only where `inside` says there is land to look at
  relief(f, inside) { const { N, G } = this; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [x, z] = this.xz(i, j); G[j * N + i] = inside(x, z) ? f(x, z) : -1e4; } }
  // a house: outline as [[x, z] ...], and its height above any point inside
  fill(P, f) {
    const { N, H } = this, Q = P.map(([x, z]) => { const [u, v] = this.uv(x, z); return [(u - this.u0) / this.du - 0.5, (v - this.v0) / this.dv - 0.5]; }); let a = 1e9, b = -1e9; for (const q of Q) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); }
    for (let j = Math.max(0, Math.ceil(a)); j <= Math.min(N - 1, b); j++) { const X = []; Q.forEach((p, k) => { const q = Q[(k + 1) % Q.length]; if ((p[1] > j) !== (q[1] > j)) X.push(p[0] + (j - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }); X.sort((p, q) => p - q);
      for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil(X[k])); i <= Math.min(N - 1, X[k + 1]); i++) { const [x, z] = this.xz(i, j), y = f(x, z), o = j * N + i; if (y > H[o]) H[o] = y; } }
  }
  // round things: f(distance from the middle)
  round(x, z, R, f) { this.fill(Array.from({ length: 16 }, (_, k) => [x + Math.cos(k * 0.3927) * R, z + Math.sin(k * 0.3927) * R]), (a, b) => f(Math.hypot(a - x, b - z))); }
  // picture: a bare tree on a canvas, its foot at the middle of the lower edge
  tree(x, z, y, h, w, picture) { this.trees.push([x, z, y, h, w, picture]); }
  finish() {
    const { N, G, H, du, tan } = this, out = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
    for (const [x, z, , h, w, p] of this.trees) { const [u, v] = this.uv(x, z), i = (u - this.u0) / du, j = (v - this.v0) / this.dv, b = w / p.width / this.dv, k = h / tan / du; g.setTransform(0, b, -k / p.height, 0, i + k, j - p.width * b / 2); g.globalAlpha = 0.92; g.drawImage(p, 0, 0); }
    const T = g.getImageData(0, 0, N, N).data, B = Array.from({ length: 256 }, (_, i) => half(i / 255)); this.R = new Float32Array(N * N); this.S = new Float32Array(N * N);
    for (let j = 0; j < N; j++) { let top = -1e9, D = 0; for (let i = 0; i < N; i++) { const o = j * N + i, y = Math.max(G[o], H[o]); top -= du * tan; D += du; if (y >= top) { top = y; D = 0; }
      const r = this.R[o] = top - this.near * smooth(this.soft[2], 0, D), s = this.S[o] = this.soft[0] + this.soft[1] * D; out[o * 4] = half(r); out[o * 4 + 1] = half(s); out[o * 4 + 2] = B[T[o * 4]]; out[o * 4 + 3] = half(G[o]); } }
    this.T = T; this.H = null; const t = SHADE.map; t.dispose(); t.image = { data: out, width: N, height: N }; t.needsUpdate = true; SHADE.owner = this;
    Object.assign(SHADE.A, { x: this.sx, y: this.sz, z: this.u0, w: this.v0 }); Object.assign(SHADE.B, { x: 1 / (N * du), y: 1 / (N * this.dv), z: tan, w: Math.max(0.5, 1.42 * Math.max(du, this.dv)) }); // w: clear of the cells its own house fills
  }
  // the same question for one point, for sounds, spray and cameras: 0 in the shade, 1 in the sun
  at(x, y, z) { const [u, v] = this.uv(x, z), i = Math.floor((u - this.u0) / this.du), j = Math.floor((v - this.v0) / this.dv), N = this.N; if (i < 0 || j < 0 || i >= N || j >= N) return 1; const o = j * N + i, s = this.S[o]; return smooth(-s, s, y - this.R[o]) * (this.T[o * 4] / 255); }
  dispose() { if (SHADE.owner !== this) return; SHADE.owner = null; SHADE.B.w = 0; const t = SHADE.map; t.dispose(); t.image = { data: new Uint16Array(4), width: 1, height: 1 }; t.needsUpdate = true; }
}
