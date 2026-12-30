// Draws the snow banks from the height field in snowbank.js. Only rows that changed are worked out and sent again.
import * as THREE from 'three';
import { SnowBank, E0, DE, C, MAXC, lumpAt } from './snowbank.js';
import { vnoise } from './track.js';
import { detail } from './render.js';
import * as TX from './textures.js';

const OUT = [2.55, 3.25, 4.15, 5.2], clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const COLS = C + OUT.length, SEG = 160, colAt = (e) => Math.round((e - E0) / DE);

// Lumps of packed snow (or earth) that broke out of the banks, as one instanced mesh.
export class Lumps {
  constructor(W) {
    this.W = W; this.p = [0, 0, 0];
    const N = this.N = this.W.Q.fine ? (this.W.Q.planar ? MAXC : 240) : 110, g = new THREE.IcosahedronGeometry(1, this.W.Q.fine ? 2 : 1), p = g.attributes.position, r = TX.rng(17), key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(), cuts = Array.from({ length: 7 }, () => { const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); return [v, 0.52 + r() * 0.26]; }), seen = new Map(), P = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const k = key(i); if (!seen.has(k)) { P.fromBufferAttribute(p, i); let f = 1; for (const [v, d] of cuts) { const q = P.dot(v); if (q > 0) f = Math.min(f, d / q); } seen.set(k, f * (0.86 + r() * 0.26)); } } // a ball cut by seven planes
    { const ks = []; for (let i = 0; i < p.count; i++) ks.push(key(i)); for (let i = 0; i < p.count; i++) { const f = seen.get(ks[i]); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); const nn = g.attributes.normal, sum = new Map(); for (let i = 0; i < p.count; i++) { const s = sum.get(ks[i]) || sum.set(ks[i], new THREE.Vector3()).get(ks[i]); s.add(P.fromBufferAttribute(nn, i)); } for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(nn, i).multiplyScalar(0.9).add(sum.get(ks[i]).clone().normalize()).normalize(); nn.setXYZ(i, P.x, P.y, P.z); } }
    this.aL = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('aL', this.aL); const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, envMapIntensity: this.W.L.env * 1.05 });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL;varying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=aL;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=vL*vec3(1.,.965,.86)*diffuseColor.rgb*.318;'); };
    if (this.W.Q.fine) detail(m, TX.detailMap('crust'), { scale: 1.6, k: 0.6, rough: 0.2, far: 30 }); const I = this.inst = new THREE.InstancedMesh(g, m, N); I.count = 0; I.castShadow = I.receiveShadow = true; I.frustumCulled = false; I.setColorAt(0, new THREE.Color(1, 1, 1)); this.of = [];
  }
  // the lumps of bank b as they lie or fly at time t
  draw(b, t) {
    const I = this.inst, L = b.chunks, p = this.p, m = (this.m ||= new THREE.Matrix4()), q = (this.q ||= new THREE.Quaternion()), ax = (this.ax ||= new THREE.Vector3()), P = (this.P ||= new THREE.Vector3()), sc = (this.sc ||= new THREE.Vector3()), N = Math.min(L.length, this.N); let col = false;
    for (let i = 0; i < N; i++) { const l = L[i]; if (!l || l.size <= 0 || t < l.t) { sc.set(0, 0, 0); m.compose(P.set(0, -50, 0), q.identity(), sc); I.setMatrixAt(i, m); continue; } const a = lumpAt(l, t, p); if (this.of[i] !== l) { this.of[i] = l; const c = (this.c3 ||= [0, 0, 0]), k = l.earth ? [0.27, 0.225, 0.18] : [0.90, 0.95, 1.0]; I.setColorAt(i, (this.cc ||= new THREE.Color()).setRGB(...k)); this.W.lampAt(p[0], p[1], p[2], c); this.aL.setX(i, c[0]); col = true; }
      q.setFromAxisAngle(ax.set(Math.cos(l.ax), 0.25, Math.sin(l.ax)).normalize(), a + l.ax * 3); sc.set(l.size, l.size * (0.75 + 0.25 * Math.sin(l.ax * 5)), l.size * (0.8 + 0.3 * Math.cos(l.ax * 3))); m.compose(P.set(p[0], p[1], p[2]), q, sc); I.setMatrixAt(i, m); }
    I.count = N; I.visible = N > 0; if (N) { I.instanceMatrix.needsUpdate = true; if (col) { I.instanceColor.needsUpdate = true; this.aL.needsUpdate = true; } }
  }
}

export class BankView {
  constructor(world, mat) {
    const W = this.W = world, t = this.t = world.track, n = t.n, R = this.R = n * 2, M = COLS, B = this.fresh = new SnowBank(t), sh = B.shape; this.group = new THREE.Group(); this.sides = []; this.top = { 1: [], [-1]: [] }; this.paint = null; this.p = [0, 0, 0];
    for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, V = (R + 1) * M, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), aK = new Uint8Array(V * 4), aE = new Float32Array(V), aO = new Float32Array(V * 2), lamp = new Float32Array(V * 3), aG = W.land.rock ? new Float32Array(V * 2) : null, dat = new Float32Array(R * C), last = new Uint8Array(R), wet = new Uint8Array(R), ext = new Float32Array(R), c3 = [0, 0, 0];
      for (let i = 0; i < n; i++) { let m = 5.2; const kk = t.k[i] * g; if (kk > 0) m = Math.min(m, Math.max(0.9, 0.86 / kk - t.w[i])); // how far out this bank may reach before it belongs to another lane or folds over itself
        for (let e = 0.8; e <= m; e += 0.3) { const d = g * (t.w[i] + e), q = W.near(t.px[i] + t.tz[i] * d, t.pz[i] - t.tx[i] * d); let di = Math.abs(q.i - i); di = Math.min(di, n - di); if (di > 34) { m = e; break; } } ext[i * 2] = m; }
      for (let r = 1; r < R; r += 2) ext[r] = Math.min(ext[r - 1], ext[(r + 1) % R]);
      const water = W.flow || W.ponds.length;
      for (let r = 0; r < R; r += 1) { const o = s * R + r, i = r >> 1, f = (r & 1) / 2, w = (t.w[i] + t.w[(r + 1 >> 1) % n]) / 2, bh = t.baseHeight(i, f, g * w), jm = last[r] = Math.min(C - 1, Math.floor((ext[r] - E0) / DE + 1e-6)), rag = sh.rag[o];
        for (let j = 0; j < M; j++) { const e = j < C ? E0 + j * DE : OUT[j - C], ec = Math.min(e, ext[r]), v = r * M + j, off = ec + (e > 0.05 && e < 1.5 ? (vnoise(r * 0.28, j * 0.7 + s * 9) - 0.5) * 0.10 : 0), x = sh.ex[o] + sh.nx[o] * off, z = sh.ez[o] + sh.nz[o] * off; pos[v * 3] = x; pos[v * 3 + 2] = z; aE[v] = ec; aO[v * 2] = sh.nx[o]; aO[v * 2 + 1] = sh.nz[o];
          if (e >= 0.9 && !(r & 1)) { const q = W.near(x, z); pos[v * 3 + 1] = W.outside(x, z, q) + rag * smooth(3, 1.2, e) + 0.03; } // ground level out here; odd rows take the middle of their neighbours
          else if (e < 0.9) pos[v * 3 + 1] = e < 0 ? t.baseHeight(i, f, g * (w + e)) + t.bumps(x, z, i) : bh;
          if (!(r & 1)) { W.lampAt(x, bh + 0.8, z, c3); lamp.set(c3, v * 3); if (aG) W.dress(x, z, { i, e: ec, x: ext[r] }, aG, v * 2, i); if (water && !wet[r] && !W.dry(x, z, 9)) wet[r] = 1; } } }
      for (let r = 1; r < R; r += 2) { const a = r - 1, b = (r + 1) % R; wet[r] = wet[a] | wet[b]; for (let j = 0; j < M; j++) { const v = r * M + j, p = a * M + j, q = b * M + j; if (j >= C || E0 + j * DE >= 0.9) pos[v * 3 + 1] = (pos[p * 3 + 1] + pos[q * 3 + 1]) / 2; for (let k = 0; k < 3; k++) lamp[v * 3 + k] = (lamp[p * 3 + k] + lamp[q * 3 + k]) / 2; if (aG) for (let k = 0; k < 2; k++) aG[v * 2 + k] = (aG[p * 2 + k] + aG[q * 2 + k]) / 2; } }
      for (let r = 0; r < R; r++) { const i = r >> 1, f = (r & 1) / 2, bh = t.baseHeight(i, f, g * t.w[i]); for (let j = 0; j < C; j++) { const e = E0 + j * DE, y = pos[(r * M + j) * 3 + 1], k = (s * R + r) * C + j, u = smooth(0.9, 1.35, e); dat[r * C + j] = e < 0.9 ? y - (e < 0.16 ? 0.025 : 0) : bh + (y - sh.F[k] - sh.S[k] - bh) * u; } }
      for (const a of [pos, lamp, aE, aO]) { const k = a.length / V; a.copyWithin(R * M * k, 0, M * k); } if (aG) aG.copyWithin(R * M * 2, 0, M * 2);
      const A = (a, k, dyn, norm) => { const q = new THREE.BufferAttribute(a, k, norm); if (dyn) q.setUsage(THREE.DynamicDrawUsage); return q; }, at = { position: A(pos, 3, true), normal: A(nor, 3, true), aK: A(aK, 4, true, true), aE: A(aE, 1), aO: A(aO, 2), aLamp: A(lamp, 3) }; if (aG) at.aG = A(aG, 2);
      this.sides.push({ s, g, pos, nor, aK, dat, last, wet, ext, at }); }
    this.show(this.fresh); this.refresh();
    const st = W.Q.fine ? 1 : 2; // Low draws every other row
    for (const S of this.sides) { for (let a = 0; a < R; a += SEG) { const b = Math.min(R, a + SEG), idx = new Uint32Array(Math.ceil((b - a) / st) * (M - 1) * 6); let q = 0; for (let r = a; r < b; r += st) for (let j = 0; j < M - 1; j++) { const v = r * M + j, u = Math.min(R, r + st) * M + j; if (S.g > 0) idx.set([v, u, v + 1, v + 1, u, u + 1], q); else idx.set([v, v + 1, u, v + 1, u + 1, u], q); q += 6; }
        const g = new THREE.BufferGeometry(); for (const k in S.at) g.setAttribute(k, S.at[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); const box = new THREE.Box3(), v = new THREE.Vector3(); for (let r = a; r <= b; r += 4) for (const j of [0, 12, M - 1]) box.expandByPoint(v.fromArray(S.pos, (Math.min(r, R) * M + j) * 3)); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 1.6;
        const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; this.group.add(m); }
      for (let i = 0; i < n; i++) if (!sh.gap[S.s * R + i * 2]) { const j = Math.min(colAt(1.2), S.last[i * 2]), o = (i * 2 * M + j) * 3; this.top[S.g][i] = [S.pos[o], S.pos[o + 1], S.pos[o + 2], S.ext[i * 2]]; } }
    this.lumps = new Lumps(world); this.inst = this.lumps.inst; this.group.add(this.inst);
  }
  // draw this bank from now on: a session's, a replay's, or none for the untouched one
  show(b) { this.b = b || this.fresh; this.all = true; if (this.lumps) this.lumps.of = []; }

  #row(S, r) {
    const { F, S: L } = this.b, sh = this.b.shape, M = COLS, o = (S.s * this.R + r) * C, jm = S.last[r], { pos, aK, dat } = S; let v = r * M, y = 0;
    for (let j = 0; j < C; j++, v++) { const k = o + j; if (j <= jm) { y = dat[r * C + j] + F[k] + L[k]; if (S.wet[r]) y = this.W.carve(pos[v * 3], pos[v * 3 + 2], y); } pos[v * 3 + 1] = y;
      const core = sh.K[k] > 0.1 ? 1 - smooth(0.01, 0.07, F[k] - sh.K[k]) : 0, q = v * 4; aK[q] = clamp(L[k] * 1000, 0, 255); aK[q + 1] = core * 255; aK[q + 2] = clamp((sh.F[k] - F[k]) * 1500, 0, 255); aK[q + 3] = clamp((F[k] + L[k]) * 150, 0, 255); }
    if (jm < C - 1) for (let j = C; j < M; j++, v++) pos[v * 3 + 1] = y; else for (let j = C; j < M; j++, v++) { aK[v * 4] = 255; aK[v * 4 + 3] = 165; }
    if (r === 0) { const e = this.R * M; for (let j = 0; j < M; j++) { pos[(e + j) * 3 + 1] = pos[j * 3 + 1]; for (let q = 0; q < 4; q++) aK[(e + j) * 4 + q] = aK[j * 4 + q]; } }
  }
  #normals(S, r) {
    const { pos, nor, g } = S, M = COLS, R = this.R, a = ((r + R - 1) % R) * M, b = ((r + 1) % R) * M, m = r * M; for (let j = 0; j < M; j++) { const j0 = m + Math.max(0, j - 1), j1 = m + Math.min(M - 1, j + 1), A = (a + j) * 3, B = (b + j) * 3, P = j0 * 3, Q = j1 * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2]; let vx = pos[Q] - pos[P], vy = pos[Q + 1] - pos[P + 1], vz = pos[Q + 2] - pos[P + 2]; let x = (uy * vz - uz * vy) * g, y = (uz * vx - ux * vz) * g, z = (ux * vy - uy * vx) * g; const l = Math.hypot(x, y, z); if (l < 1e-6) { x = 0; y = 1; z = 0; } else { x /= l; y /= l; z /= l; } const o = (m + j) * 3; nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; }
    if (r === 0) for (let k = 0; k < M * 3; k++) nor[R * M * 3 + k] = nor[k];
  }
  refresh() {
    const b = this.b, R = this.R, M = COLS; if (!this.all && !b.all && !b.changed) return; const all = this.all || b.all; this.all = b.all = b.changed = false;
    for (const S of this.sides) { const o = S.s * R, A = S.at; if (all) { for (let r = 0; r < R; r++) this.#row(S, r); for (let r = 0; r < R; r++) this.#normals(S, r); for (const k of ['position', 'normal', 'aK']) { A[k].clearUpdateRanges(); A[k].needsUpdate = true; } b.rows.fill(0, o, o + R); this.#repaint(S, 0, R - 1); continue; }
      for (let r = 0; r < R; r++) { if (!b.rows[o + r]) continue; let e = r; while (e < R && b.rows[o + e]) { b.rows[o + e] = 0; this.#row(S, e); e++; } const lo = Math.max(0, r - 1), hi = Math.min(R - 1, e); for (let q = lo; q <= hi; q++) this.#normals(S, q); if (r === 0) this.#normals(S, R - 1); // neighbours lean on the changed rows
        const put = (a, z) => { for (const [k, w] of [['position', 3], ['normal', 3], ['aK', 4]]) { A[k].addUpdateRange(a * M * w, (z - a + 1) * M * w); A[k].needsUpdate = true; } }; put(lo, hi); if (r === 0) put(R - 1, R); this.#repaint(S, lo, hi); r = e; } }
  }
  // sprayed marks go with the snow they were sprayed on
  setPaint(geo, list, J) { this.paint = { geo, list, J }; for (const S of this.sides) this.#repaint(S, 0, this.R - 1); }
  #repaint(S, lo, hi) {
    const P = this.paint; if (!P) return; const { F, S: L } = this.b, sh = this.b.shape, pos = P.geo.attributes.position, col = P.geo.attributes.color; let any = false;
    for (const q of P.list) { if (q.g !== S.g || q.r < lo - 1 || q.r > hi + 1) continue; let worst = 0; for (const d of [-1, 0, 1]) { const o = (S.s * this.R + (q.r + d + this.R) % this.R) * C; for (const j of P.J) worst = Math.max(worst, Math.abs(sh.F[o + j] + sh.S[o + j] - F[o + j] - L[o + j])); }
      P.J.forEach((j, i) => { const o = (q.r * COLS + j) * 3; pos.setXYZ(q.v + i, S.pos[o] - sh.nx[S.s * this.R + q.r] * 0.035, S.pos[o + 1] + 0.02, S.pos[o + 2] - sh.nz[S.s * this.R + q.r] * 0.035); col.setW(q.v + i, 1 - smooth(0.03, 0.10, worst)); }); any = true; }
    if (any) { pos.needsUpdate = true; col.needsUpdate = true; }
  }
  update(t) {
    this.refresh(); this.lumps.draw(this.b, t);
  }
}
