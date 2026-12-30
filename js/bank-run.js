// Snow banks of an open run. Fourteen kilometres of bank are too much to keep on the graphics card, so only a stretch around the car is drawn in full:
// pieces of 80 m, taken from a pool and laid out anew further down as the car goes on. What lies beyond is drawn by the land itself (descent.js), more coarsely.
import * as THREE from 'three';
import { SnowBank, E0, DE, C } from './snowbank.js';
import { vnoise } from './track.js';
import { COLS, Lumps, colAt } from './bank-view.js';

const OUT = [2.55, 3.25, 4.15, 5.2], M = COLS, LEN = 80, H = LEN + 3, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const AHEAD = [400, 240], BACK = 100;          // metres drawn in full: Medium and High, Low

export class BankRun {
  constructor(world, mat) {
    const W = this.W = world, t = this.t = world.track; this.R = t.n * 2; this.fresh = new SnowBank(t); this.group = new THREE.Group(); this.last = Math.floor((this.R - 2) / LEN); this.ahead = AHEAD[W.Q.fine ? 0 : 1];
    const N = Math.ceil((this.ahead + BACK) / LEN) + 2, st = W.Q.fine ? 1 : 2, idx = [[], []]; // rows are a metre apart; Low draws every other one
    for (let r = 1; r <= LEN; r += st) for (let j = 0; j < M - 1; j++) { const v = r * M + j, u = Math.min(LEN + 1, r + st) * M + j; idx[0].push(v, u, v + 1, v + 1, u, u + 1); idx[1].push(v, v + 1, u, v + 1, u + 1, u); }
    this.slots = [[], []]; for (let s = 0; s < 2; s++) { const ix = new THREE.BufferAttribute(new Uint16Array(idx[s]), 1); for (let k = 0; k < N; k++) {
      const V = H * M, S = { s, g: s ? -1 : 1, c: -1, pos: new Float32Array(V * 3), nor: new Float32Array(V * 3), aK: new Uint8Array(V * 4), aE: new Float32Array(V), aO: new Float32Array(V * 2), dat: new Float32Array(H * C) }, geo = S.geo = new THREE.BufferGeometry(), A = (n, a, k, norm) => { const q = new THREE.BufferAttribute(a, k, norm); q.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, q); };
      A('position', S.pos, 3); A('normal', S.nor, 3); A('aK', S.aK, 4, true); A('aE', S.aE, 1); A('aO', S.aO, 2); geo.setAttribute('aLamp', this.dark ||= new THREE.BufferAttribute(new Float32Array(V * 3), 3)); geo.setIndex(ix); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
      const m = S.mesh = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.visible = false; this.group.add(m); this.slots[s].push(S); } }
    this.lumps = new Lumps(world); this.inst = this.lumps.inst; this.group.add(this.inst); this.fine = { x: 0, y: -1 }; this.b = this.fresh; this.top = { 1: [], [-1]: [] };
  }
  show(b) { this.b = b || this.fresh; this.b.rows.fill(0); this.all = true; this.lumps.of = []; }
  // everything about a piece that never changes: where its points are, and the ground they stand on
  #lay(S, c) {
    const t = this.t, W = this.W, sh = this.fresh.shape, { s, g, pos, aE, aO, dat } = S, r0 = c * LEN - 1, R = this.R; S.c = c; S.r0 = r0; const mid = clamp(r0 + LEN / 2, 0, R - 1) >> 1, ox = Math.round(t.px[mid]), oy = Math.round(t.py[mid]), oz = Math.round(t.pz[mid]); S.ox = ox; S.oy = oy; S.oz = oz; S.mesh.position.set(ox, oy, oz); S.mesh.updateMatrixWorld();
    const q = this.q ||= { i: 0, f: 0, d: 0, e: 0, off: 0 };
    for (let h = 0; h < H; h++) { const r = clamp(r0 + h, 0, R - 1), o = s * R + r, i = r >> 1, f = (r & 1) / 2, w = (t.w[i] + t.w[t.ix(i + (r & 1))]) / 2, bh = t.baseHeight(i, f, g * w), rag = sh.rag[o], over = r0 + h - r; let gy = 0; // over: rows past the last one are pulled out along the run
      for (let j = 0; j < M; j++) { const e = j < C ? E0 + j * DE : OUT[j - C], v = h * M + j, off = e + (e > 0.05 && e < 1.5 ? (vnoise(r * 0.56, j * 0.7 + s * 9) - 0.5) * 0.10 : 0), x = sh.ex[o] + sh.nx[o] * off + t.tx[i] * over, z = sh.ez[o] + sh.nz[o] * off + t.tz[i] * over; let y;
        if (e < 0.9) y = e < 0 ? t.baseHeight(i, f, g * (w + e)) + t.bumps(x, z, i) : bh; else if (j < C && j % 3 && gy) y = gy; else { q.i = i; q.f = f; q.d = g * (w + e); q.e = e; q.off = 0; y = gy = W.slope.at(x, z, q) + rag * smooth(3, 1.2, e) + 0.03; }
        pos[v * 3] = x - ox; pos[v * 3 + 1] = y - oy; pos[v * 3 + 2] = z - oz; aE[v] = e; aO[v * 2] = sh.nx[o]; aO[v * 2 + 1] = sh.nz[o];
        if (j < C) { const k = o * C + j; dat[h * C + j] = e < 0.9 ? y - (e < 0.16 ? 0.025 : 0) : bh + (y - sh.F[k] - sh.S[k] - bh) * smooth(0.9, 1.35, e); } } }
    for (let h = 0; h < H; h++) this.#row(S, h); for (let h = 0; h < H; h++) this.#normals(S, h); for (const k of ['position', 'normal', 'aK', 'aE', 'aO']) { const a = S.geo.attributes[k]; a.clearUpdateRanges(); a.needsUpdate = true; }
    const B = S.geo.boundingSphere; B.center.set(pos[(LEN / 2 * M + 12) * 3], pos[(LEN / 2 * M + 12) * 3 + 1], pos[(LEN / 2 * M + 12) * 3 + 2]); let far = 0; for (const h of [0, H - 1]) for (const j of [0, M - 1]) { const v = (h * M + j) * 3; far = Math.max(far, Math.hypot(pos[v] - B.center.x, pos[v + 1] - B.center.y, pos[v + 2] - B.center.z)); } B.radius = far + 2; S.mesh.visible = true;
  }
  #row(S, h) {
    const { F, S: L } = this.b, sh = this.b.shape, r = clamp(S.r0 + h, 0, this.R - 1), o = (S.s * this.R + r) * C, { pos, aK, dat } = S; let v = h * M;
    for (let j = 0; j < C; j++, v++) { const k = o + j; pos[v * 3 + 1] = dat[h * C + j] + F[k] + L[k] - (j < C ? S.oy : 0); const core = sh.K[k] > 0.1 ? 1 - smooth(0.01, 0.07, F[k] - sh.K[k]) : 0, q = v * 4; aK[q] = clamp(L[k] * 1000, 0, 255); aK[q + 1] = core * 255; aK[q + 2] = clamp((sh.F[k] - F[k]) * 1500, 0, 255); aK[q + 3] = clamp((F[k] + L[k]) * 150, 0, 255); }
    for (let j = C; j < M; j++, v++) { aK[v * 4] = 255; aK[v * 4 + 1] = aK[v * 4 + 2] = 0; aK[v * 4 + 3] = 165; }
  }
  #normals(S, h) {
    const { pos, nor, g } = S, a = Math.max(0, h - 1) * M, b = Math.min(H - 1, h + 1) * M, m = h * M; for (let j = 0; j < M; j++) { const A = (a + j) * 3, B = (b + j) * 3, P = (m + Math.max(0, j - 1)) * 3, Q = (m + Math.min(M - 1, j + 1)) * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[Q] - pos[P], vy = pos[Q + 1] - pos[P + 1], vz = pos[Q + 2] - pos[P + 2]; let x = (uy * vz - uz * vy) * g, y = (uz * vx - ux * vz) * g, z = (ux * vy - uy * vx) * g; const l = Math.hypot(x, y, z) || 1, o = (m + j) * 3; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; }
  }
  // s: metre along the run to draw around; rush: lay everything at once (after a cut), otherwise one piece per frame
  follow(s, rush = false) {
    const a = clamp(Math.floor((s - BACK) / LEN), 0, this.last), b = clamp(Math.floor((s + this.ahead) / LEN), 0, this.last), here = clamp(Math.floor(s / LEN), a, b); let left = rush ? 99 : 1, lo = 0, hi = 1e9;
    for (let q = 0; q < 2; q++) { const L = this.slots[q], has = (c) => L.find((S) => S.c === c), order = []; for (let c = here; c <= b; c++) order.push(c); for (let c = here - 1; c >= a; c--) order.push(c);
      for (const c of order) { if (left <= 0) break; if (has(c)) continue; const S = L.find((S) => S.c < 0) || L.reduce((m, S) => (Math.abs(S.c - here) > Math.abs(m.c - here) ? S : m)); if (S.c >= a && S.c <= b && S.c >= 0) break; this.#lay(S, c); left--; }
      let u = here, v = here; if (!has(here)) { lo = 1e9; hi = -1; continue; } while (has(u - 1)) u--; while (has(v + 1)) v++; lo = Math.max(lo, u); hi = Math.min(hi, v); }
    this.fine.x = lo * LEN; this.fine.y = hi < lo ? -1 : (hi + 1) * LEN; // the stretch both sides have, metres from the first sample
  }
  refresh() {
    const b = this.b, R = this.R, all = this.all || b.all; if (!all && !b.changed) return; this.all = b.all = b.changed = false;
    for (const L of this.slots) for (const S of L) { if (S.c < 0) continue; const A = S.geo.attributes, o = S.s * R; if (all) { for (let h = 0; h < H; h++) this.#row(S, h); for (let h = 0; h < H; h++) this.#normals(S, h); for (const k of ['position', 'normal', 'aK']) { A[k].clearUpdateRanges(); A[k].needsUpdate = true; } continue; }
      for (let h = 0; h < H; h++) { const r = S.r0 + h; if (r < 0 || r >= R || !b.rows[o + r]) continue; let e = h; while (e < H && S.r0 + e < R && b.rows[o + S.r0 + e]) { this.#row(S, e); e++; } const u = Math.max(0, h - 1), v = Math.min(H - 1, e); for (let q = u; q <= v; q++) this.#normals(S, q); for (const [k, w] of [['position', 3], ['normal', 3], ['aK', 4]]) { A[k].addUpdateRange(u * M * w, (v - u + 1) * M * w); A[k].needsUpdate = true; } h = e; } }
    b.rows.fill(0);
  }
  setPaint() { /* the run has gates instead of sprayed arrows */ }
  update(t) { this.refresh(); this.lumps.draw(this.b, t); }
}
export { colAt };
