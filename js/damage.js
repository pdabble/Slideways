// What knocks do to a car. No rendering, so it runs in Node.
// The physics reports the energy that goes into the bodywork, and where. Enough of it in one place becomes a dent;
// parts near the dent work loose, then tear off; lamps and glass break; steering, tyres, cooling and power suffer.
// Everything that shows is an event with a time, so the model, the replay and the television cameras read one list.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hypot = Math.hypot;
export const OFF = 0, LOOKS = 1, FULL = 2, LEVELS = { off: OFF, looks: LOOKS, full: FULL };
export const ZONES = ['Front', 'Front left', 'Left side', 'Rear left', 'Rear', 'Rear right', 'Right side', 'Front right'];
// at: middle of the part [left, up, forward]; wide: half its width; reach: how near a knock must be; hold: joules it takes before it hangs loose; tear: joules after that before it is gone
// size: half its height when it lies on the ground, kick: how it leaves the car
export const PARTS = {
  nose: { at: [0, 0.35, 1.92], wide: 0.7, reach: 0.75, hold: 5200, tear: 9500, size: 0.09, drag: 1 },
  tail: { at: [0, 0.40, -1.92], wide: 0.7, reach: 0.75, hold: 5200, tear: 9500, size: 0.09, drag: 1 },
  bonnet: { at: [0, 0.80, 1.45], wide: 0.5, reach: 1.0, hold: 9000, tear: 15000, size: 0.05, lift: 1 },
  wing: { at: [0, 1.25, -1.85], wide: 0.6, reach: 0.8, hold: 9000, tear: 9000, size: 0.14 },
  pod: { at: [0, 0.85, 1.75], wide: 0.4, reach: 0.65, hold: 7000, tear: 6000, size: 0.09 },
  mirrorL: { at: [0.93, 0.95, 0.60], wide: 0, reach: 0.95, hold: 1100, tear: 0, size: 0.05 },
  mirrorR: { at: [-0.93, 0.95, 0.60], wide: 0, reach: 0.95, hold: 1100, tear: 0, size: 0.05 },
  skirtL: { at: [0.86, 0.18, 0], wide: 0, long: 0.6, reach: 0.5, hold: 5000, tear: 5000, size: 0.03, drag: 1 },
  skirtR: { at: [-0.86, 0.18, 0], wide: 0, long: 0.6, reach: 0.5, hold: 5000, tear: 5000, size: 0.03, drag: 1 },
};
export const LAMPS = [[0.55, 1.9], [-0.55, 1.9], [0.66, -1.9], [-0.66, -1.9], [0, 1.75]]; // head left, head right, tail left, tail right, the row on the bonnet
const LAMP_HOLD = [1500, 1500, 1300, 1300, 4200], BINS = 16, MOST = 150;

export class Damage {
  constructor(car, { level = FULL, parts = Object.keys(PARTS), clock = null, shape = null } = {}) {
    this.car = car; this.level = level; this.clock = clock; this.shape = shape || { front: 1.98, rear: -1.93, half: car.half.w - 0.03 }; this.zc = (car.a - car.b) / 2 || 0; // body middle ahead of the centre of gravity
    this.bin = Array.from({ length: BINS }, () => ({ E: 0, a: 0, b: 0, ia: 0, ib: 0, rub: 0, last: -9, out: -9 })); this.now = 0; this.reset(parts);
  }
  reset(parts = Object.keys(this.parts)) {
    this.events ||= []; this.zone = new Float32Array(8); this.parts = {}; for (const id of parts) this.parts[id] = { hp: PARTS[id].hold, state: 0 }; this.lamps = LAMP_HOLD.slice(); this.glass = [0, 0, 0]; this.seed = 1; this.dents = 0;
    this.toe = 0; this.toeR = 0; this.grip = [1, 1, 1, 1]; this.drive = 1; this.leak = 0; this.cool = 1; this.heat = 0; this.power = 1; this.steam = 0; this.lying = [];
  }
  repair() { if (this.events.length) { this.reset(); this.note('r', {}); } }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  // from the physics: energy E (J) at a point a metres ahead of the centre of gravity and b to the left, pushing in along (ia, ib)
  take(a, b, ia, ib, E, rub = 0) {
    if (!(E > 0 || rub > 0)) return; const q = this.bin[((Math.round(Math.atan2(b * 2.2, a) / (Math.PI * 2) * BINS)) + BINS) % BINS]; q.E += E; q.a += a * E; q.b += b * E; q.ia += ia * E; q.ib += ib * E; q.rub += rub; q.last = this.now; if (E <= 0 && q.E < 1) { q.E += 1; q.a += a; q.b += b; q.ia += ia; q.ib += ib; }
  }
  // sixty times a second
  step(dt, t) {
    this.now += dt; this.t = t ?? this.now; const now = this.now, ready = []; let sum = 0; for (const q of this.bin) sum += q.E;
    for (const q of this.bin) { if (q.E <= 0) continue; const quiet = now - q.last > 0.035; if ((q.E > 300 || q.rub > 700) && (quiet ? now - q.out > 0.05 : now - q.out > 0.14 && now - q.last < 0.03 && q.E > 900)) ready.push(q); else if (quiet && now - q.last > 0.6) { q.E = q.a = q.b = q.ia = q.ib = q.rub = 0; } }
    // a flat hit lands on several points at once: make it one wide dent
    while (ready.length) { const q = ready.pop(), l = hypot(q.ia, q.ib) || 1, group = [q]; for (let i = ready.length - 1; i >= 0; i--) { const p = ready[i], m = hypot(p.ia, p.ib) || 1; if ((p.ia * q.ia + p.ib * q.ib) / (l * m) > 0.9 && hypot(p.a / p.E - q.a / q.E, p.b / p.E - q.b / q.E) < 1.5) { group.push(p); ready.splice(i, 1); } }
      let E = 0, a = 0, b = 0, ia = 0, ib = 0, rub = 0; for (const p of group) { E += p.E; a += p.a; b += p.b; ia += p.ia; ib += p.ib; rub += p.rub; } a /= E; b /= E; let wide = 0; for (const p of group) { wide = Math.max(wide, hypot(p.a / p.E - a, p.b / p.E - b)); p.out = now; p.E = p.a = p.b = p.ia = p.ib = p.rub = 0; } const m = hypot(ia, ib) || 1; this.#dent(a, b, ia / m, ib / m, E, wide, rub); }
    // loose parts work themselves off, a leaking radiator empties
    const v = this.car.speed || 0; for (const id in this.parts) { const p = this.parts[id], D = PARTS[id]; if (p.state !== 1) continue; if (D.drag) p.hp -= dt * v * 34; else if (D.lift) p.hp -= dt * Math.max(0, v - 19) * 520; else p.hp -= dt * v * 22; if (p.hp <= 0) this.#tear(id); }
    if (this.leak > 0) { this.cool = Math.max(0, this.cool - this.leak * dt / 26); const s = Math.round(this.leak * (0.35 + 0.65 * (1 - this.cool)) * 10) / 10; if (s !== this.steam) { this.steam = s; this.note('s', { v: s }); } }
    if (this.level === FULL) { const hot = clamp((0.55 - this.cool) / 0.55, 0, 1); this.heat += (hot - this.heat) * Math.min(1, dt * 0.4); this.power = Math.max(0.62, this.drive * (1 - 0.26 * this.heat)); }
  }
  note(k, o) { this.events.push({ t: this.t ?? this.now, k, ...o }); }
  #dent(a, b, ia, ib, E, wide, rub) {
    const S = this.shape, z = clamp(a - this.zc, S.rear, S.front), x = clamp(b, -S.half, S.half), end = clamp((Math.abs(z) - 1.0) / 0.55, 0, 1), k = E / 1000; let d = (0.026 * Math.sqrt(k) + k * 0.0046) * (0.42 + 0.58 * end); d = Math.min(d, 0.40);
    const zi = this.zoneAt(x, z), Z = this.zone, bite = d / (0.20 + 0.16 * end) * clamp(d / 0.05, 0.35, 1); Z[zi] = Math.min(1, Z[zi] + bite); for (const o of [1, 7]) Z[(zi + o) % 8] = Math.min(1, Z[(zi + o) % 8] + bite * (0.22 + 0.5 * Math.min(1, wide)));
    if (this.dents < MOST && (d > 0.006 || rub > 700)) { this.dents++; this.note('d', { x: +x.toFixed(3), y: +(0.42 + this.rnd() * 0.22).toFixed(3), z: +z.toFixed(3), nx: +ib.toFixed(3), nz: +ia.toFixed(3), d: +d.toFixed(4), r: +(0.36 + d * 0.9 + wide * 0.85).toFixed(3), m: +Math.min(1, d / 0.07 + rub / 9000).toFixed(2), s: Math.floor(this.rnd() * 97), E: Math.round(E) }); }
    const near = (p, half, long, reach) => { const dx = Math.max(0, Math.abs(x - p[0]) - half - wide), dz = Math.max(0, Math.abs(z - p[1]) - long); return clamp(1 - hypot(dx, dz) / reach, 0, 1); };
    for (const id in this.parts) { const D = PARTS[id], p = this.parts[id]; if (p.state === 2) continue; const w = near([D.at[0], D.at[2]], D.wide, D.long || 0, D.reach); if (w <= 0) continue; p.hp -= E * Math.min(1, w * 1.4) * clamp(E / 4500, 0.12, 1) /* small knocks hardly loosen anything */; if (p.hp <= 0) { if (p.state === 0 && D.tear > 0) { const over = -p.hp; p.state = 1; p.hp = D.tear - over * 0.5; p.side = x >= 0 ? -1 : 1; this.note('p', { id, st: 1, side: p.side, a: +(0.75 + this.rnd() * 0.5).toFixed(2) }); } if (p.hp <= 0) this.#tear(id, E); } }
    LAMPS.forEach(([lx, lz], i) => { if (this.lamps[i] <= 0) return; const w = near([lx, lz], i === 4 ? 0.3 : 0.1, 0, 0.55); if (w > 0 && (this.lamps[i] -= E * Math.min(1, w * 1.5) * clamp(E / 1800, 0.15, 1)) <= 0) this.note('l', { i }); });
    // glass: 0 windscreen, 1 left, 2 right
    const crack = (i, v, gx, gy, gz) => { if (v <= 0.05 || this.glass[i] >= 1) return; this.glass[i] = Math.min(1, this.glass[i] + v); this.note('g', { i, x: gx, y: gy, z: gz, v: +this.glass[i].toFixed(2) }); };
    if (z > 1.2) crack(0, clamp((E - 9000) / 26000, 0, 0.7), clamp(x * 0.6, -0.4, 0.4), 1.02 + this.rnd() * 0.2, 0.62); else if (Math.abs(x) > 0.6) crack(x > 0 ? 1 : 2, clamp((E - 6500) / 12000, 0, 1), x, 1.12, clamp(z, -0.6, 0.3));
    if (this.level < FULL) return; // the rest changes how the car drives
    const bend = Math.min(0.024, E / 520000), side = Math.abs(ib) > 0.15 ? -Math.sign(ib) : Math.sign(x) || 1, wf = clamp(1 - Math.abs(z - 1.35) / 0.8, 0, 1) * clamp((Math.abs(x) - 0.25) / 0.3, 0, 1), wr = clamp(1 - Math.abs(z + 1.35) / 0.8, 0, 1) * clamp((Math.abs(x) - 0.25) / 0.3, 0, 1);
    if (E > 1500) { this.toe = clamp(this.toe + side * bend * wf, -0.045, 0.045); this.toeR = clamp(this.toeR + side * bend * 0.6 * wr, -0.022, 0.022); const i = x > 0 ? 0 : 1; if (wf > 0) this.#wheel(i, E * wf); if (wr > 0) this.#wheel(i + 2, E * wr); }
    if (z > 1.3 && E > 3500) { this.leak = Math.min(1, this.leak + (E - 3500) / 42000); this.drive = Math.max(0.86, this.drive - E / 900000); } else if (z < -1.3 && E > 5000) this.drive = Math.max(0.86, this.drive - E / 1100000);
  }
  #wheel(i, E) { const g = this.grip[i], n = Math.max(0.86, g - E / 320000); this.grip[i] = n; if (g - n > 0.004) this.note('w', { i, v: +((1 - n) / 0.14).toFixed(2) }); }
  zoneAt(x, z) { const f = Math.abs(z) > 0.85; if (!f) return x > 0 ? 2 : 6; if (Math.abs(x) < 0.42 && Math.abs(z) > 1.55) return z > 0 ? 0 : 4; return z > 0 ? (x > 0 ? 1 : 7) : x > 0 ? 3 : 5; }
  #tear(id, E = 0) {
    const p = this.parts[id], D = PARTS[id], c = this.car; p.state = 2; if (id === 'bonnet' && this.parts.pod?.state < 2) this.#tear('pod'); const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = D.at[2] + this.zc, b = D.at[0], r = () => this.rnd(); const x = c.x + a * s + b * k, z = c.z + a * k - b * s, out = b ? Math.sign(b) : (r() - 0.5) * 1.2, f = 0.75 + r() * 0.25, jump = Math.min(2.4, Math.sqrt(E) / 60);
    const vx = (c.vx + c.r * (z - c.z)) * f + k * out * (0.8 + r()) , vz = (c.vz - c.r * (x - c.x)) * f - s * out * (0.8 + r()), up = id === 'bonnet' ? 2.6 + r() * 1.6 + (c.speed || 0) * 0.07 : id === 'wing' ? 1.2 + r() * 1.5 : 0.4 + r() * 0.9; this.#fly(id, x, (c.y || 0) + D.at[1], z, vx, up + jump, vz, c.yaw);
  }
  #fly(id, x, y, z, vx, vy, vz, yaw, hit) {
    const D = PARTS[id], r = () => this.rnd(), P = this.car.snow?.path?.(x, y, z, vx, vy, vz, D.size, this.car.hint, 4.6, r), v = hypot(vx, vz); const e = { id, st: 2, path: P?.seg || [[0, x, y, z, 0, 0, 0, 0, 0]], yaw: +yaw.toFixed(3), ax: r() * 6.28, turns: Math.max(1, Math.round(1 + r() * Math.min(3, v / 8))), end: +(r() * 6.28).toFixed(2), flip: r() < 0.4 ? 1 : 0, hint: P?.hint ?? this.car.hint }; if (hit) e.hit = +hit.toFixed(1); const B = this.car.snow; if (P && B.ground) { const p = place(P.seg, 99, [0, 0, 0]), g = (x, z) => B.ground(p[0] + x, p[2] + z, P.hint); e.tilt = [clamp((g(0.4, 0) - g(-0.4, 0)) / 0.8, -0.9, 0.9), clamp((g(0, 0.4) - g(0, -0.4)) / 0.8, -0.9, 0.9)].map((v) => +v.toFixed(3)); } this.note('p', e); const L = this.lying.find((q) => q.id === id); if (L) L.e = this.events.at(-1); else this.lying.push({ id, e: this.events.at(-1) });
  }
  // cars drive into what is lying about; hit: how fast the car was
  sweep(cars) {
    for (const q of this.lying) { const T = this.t - q.e.t, S = q.e.path, z = S[S.length - 1]; if (T < 0.35) continue; const p = place(q.e.path, T, this.pt ||= [0, 0, 0]); for (const c of cars) { const dx = p[0] - c.x, dz = p[2] - c.z; if (dx * dx + dz * dz > 6 || c.speed < 1.2 || p[1] > c.y + 0.7) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = dx * s + dz * k, b = dx * k - dz * s; if (Math.abs(a) > c.half.l + 0.2 || Math.abs(b) > c.half.w + 0.2) continue; const side = Math.sign(b) || 1, f = 0.7 + this.rnd() * 0.35; this.#fly(q.id, p[0], p[1] + 0.05, p[2], c.vx * f + k * side * (1 + this.rnd() * 2), 0.6 + this.rnd() * (0.6 + c.speed * 0.07), c.vz * f - s * side * (1 + this.rnd() * 2), q.e.yaw, c.speed); break; } }
  }
  // one figure for the readout: 0 whole, 1 a wreck
  get total() { let s = 0, m = 0; for (const v of this.zone) { s += v; m = Math.max(m, v); } let gone = 0, n = 0; for (const id in this.parts) { n++; gone += this.parts[id].state / 2; } return clamp(s / 8 * 0.62 + m * 0.20 + gone / Math.max(1, n) * 0.28, 0, 1); }
  get lit() { let k = 0, n = 0; const W = [1, 1, 0, 0, this.parts.pod ? 2 : 0]; W.forEach((w, i) => { n += w; if (this.lamps[i] > 0 && !(i === 4 && this.parts.pod?.state === 2)) k += w; }); return k / n; }
}
// where a thing on such a path is after u seconds (the same paths as the lumps of snow use)
export function place(seg, u, p) {
  let s = seg[0]; for (const q of seg) if (q[0] <= u) s = q; const d = Math.min(Math.max(0, u - s[0]), s[7]);
  if (s[8]) { const v = hypot(s[4], s[6]) || 1, x = v * d - 0.5 * s[5] * d * d, f = s[7] > 0 ? d / s[7] : 1; p[0] = s[1] + s[4] / v * x; p[2] = s[3] + s[6] / v * x; p[1] = s[2] + (s[9] - s[2]) * f; } else { p[0] = s[1] + s[4] * d; p[1] = s[2] + s[5] * d - 4.905 * d * d; p[2] = s[3] + s[6] * d; } return p;
}
export const pathEnd = (seg) => { const s = seg[seg.length - 1]; return s[0] + s[7]; };
