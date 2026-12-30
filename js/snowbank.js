// Snow banks along both edges of the road, as a height field the cars dig into. No rendering, so it runs in Node.
// Three layers in every cell, from the bottom up:
//   K  the core: last month's snow gone to ice. Nothing moves it, and it hurts.
//   F  compacted snow on and in front of the core. It pushes back, then gives way and breaks off in lumps.
//   S  loose snow leaning on the front and lying on top. It drags, flies, and slides back into the hole.
// Rows run along the track every half metre, columns outwards from the edge of the road. Whatever is dug stays dug for the session.
import { fbm, vnoise, climb } from './track.js';

export const E0 = -0.75, DE = 0.15, C = 20, MAXC = 360;
const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const CLEAR = 0.13, HIGH = 0.62;              // gap under the car, height of the part that meets the bank
const LOOSE = 130, SOFT = 42000, FIRM = 96000; // density of loose snow kg/m3; crushing pressure of compacted snow at its face and at the core, Pa
export const WALL = { k: 170000, c: 11000, mu: 0.20 }; // the core as a spring, damper, and rubbing

// Heights as the snow plough left them. Shared by every session on a track.
function shape(t) {
  if (t.bankShape) return t.bankShape; if (t.def.street) return (t.bankShape = blocks(t)); const n = t.n, R = n * 2, N = 2 * R * C, K = new Float32Array(N), F = new Float32Array(N), S = new Float32Array(N), L = () => new Float64Array(2 * R), ex = L(), ez = L(), nx = L(), nz = L(), core = L(), gap = new Uint8Array(2 * R), rag = L(), earth = new Uint8Array(R);
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; for (let r = 0; r < R; r++) {
    const i = r >> 1, j = r & 1 ? t.ix(i + 1) : i, o = s * R + r, w = (t.w[i] + t.w[j]) / 2; let tx = t.tx[i] + t.tx[j], tz = t.tz[i] + t.tz[j]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    nx[o] = tz * g; nz[o] = -tx * g; ex[o] = (t.px[i] + t.px[j]) / 2 + nx[o] * w; ez[o] = (t.pz[i] + t.pz[j]) / 2 + nz[o] * w;
    const u = r / 2 * (t.open ? t.ds : 1), wob = (vnoise(u * 0.11 + 7, s * 31 + 2) - 0.5) * 0.20, q = rag[o] = fbm(u * 0.09 + g * 40, 3, 3) * 0.16; core[o] = 0.88 + wob; gap[o] = t.water.some((v) => { let d = Math.abs(r / 2 - v.i); d = Math.min(d, n - d) * t.ds; return d < v.half + 2.6; }) ? 1 : 0;
    if (t.weight) earth[r] = t.weight.gravel[i] + t.weight.tarmac[i] + t.weight.mud[i] > 0.5 ? 1 : 0;
    for (let c = 0; c < C; c++) { const e = E0 + c * DE - wob, k = (o * C) + c, a = clamp((e - 0.18) / 0.46, 0, 1), b = clamp((e + 0.62) / 1.35, 0, 1), lump = (vnoise(u * 0.62 + s * 50, c * 0.45) - 0.5);
      const low = (1 - 0.44 * t.low[i]) * t.wall[i]; K[k] = 0.80 * low * smooth((e - 0.76) / 0.24); F[k] = Math.max(K[k] + (e > 0.75 ? 0.05 : 0), (0.92 + q * 0.7) * low * (1 - (1 - a) ** 1.9) + (a > 0 && a < 1 ? lump * 0.10 : 0));
      const top = low * (1.13 + q + (vnoise(u * 0.23 + 3, s * 9 + c * 0.1) - 0.5) * 0.22) * b ** 1.7 * (1 + lump * 0.55 * (1 - b)); S[k] = Math.max(0, top - F[k], e > 0.72 ? 0.13 : 0); if (S[k] < 0.012) S[k] = 0; } } }
  return (t.bankShape = { R, N, K, F, S, ex, ez, nx, nz, core, gap, rag, earth });
}

// A street circuit has concrete blocks along both edges instead: nothing to dig in, only something hard to hit. Where a car that got a corner wrong would arrive, stacks of
// tyres stand in front of them (`stack`, metres of rubber), and the blocks stand that much further back.
export const FACE = 0.35, STACK = 0.62; // the face of the wall past the edge of the road, and how thick the tyres are
function blocks(t) {
  const n = t.n, R = n * 2, N = 2 * R * C, L = () => new Float64Array(2 * R), ex = L(), ez = L(), nx = L(), nz = L(), core = L(), stack = new Float32Array(2 * R), rag = L(), near = (i, g) => { let m = 0; for (let q = 0; q <= 34; q += 2) m = Math.max(m, -g * t.k[t.ix(i - q)] * (1 - q / 60)); return m; };
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; for (let r = 0; r < R; r++) {
    const i = r >> 1, j = r & 1 ? t.ix(i + 1) : i, o = s * R + r, w = (t.w[i] + t.w[j]) / 2; let tx = t.tx[i] + t.tx[j], tz = t.tz[i] + t.tz[j]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    nx[o] = tz * g; nz[o] = -tx * g; ex[o] = (t.px[i] + t.px[j]) / 2 + nx[o] * w; ez[o] = (t.pz[i] + t.pz[j]) / 2 + nz[o] * w; stack[o] = near(i, g) > 0.030 ? STACK : 0; core[o] = FACE + stack[o]; } }
  return { R, N, K: new Float32Array(N), F: new Float32Array(N), S: new Float32Array(N), ex, ez, nx, nz, core, stack, gap: new Uint8Array(2 * R), rag, earth: new Uint8Array(R) };
}

export class SnowBank {
  constructor(track, { log = false } = {}) {
    const B = this.shape = shape(track); this.t = track; this.wide = track.open ? track.ds : 1; /* rows are half a metre apart, on a long run a whole one */ this.R = B.R; this.K = B.K; this.F = B.F.slice(); this.S = B.S.slice(); this.rows = new Uint8Array(2 * B.R); this.changed = true; // rows to redraw
    this.act = new Uint8Array(2 * B.R); this.list = []; this.now = 0; this.out = { x: 0, z: 0, m: 0 }; this.pt = {}; this.chunks = []; this.born = 0; this.seed = 7; this.log = log ? new Log(this) : null; this.mark = log ? new Uint8Array(B.N) : null; this.q = [];
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  #touch(o, k) { if (!this.rows[o]) this.rows[o] = 1; this.changed = true; if (!this.act[o]) this.list.push(o); this.act[o] = 45; if (this.mark && !this.mark[k]) { this.mark[k] = 1; this.q.push(k); } }
  row(p) { const r = Math.round((p.i + p.f) * 2), R = this.R; return this.t.open ? clamp(r, 0, R - 1) : ((r % R) + R) % R; }

  // The car's outline against the bank: gives back the force on the car in world axes and digs the snow away.
  press(c, dt, sy, cy) {
    const { shape: B, F, S, K, R, out, wide } = this, L = c.half.l, W = c.half.w, p = c.p, s = p.d > 0 ? 0 : 1, r0 = this.row(p), M = c.spec.mass; const dmg = c.dmg; let X = 0, Z = 0, T = 0, P = 0, Pv = 0, da = 0, db = 0, dia = 0, dib = 0, loose = 0, firm = 0, hx = 0, hz = 0, hw = 0, core = 0; out.x = out.z = out.m = 0; const gap = B.gap[s * R + r0];
    if (!gap) for (let q = -5; q <= 5; q++) {
      const r = (r0 + q + R) % R, o = s * R + r; if (B.gap[o]) continue; const nx = B.nx[o], nz = B.nz[o], dx = B.ex[o] - c.x, dz = B.ez[o] - c.z, a0 = dx * sy + dz * cy, b0 = dx * cy - dz * sy, a1 = nx * sy + nz * cy, b1 = nx * cy - nz * sy; let lo = E0, hi = E0 + (C - 1) * DE;
      for (const [u, v, m] of [[a0, a1, L + 0.06], [b0, b1, W + 0.06]]) { if (Math.abs(v) < 1e-6) { if (Math.abs(u) > m) hi = -9; } else { let x = (-m - u) / v, y = (m - u) / v; if (x > y) { const z = x; x = y; y = z; } if (x > lo) lo = x; if (y < hi) hi = y; } }
      if (hi < lo) continue; const c0 = Math.max(0, Math.ceil((lo - E0) / DE)), c1 = Math.min(C - 1, Math.floor((hi - E0) / DE)); let gone = 0;
      for (let j = c0; j <= c1; j++) {
        const e = E0 + j * DE, k = o * C + j, fl = climb(e) + CLEAR, top = F[k] + S[k]; if (top <= fl + 0.004) continue; const a = a0 + e * a1, b = b0 + e * b1, cov = clamp(Math.min(L - Math.abs(a), W - Math.abs(b)) / 0.12 + 0.5, 0, 1); if (cov <= 0) continue;
        const rx = a * sy + b * cy, rz = a * cy - b * sy, vx = c.vx + c.r * rz, vz = c.vz - c.r * rx, v = Math.hypot(vx, vz); if (v < 0.02) continue;
        const ha = a / L, hb = b / W; let na = ha * ha * ha / L, nb = hb * hb * hb / W; const nl = Math.hypot(na, nb) + 1e-9; na /= nl; nb /= nl; const wx = na * sy + nb * cy, wz = na * cy - nb * sy, vn = vx * wx + vz * wz, tx = vx - vn * wx, tz = vz - vn * wz, vt = Math.hypot(tx, tz);
        const hold = Math.max(fl, K[k]), hf = clamp(F[k] - hold, 0, HIGH), hl = clamp(top - Math.max(F[k], fl), 0, 0.7);
        if (hl > 0) { const q = wide > 1 ? Math.min(v, 24) : v, N = (LOOSE * q * q * hl * 0.25 * cov + 260 * hl * cov) * wide, f = N / v; X -= vx * f; Z -= vz * f; T += rz * -vx * f - rx * -vz * f; const m = Math.min(1, v * dt / 0.22 * cov) * hl; S[k] -= m; loose += m; gone += m * 0.55; hx += (c.x + rx) * m; hz += (c.z + rz) * m; hw += m; this.#touch(o, k); }
        if (hf > 0) {
          if (vn > 0) { const y = SOFT + (FIRM - SOFT) * clamp((e - 0.18) / 0.6, 0, 1), N = y * hf * 0.52 * cov * Math.min(1, vn / 0.35) * wide; P += N; Pv += N * vn; if (dmg) { const q = N * vn; da += q * a; db += q * b; dia -= q * na; dib -= q * nb; } const g = N * 0.17 / Math.max(vt, 0.5), fx = -wx * N - tx * g, fz = -wz * N - tz * g; X += fx; Z += fz; T += rz * fx - rx * fz; }
          const m = Math.min(1, (Math.max(0, vn) + 0.10 * vt) * dt / 0.14 * cov) * (F[k] - hold); if (m > 0) { F[k] -= m; firm += m; gone += m * 0.45; hx += (c.x + rx) * m * 3; hz += (c.z + rz) * m * 3; hw += m * 3; this.#touch(o, k); }
        }
      }
      if (gone > 0) { // most of it is thrown clear, some is ploughed up along the edge of the hole
        for (const [j, u, cap] of [[c1 + 1, 0.42, 0.30], [c1 + 2, 0.20, 0.24], [c0 - 1, 0.10, 0.16], [c0 - 2, 0.05, 0.10]]) if (j >= 0 && j < C) { const k = o * C + j, room = B.F[k] + B.S[k] + cap - F[k] - S[k]; if (room > 0) { S[k] += Math.min(room, gone * u); this.#touch(o, k); } } }
    }
    if (dmg && Pv > 0) { const l = Math.hypot(dia, dib) || 1; dmg.take(da / Pv, db / Pv, dia / l, dib / l, Pv * dt * SHARE.firm); }
    if (P > 0) { const most = 0.8 * (Pv / P) * M * 0.55, j = Math.hypot(X, Z) * dt; if (j > most) { const f = most / j; X *= f; Z *= f; T *= f; } } // snow can stop a car but not throw it back
    // the core, and the plain wall where a stream or a pond cuts through the bank
    for (let q = 0; q < RIM8.length; q++) { const a = RIM8[q][0] * L, b = RIM8[q][1] * W, rx = sy * a + cy * b, rz = cy * a - sy * b, t = this.t, h = t.project(c.x + rx, c.z + rz, p.i, this.pt), i = h.d > 0 ? 0 : R, r = this.row(h), g = B.gap[i + r], tyres = B.stack ? B.stack[i + r] : 0, pen = Math.abs(h.d) - t.w[h.i] - (g ? 0.30 : B.core[i + r] - tyres); if (pen <= 0) continue;
      const nx = -B.nx[i + r], nz = -B.nz[i + r], vx = c.vx + c.r * rz, vz = c.vz - c.r * rx, vn = vx * nx + vz * nz, tx = -nz, tz = nx, vt = vx * tx + vz * tz; let N = tyres ? RUBBER.k * pen + (pen > tyres * 0.7 ? WALL.k * Math.min(pen - tyres * 0.7, 0.4) : 0) - (vn < 0 ? RUBBER.c : 300) * vn : (g ? 52000 : WALL.k) * Math.min(pen, 0.5) - (vn < 0 ? (g ? 5200 : WALL.c) : 900) * vn; if (N < 0) N = 0; const f = -Math.tanh(vt * 0.8) * (tyres ? RUBBER.mu : WALL.mu) * N, fx = nx * N + tx * f, fz = nz * N + tz * f;
      X += fx; Z += fz; T += rz * fx - rx * fz; if (dmg) dmg.take(a, b, nx * sy + nz * cy, nx * cy - nz * sy, vn < 0 ? -N * vn * dt * (tyres ? SHARE.rubber : g ? SHARE.gap : SHARE.core) : 0, Math.abs(f * vt) * dt); if (-vn > core) core = -vn; if (-vn > 0.3 || c.scrape < 0.1) { hx += (c.x + rx) * 2; hz += (c.z + rz) * 2; hw += 2; } c.scrape = Math.max(c.scrape, Math.min(1, Math.abs(vt) / 14 + Math.max(0, -vn) / 5)); }
    if (hw > 0) { c.hitX = hx / hw; c.hitZ = hz / hw; } const A = Math.hypot(X, Z) / M; c.hit = Math.max(c.hit, core, firm > 0 ? A / 26 : 0); c.core = Math.max(c.core || 0, core);
    if (firm > 0) c.scrape = Math.max(c.scrape, Math.min(1, A / 16)); const u = 0.5 * wide * DE / dt; if (loose > 0) c.plow = Math.max(c.plow, Math.min(4, loose * u)); if (firm > 0) { c.crush = Math.max(c.crush, Math.min(4, firm * u)); this.#lumps(c, firm * 0.5 * wide * DE); }
    out.x = X; out.z = Z; out.m = T; return out;
  }
  // a wheel in the loose snow at the edge: drag, and a rut
  wheel(w, dt, v) {
    const p = w.pr, e = w.off; if (e < E0 || e > E0 + (C - 1) * DE) return 0; const o = (p.d > 0 ? 0 : this.R) + this.row(p); if (this.shape.gap[o]) return -1; const j = Math.round((e - E0) / DE), k = o * C + j, h = this.S[k], fl = climb(e) + 0.02;
    if (v > 0.3) { const u = Math.min(1, v * dt / 0.45); if (h > 0.02) { const m = u * (h - 0.012) * 0.8; this.S[k] -= m; if (j < C - 1) this.S[k + 1] += m * 0.35; this.#touch(o, k); if (j < C - 1) this.#touch(o, k + 1); } const d = this.F[k] - Math.max(fl, this.K[k]); if (d > 0 && d < 0.3) { this.F[k] -= d * u; this.#touch(o, k); } } return Math.min(620, h * 2700);
  }

  // ---------- lumps of compacted snow. A path is worked out once when a lump is thrown, so it can be shown at any moment, forwards or backwards.
  #lumps(c, vol) {
    c.lump = (c.lump || 0) + vol; const v = c.speed; if (v < 2.5) { c.lump = 0; return; } while (c.lump > 0.010) { c.lump -= 0.010 + this.rnd() * 0.034; const r = () => this.rnd(), o = (c.p.d > 0 ? 0 : this.R) + this.row(c.p), nx = -this.shape.nx[o], nz = -this.shape.nz[o], a = 0.6 + r() * 2.6, f = 0.35 + r() * 0.5;
      this.throw(c.hitX + (r() - 0.5) * 0.5, c.y + 0.15 + r() * 0.5, c.hitZ + (r() - 0.5) * 0.5, c.vx * f + nx * a + (r() - 0.5) * 2, 0.8 + r() * (1.2 + Math.min(v, 22) * 0.10), c.vz * f + nz * a + (r() - 0.5) * 2, 0.06 + r() * r() * 0.19, c.p.i, this.shape.earth[this.row(c.p)]); } }
  under(p, hint) { const q = this.t.project(p[0], p[2], hint, this.pt); return Math.abs(q.d) - this.t.w[q.i] > E0 ? (q.d > 0 ? 0 : this.R) + this.row(q) : -1; }
  ground(x, z, hint) { const p = this.t.project(x, z, hint, this.pt), e = Math.abs(p.d) - this.t.w[p.i]; let y = this.t.baseHeight(p.i, p.f, p.d); if (e > E0) { const o = (p.d > 0 ? 0 : this.R) + this.row(p), k = o * C + clamp(Math.round((e - E0) / DE), 0, C - 1); y += this.F[k] + this.S[k]; } this.at = p.i; this.e = e; return y; }
  // the way a loose thing flies, bounces, slides and stops: [start, x, y, z, vx, vy or braking, vz, length in time, on the ground?, height at the end]
  path(x, y, z, vx, vy, vz, lift, hint, brake, r) {
    const seg = []; let t = 0, h = hint; for (let hop = 0; hop < 3; hop++) { let u = 0, X = x, Y = y, Z = z, gy = -1e9; while (u < 2.5) { u += 1 / 40; X = x + vx * u; Z = z + vz * u; Y = y + vy * u - 0.5 * G * u * u; gy = this.ground(X, Z, h) + lift; h = this.at; if (this.e > 1.7) { vx = vz = 0; x = X; z = Z; } if (Y <= gy && vy - G * u < 0) break; } // in the air
      seg.push([t, x, y, z, vx, vy, vz, u, 0]); t += u; x = X; z = Z; y = gy; const dn = G * u - vy; vx *= 0.62; vz *= 0.62; if (dn < 2.2 || hop === 2 || this.e > 0) break; vy = dn * (0.18 + 0.1 * r()); }
    const v = Math.hypot(vx, vz), dec = this.e > -0.2 ? 14 : brake; if (v > 0.3) { const ux = vx / v, uz = vz / v; let d = 0, gy = y; const D = v * v / (2 * dec); while (d < D) { const n = Math.min(D, d + 0.3); gy = this.ground(x + ux * n, z + uz * n, h) + lift; h = this.at; if (this.e > 0) break; d = n; } const T = (v - Math.sqrt(Math.max(0, v * v - 2 * dec * d))) / dec; seg.push([t, x, y, z, vx, dec, vz, T, 1, this.ground(x + ux * d, z + uz * d, h) + lift]); }
    return { seg, hint: h };
  }
  throw(x, y, z, vx, vy, vz, size, hint, earth, id) {
    if (id === undefined) id = this.chunks.length < MAXC ? this.chunks.length : this.born % MAXC; this.born++; const P = this.path(x, y, z, vx, vy, vz, size * 0.42, hint, earth ? 9 : 3.2, () => this.rnd());
    const L = { id, t: this.now, seg: P.seg, size, earth, spin: 3 + this.rnd() * 9, ax: this.rnd() * 6.28, hint: P.hint, brk: false }; this.chunks[id] = L; this.log?.lump(L); return L;
  }
  // every 60th of a second: snow slides back, lumps are kicked or crushed
  step(dt, cars) {
    this.now += dt; const L = this.list, tick = (this.k = (this.k || 0) + 1) & 1; if (tick) for (let q = L.length - 1; q >= 0; q--) { const o = L[q]; if (--this.act[o] <= 0) { this.act[o] = 0; L[q] = L[L.length - 1]; L.pop(); continue; } this.#slide(o); }
    if (tick) return; const p = [0, 0, 0]; for (const l of this.chunks) { if (!l || l.size <= 0) continue; lumpAt(l, this.now, p); const z = l.seg[l.seg.length - 1]; if (this.now > l.t + z[0] + z[7] && (l.o ??= this.under(p, l.hint)) >= 0 && this.act[l.o] > 40) { const y = this.ground(p[0], p[2], l.hint) + l.size * 0.42; if (y < p[1] - 0.05) { const n = -this.rnd() * 0.8 - 0.2; this.throw(p[0], p[1], p[2], this.shape.nx[l.o] * n, 0, this.shape.nz[l.o] * n, l.size, l.hint, l.earth, l.id); continue; } }
      for (const c of cars) { const dx = p[0] - c.x, dz = p[2] - c.z; if (dx * dx + dz * dz > 5.5 || p[1] > c.y + 0.75) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = dx * s + dz * k, b = dx * k - dz * s; if (Math.abs(a) > c.half.l + 0.08 || Math.abs(b) > c.half.w + 0.08 || c.speed < 0.8) continue; if (this.now - l.t < 0.25) continue;
      const r = () => this.rnd(), v = c.speed; if (r() < 0.25 + v * 0.03 || l.size < 0.09) { l.size = 0; l.brk = true; const n = { id: l.id, t: this.now, seg: [[0, p[0], p[1], p[2], 0, 0, 0, 0, 0]], size: 0, earth: l.earth, spin: 0, ax: 0, hint: l.hint, brk: true, was: l.seg.length }; this.chunks[l.id] = n; this.log?.lump(n); (this.puffs ||= []).push(n); break; }
      const f = 0.75 + r() * 0.45, side = Math.sign(b) * (0.5 + r() * 1.6); this.throw(p[0], p[1] + 0.03, p[2], c.vx * f + k * side, 0.6 + r() * (0.5 + v * 0.10), c.vz * f - s * side, l.size * (0.72 + r() * 0.26), l.hint, l.earth, l.id); break; } }
  }
  #slide(o) {
    const { F, S, R, shape: B } = this, side = o >= R ? R : 0, r = o - side, up = (side + (r + 1) % R) * C, k0 = o * C; if (B.gap[o]) return; const move = (a, b, lim, oa, ob) => { let d = F[a] + S[a] - F[b] - S[b]; if (d < 0) { d = -d; let q = a; a = b; b = q; q = oa; oa = ob; ob = q; } if (d <= lim || S[a] <= 0.003) return; const m = Math.min(S[a], (d - lim) * 0.28); if (m < 0.002) return; S[a] -= m; S[b] += m; this.#wake(oa, a); this.#wake(ob, b); };
    for (let j = 0; j < C - 1; j++) move(k0 + j, k0 + j + 1, 0.205, o, o); for (let j = 0; j < C; j++) move(k0 + j, up + j, 0.62, o, up / C);
  }
  #wake(o, k) { const a = this.act[o]; this.#touch(o, k); this.act[o] = Math.max(a, 8); }
}
const RIM8 = [[1, 0.80], [1, -0.80], [-1, 0.86], [-1, -0.86], [0.45, 1], [0.45, -1], [-0.45, 1], [-0.45, -1]], SHARE = { firm: 0.10, core: 0.62, gap: 0.3, rubber: 0.22 }, RUBBER = { k: 26000, c: 7000, mu: 0.34 }; // SHARE: how much of the work done on the wall bends the car

// where a lump is at time t, and how far it has rolled
export function lumpAt(l, t, p) {
  const u = Math.max(0, t - l.t); let s = l.seg[0]; for (const q of l.seg) if (q[0] <= u) s = q; const d = Math.min(u - s[0], s[7]);
  if (s[8]) { const v = Math.hypot(s[4], s[6]) || 1, x = v * d - 0.5 * s[5] * d * d, f = s[7] > 0 ? d / s[7] : 1; p[0] = s[1] + s[4] / v * x; p[2] = s[3] + s[6] / v * x; p[1] = s[2] + (s[9] - s[2]) * f; return s[0] * l.spin + x * 2.2; }
  p[0] = s[1] + s[4] * d; p[1] = s[2] + s[5] * d - 0.5 * G * d * d; p[2] = s[3] + s[6] * d; return (s[0] + d) * l.spin;
}

// ---------- what happened to the snow, in the order it happened, so a replay can show the bank at any moment
class Log {
  constructor(b) { this.b = b; this.n = 0; this.k = new Uint32Array(8192); this.v = new Uint16Array(8192); this.at = []; this.last = new Uint16Array(b.F.length); for (let i = 0; i < b.F.length; i++) this.last[i] = pack(b.F[i], b.S[i]); this.lumps = []; }
  lump(l) { this.lumps.push(l); }
  // t is the replay clock; b.now and the replay clock run together
  write(t) {
    const b = this.b, q = b.q, n0 = this.n; for (const k of q) { b.mark[k] = 0; const v = pack(b.F[k], b.S[k]), o = this.last[k]; if (Math.abs((v >> 8) - (o >> 8)) < 2 && Math.abs((v & 255) - (o & 255)) < 2) continue; if (this.n >= 3e6) break; if (this.n === this.k.length) { const K = new Uint32Array(this.n * 2), V = new Uint16Array(this.n * 2); K.set(this.k); V.set(this.v); this.k = K; this.v = V; } this.last[k] = v; this.k[this.n] = k; this.v[this.n++] = v; }
    q.length = 0; if (this.n > n0) this.at.push([t, this.n]);
  }
}
const pack = (f, s) => (clamp(Math.round(f * 100), 0, 255) << 8) | clamp(Math.round(s * 100), 0, 255);

// The banks as they were at one moment of the session. Looks like a SnowBank to whoever draws it.
export class BankPast {
  constructor(bank) { this.live = bank; this.shape = bank.shape; this.R = bank.R; this.K = bank.K; this.t = bank.t; this.rows = new Uint8Array(2 * bank.R); this.now = 0; this.#reset(); }
  #reset() { const B = this.shape; if (this.F) { this.F.set(B.F); this.S.set(B.S); } else { this.F = B.F.slice(); this.S = B.S.slice(); } this.i = 0; this.b = 0; this.l = 0; this.chunks = []; this.all = this.changed = true; }
  // t: replay clock. off: replay clock minus the bank's own clock
  seek(t, off = 0) {
    const G = this.live.log; if (!G) return; if (t < this.now - 1e-6) this.#reset(); this.now = t; this.clock = t - off; this.puffs = null;
    while (this.b < G.at.length && G.at[this.b][0] <= t) { const end = G.at[this.b++][1]; for (; this.i < end; this.i++) { const k = G.k[this.i], v = G.v[this.i]; this.F[k] = (v >> 8) / 100; this.S[k] = (v & 255) / 100; this.rows[(k / C) | 0] = 1; } this.changed = true; }
    while (this.l < G.lumps.length && G.lumps[this.l].t <= this.clock) { const l = G.lumps[this.l++]; this.chunks[l.id] = l; if (l.brk) (this.puffs ||= []).push(l); }
  }
}
