// Shows on a car what damage.js worked out: bends the skin, hangs parts loose, throws them off, breaks lamps and glass.
// It only reads the list of events and a clock, so a race, a rewind and a slow-motion replay all look the same.
import * as THREE from 'three';
import { PARTS, place, pathEnd } from './damage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z) => { // -1 .. 1, smooth
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); x -= i; y -= j; z -= k; x *= x * (3 - 2 * x); y *= y * (3 - 2 * y); z *= z * (3 - 2 * z); const m = (a, b, t) => a + (b - a) * t;
  return m(m(m(hash(i, j, k), hash(i + 1, j, k), x), m(hash(i, j + 1, k), hash(i + 1, j + 1, k), x), y), m(m(hash(i, j, k + 1), hash(i + 1, j, k + 1), x), m(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), x), y), z) * 2 - 1;
};
// face directions, summed at shared corners
function faces(q, P) {
  const N = new Float32Array(P.length), I = q.ix, n = I.length;
  for (let t = 0; t < n; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}

export class Wreck {
  static free = 2.5; // milliseconds a frame for bending panels, all cars together
  constructor(model, meshes) {
    this.m = model; this.list = meshes.map((o) => ({ o, g: o.geometry, parts: o.geometry.userData.parts || {}, ix: o.geometry.index.array.slice(), wait: [], skin: o === model.bodyMesh }));
    this.bent = [0, 0, 0, 0]; this.steam = 0; this.i = 0; this.dmg = null; this.parts = {}; this.due = false; this.touched = false; this.fresh = []; this.knocks = []; this.loose = []; this.last = -1e9; this.far = new THREE.Group(); this.seed = (model.spec.number || 1) * 3.7;
  }
  // keep the unhurt shape, and work out where the metal likes to fold. One mesh a call, so nothing stutters.
  warm() { const q = this.list.find((p) => !p.p0); if (q) this.#base(q); return !!q; }
  #base(q) {
    const B = q.g.userData.base ||= this.#measure(q); q.p0 = B.p0; q.n0 = B.n0; q.f0 = B.f0; q.at = B.at; q.fold = B.fold; q.box = B.box; q.push = new Float32Array(B.p0.length);
  }
  // once per car type
  #measure(q) {
    const A = q.g.attributes, P = A.position.array.slice(), n = P.length / 3, S = q.g.userData.stiff, at = S?.length ? P.slice() : P; for (const [i0, c] of S || []) { const m = [0, 0, 0]; for (let i = i0; i < i0 + c; i++) for (let k = 0; k < 3; k++) m[k] += P[i * 3 + k] / c; for (let i = i0; i < i0 + c; i++) at.set(m, i * 3); } // small pieces go as a whole
    const F = new Float32Array(n * 2), s = this.seed, b = [9, 9, 9, -9, -9, -9];
    for (let i = 0; i < n; i++) { const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2]; F[i * 2] = noise(x * 4.3 + s, y * 4.3, z * 5.2); F[i * 2 + 1] = noise(x * 8.1, y * 8.1 + s, z * 9.4); for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } }
    return { p0: P, n0: A.normal.array.slice(), f0: faces(q, P), at, fold: F, box: b };
  }
  // time t of the session (or of its replay)
  show(dmg, t, car) {
    const E = dmg?.events, near = t >= this.last && t - this.last < 0.6; this.last = t; this.near = near; this.fresh.length = this.knocks.length = 0; if (dmg !== this.dmg || (this.i > 0 && E[this.i - 1].t > t + 1e-6)) { this.clear(); this.dmg = dmg; } if (!E) return;
    while (this.i < E.length && E[this.i].t <= t + 1e-6) { const e = E[this.i]; if (near && this.due && e.k === 'p') break; /* first finish bending what it hangs on, a few frames at most */ this.i++; this.#apply(e); if (near) this.fresh.push(e); } this.#bend(!near);
    this.loose.length = 0; for (const id in this.parts) if (this.parts[id]) this.#move(id, this.parts[id], t, car);
  }
  #apply(e) {
    this.touched = true;
    if (e.k === 'd') { for (const q of this.list) q.wait.push(e); this.due = true; } else if (e.k === 'l') this.m.uLamp.value[e.i] = 0; else if (e.k === 'g') this.m.uCrack.value[e.i].set(e.x, e.y, e.z, e.v); else if (e.k === 'w') this.bent[e.i] = e.v; else if (e.k === 's') this.steam = e.v; else if (e.k === 'r') { const i = this.i; this.clear(); this.i = i; }
    else if (e.k === 'p') { const p = this.parts[e.id] ||= this.#loosen(e.id); if (!p) return; p.e = e; p.st = e.st; if (e.id === 'bonnet' && e.st === 1 && this.m.spec.parts?.includes('pod')) { const l = this.parts.pod ||= this.#loosen('pod'); if (l && l.st < 2) { l.e ||= e; l.st ||= 0; p.hold.add(l.g); } } if (e.id === 'pod' && e.st === 2) this.m.uLamp.value[4] = 0; if (e.st === 2) { p.hold.position.copy(p.mid).negate(); if (p.g.parent !== this.far) this.far.add(p.g); if (!this.far.parent) this.m.root.parent?.add(this.far); } }
  }
  // every dent pushes in along its own direction: the struck face most, what lies behind it less, and the skin between folds up
  #bend(all) {
    if (!this.due) return; let left = 0, done = 0;
    for (const q of this.list) { const todo = q.wait; if (!todo.length) continue; if (!all && done++ && Wreck.free <= 0) { left = 1; break; } const t0 = performance.now(); q.wait = []; if (!q.p0) this.#base(q); let any = false; const P = q.at, D = q.push, F = q.fold, W = q.g.attributes.aDm, b = q.box, n = P.length / 3;
      for (const e of todo) {
        const R = e.r, H = 0.36 + e.d * 1.5, deep = 0.30 + e.d * 2.7, far = Math.hypot(R, deep) + 0.1; if (b[0] > e.x + far || b[3] < e.x - far || b[2] > e.z + far || b[5] < e.z - far || b[1] > e.y + H || b[4] < e.y - H) continue; any = true; const hump = e.d * 0.42, ridge = Math.min(0.055, 0.012 + e.d * 0.17);
        for (let i = 0; i < n; i++) {
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], px = x - e.x, py = y - e.y, pz = z - e.z, al = px * e.nx + pz * e.nz; if (al > deep || al < -0.45) continue; const s = px * e.nz - pz * e.nx, l = (s * s) / (R * R) + (py * py) / (H * H); if (l >= 1) continue;
          const w = (1 - l) * (1 - l), k = al <= 0 ? 1 : 1 - al / deep, f1 = F[i * 2], f2 = F[i * 2 + 1], c = e.d * w * k * (1 + f1 * 0.5 + f2 * 0.18), m = Math.sin(clamp(al / deep, 0, 1) * Math.PI) * Math.sqrt(1 - l); // m: strongest halfway back, where the panel gives way
          D[i * 3] += e.nx * c; D[i * 3 + 2] += e.nz * c; const top = step(0.52, 0.72, y), wave = Math.sin(al * 21 + f1 * 3.4 + e.s) * ridge * m; D[i * 3 + 1] += top * (hump * m * (1 + f1 * 0.6) + wave) + (1 - top) * f2 * ridge * m * 0.6; const side = clamp(x / 0.6, -1, 1); D[i * 3] += side * (1 - top) * (wave * 0.8 + f1 * ridge * m * 0.7);
          if (W) W.array[i] = Math.min(1, W.array[i] + e.m * w * (0.35 + 0.65 * k * k));
        }
      }
      if (any) { this.#shape(q); if (W) W.needsUpdate = true; } Wreck.free -= performance.now() - t0;
    }
    this.due = left > 0;
  }
  #shape(q) {
    const P = q.p0, at = q.at, D = q.push, A = q.g.attributes, X = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const x = D[i], y = D[i + 1], z = D[i + 2], l = Math.hypot(x, y, z); if (l < 1e-5) { X[i] = P[i]; X[i + 1] = P[i + 1]; X[i + 2] = P[i + 2]; continue; } const end = step(0.75, 1.35, Math.abs(at[i + 2])), roof = step(0.98, 1.2, at[i + 1]), most = (0.13 + 0.23 * end) * (1 - roof * 0.7), f = most * Math.tanh(l / most) / l; X[i] = P[i] + x * f; X[i + 1] = P[i + 1] + y * f; X[i + 2] = P[i + 2] + z * f; } // metal does not give for ever
    const G = faces(q, X), G0 = q.f0, N0 = q.n0, N = A.normal.array;
    for (let i = 0; i < X.length; i += 3) { let x = N0[i] + G[i] - G0[i], y = N0[i + 1] + G[i + 1] - G0[i + 1], z = N0[i + 2] + G[i + 2] - G0[i + 2]; const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
    A.position.array.set(X); A.position.needsUpdate = A.normal.needsUpdate = true;
  }
  // take a part out of the merged meshes and give it a group of its own
  #loosen(id) {
    this.#bend(true); const g = new THREE.Group(), hold = new THREE.Group(), box = new THREE.Box3(); g.add(hold);
    for (const q of this.list) { const r = q.parts[id]; if (!r) continue; if (!q.p0) this.#base(q); const [at, n] = r, A = q.g.attributes, h = new THREE.BufferGeometry();
      const I = q.ix.subarray(at, at + n), to = new Map(), J = new Uint16Array(n); I.forEach((v, j) => { let c = to.get(v); if (c === undefined) to.set(v, c = to.size); J[j] = c; }); for (const k in A) { const a = A[k], s = a.itemSize, out = new Float32Array(to.size * s); for (const [v, j] of to) for (let c = 0; c < s; c++) out[j * s + c] = a.array[v * s + c]; h.setAttribute(k, new THREE.BufferAttribute(out, s)); } h.setIndex(new THREE.BufferAttribute(J, 1)); q.g.index.array.fill(0, at, at + n); q.g.index.needsUpdate = true; if (q.o.userData.far) continue; // a loose part always shows its finer self
      if (q.skin) { const back = new THREE.Mesh(h, this.m.backMat); back.castShadow = back.receiveShadow = true; hold.add(back); } h.computeBoundingBox(); box.union(h.boundingBox); const o = new THREE.Mesh(h, q.o.material); o.castShadow = o.receiveShadow = true; hold.add(o); }
    if (box.isEmpty()) return null; const p = { g, hold, mid: box.getCenter(V()), half: (box.max.y - box.min.y) / 2, st: 0, e: null, pin: V() }; this.m.inner.add(g); g.rotation.order = 'YXZ'; if (id === 'bonnet' || id === 'nose' || id === 'tail') for (const o of this.m.guts) o.visible = true; return p;
  }
  #move(id, p, t, car) {
    const e = p.e, g = p.g, u = t - e.t; if (!p.st) return;
    if (p.st === 1) { // hanging by what is left of its fixings
      const v = car?.speed || 0, S = this.m.shape, s = e.side, a = e.a, k = Math.min(1, u / 0.12), T = t * (3 + Math.min(v, 30) * 0.9), j = Math.sin(T * 2.3) * 0.6 + Math.sin(T * 3.7 + 1) * 0.4, w = Math.min(1, v / 24), c = p.pin; let rx = 0, ry = 0, rz = 0;
      if (id === 'bonnet') { c.set(0, this.m.hinge[0], this.m.hinge[1]); rx = -(0.055 + 0.03 * a + 0.13 * w * w + (0.012 + 0.05 * w) * j); rz = s * 0.022 * a; } // the hinge is by the windscreen
      else if (id === 'nose') { c.set(s * 0.66, 0.40, S.zf - 0.14); rz = s * (0.082 * a + 0.012 * j * (0.3 + w)); ry = s * (0.05 + 0.02 * j * w); }
      else if (id === 'tail') { c.set(s * 0.68, 0.46, S.zr + 0.12); rz = s * (0.115 * a + 0.016 * j * (0.3 + w)); ry = -s * (0.06 + 0.22 * w + 0.03 * j * w); }
      else if (id === 'wing') { c.set(s * 0.4, 0.98, p.mid.z + 0.05); rz = s * (0.10 * a + 0.018 * j * w); rx = 0.07 + 0.03 * j * w; }
      else if (id === 'pod') { c.set(s * 0.2, 0.82, S.zf - 0.25); rz = s * (0.24 * a + 0.05 * j * w); rx = 0.24 + 0.05 * j * w; }
      else { const l = id === 'skirtL' ? 1 : -1; c.set(l * 0.84, 0.21, -0.72); rx = 0.075 + 0.012 * j * w; ry = l * (0.045 + 0.02 * w); }
      if (PARTS[id].drag) this.loose.push(id === 'nose' ? [S.zf, -s * 0.6] : id === 'tail' ? [S.zr - 0.1, -s * 0.6] : [0.75, c.x]); g.position.copy(c); p.hold.position.copy(c).negate(); g.rotation.set(rx * k, ry * k, rz * k); return;
    }
    if (p.of !== e) { p.of = e; p.k = 0; } this.#touch(id, p, e.path, u);
    const q = e.path, L = q[q.length - 1], fly = L[8] ? L[0] : pathEnd(q), at = place(q, u, this.pt ||= [0, 0, 0]), f = clamp(u / Math.max(0.05, fly), 0, 1), z = 1 - (1 - f) ** 1.5, D = PARTS[id], s = Math.sin(e.yaw), c = Math.cos(e.yaw), b = 1 - step(0, 0.3, u), dx = p.mid.x - D.at[0], dy = p.mid.y - D.at[1], dz = p.mid.z - D.at[2]; // it leaves from where it really sat
    g.position.set(at[0] + (dx * c + dz * s) * b, at[1] + dy * b + (p.half - D.size - 0.015) * z, at[2] + (dz * c - dx * s) * b); g.rotation.set((e.turns * 2 + e.flip) * Math.PI * z, e.yaw + e.end * z, Math.sin(f * 9 + e.ax) * 0.5 * (1 - f)); if (e.tilt && f > 0) { this.qt ||= new THREE.Quaternion(); g.quaternion.premultiply(this.qt.setFromUnitVectors(UP, V(-e.tilt[0] * z, 1, -e.tilt[1] * z).normalize())); }
  }
  // which bounce it has got to; every new one is a knock to be heard. dn: how fast it came down, h: how fast it was going along, slide: seconds it scrapes on after that
  #touch(id, p, q, u) {
    let k = 0; while (k + 1 < q.length && q[k + 1][0] <= u) k++; const L = q[k]; if (k === q.length - 1 && !L[8] && L[7] > 0 && u >= L[0] + L[7]) k++; if (this.near) for (let j = p.k + 1; j <= k; j++) { const a = q[j - 1], b = q[j], at = b || place(q, 99, [0, 0, 0]), o = b ? 1 : 0, dn = a[8] ? 0 : Math.max(0, 9.81 * a[7] - a[5]), slide = b?.[8] ? b[7] : 0; if (dn > 0.5 || slide) this.knocks.push({ id, x: at[o], y: at[o + 1], z: at[o + 2], dn, h: Math.hypot(a[4], a[6]), v: b ? Math.hypot(b[4], b[6]) : 0, slide, hint: p.e.hint }); } p.k = k;
  }
  // share of the lamps that still shine ahead
  get lit() { const u = this.m.uLamp.value, row = this.m.spec.parts?.includes('pod') ? 2 : 0; return (u[0] + u[1] + u[4] * row) / (2 + row); }
  // as good as new
  clear() {
    this.i = 0; if (!this.touched) return; this.due = false; this.touched = false; this.bent.fill(0); this.steam = 0; this.m.uLamp.value.fill(1); for (const c of this.m.uCrack.value) c.w = 0; this.#drop(); for (const o of this.m.guts) o.visible = false;
    for (const q of this.list) { q.wait.length = 0; if (!q.p0) continue; const A = q.g.attributes; A.position.array.set(q.p0); A.normal.array.set(q.n0); q.push.fill(0); A.position.needsUpdate = A.normal.needsUpdate = true; if (A.aDm) { A.aDm.array.fill(0); A.aDm.needsUpdate = true; } q.g.index.array.set(q.ix); q.g.index.needsUpdate = true; }
  }
  #drop() { for (const id in this.parts) { const p = this.parts[id]; if (!p) continue; p.g.removeFromParent(); const seen = new Set(); p.g.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } }); } this.parts = {}; }
  dispose() { this.#drop(); this.far.removeFromParent(); }
}
