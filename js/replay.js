// Records a session as it runs and plays it back. No rendering, so it runs in Node.
// The tape stores what the drawing, spray, sound and dials read from a car, 30 times a second; playback fills
// stand-in cars with those values, so a replay goes through exactly the same code as driving does.
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), RPM = 60 / TAU;
const wrap = (a) => a - TAU * Math.round(a / TAU);
export const RATE = 30, EVERY = 8; // samples a second; physics steps per sample (240 / 30)
const CHUNK = 300, MAX_BYTES = 72e6; // ten seconds a chunk; about half an hour of a six-car race before the oldest part goes

const CAR = ['x', 'z', 'y', 'yaw', 'pitch', 'roll', 'vx', 'vz', 'ax', 'ay', 'beta', 'sw', 'engW', 'boost', 'load', 'throttle', 'brake', 'hand', 'scrape', 'steerF', 'steerR', 'plow', 'crush', 'hitX', 'hitZ', 'gear', 'hint'], LERP = 23; // the first 23 are blended between samples
const ENTRY = ['prog', 'lap', 'lapT', 'pos'], WHEEL = ['w', 'fz', 'slipV', 'h', 'steer', 'd'];
const oE = CAR.length, oW = oE + ENTRY.length, S = oW + WHEEL.length * 4, I = Object.fromEntries([...CAR, ...ENTRY].map((k, i) => [k, i]));

export class Tape {
  constructor(cars, far = 3.5) { this.cars = cars; this.far = far; /* metres between two samples that only a reset can cover */ this.chunks = []; this.first = 0; this.n = 0; this.t0 = null; this.events = []; this.cuts = Array.from({ length: cars }, () => []); this.max = Math.max(3, Math.floor(MAX_BYTES / (CHUNK * cars * S * 4))); this.off = false; }
  get start() { return (this.t0 ?? 0) + this.first / RATE; }
  get end() { return (this.t0 ?? 0) + Math.max(this.first, this.n - 1) / RATE; }
  get length() { return this.end - this.start; }
  write(ses) {
    if (this.off) return; if (this.t0 === null) this.t0 = ses.t; const q = this.n % CHUNK; if (q === 0) { this.chunks.push(new Float32Array(CHUNK * this.cars * S)); if (this.chunks.length > this.max) { this.chunks.shift(); this.first += CHUNK; } }
    const D = this.chunks.at(-1); ses.entries.forEach((e, k) => { const c = e.car, o = (q * this.cars + k) * S; for (let i = 0; i < oE; i++) D[o + i] = c[CAR[i]]; D[o + 3] = wrap(c.yaw); for (let i = 0; i < ENTRY.length; i++) D[o + oE + i] = e[ENTRY[i]];
      for (let w = 0; w < 4; w++) { const W = c.wheels[w], p = o + oW + w * WHEEL.length; D[p] = W.w; D[p + 1] = W.fz; D[p + 2] = W.slipV; D[p + 3] = W.h; D[p + 4] = W.steer; D[p + 5] = W.pr?.d ?? 0; }
      if (this.n > this.first) { const a = this.#at(k, this.n - 1); if (Math.hypot(a[0][a[1]] - c.x, a[0][a[1] + 1] - c.z) > this.far) this.cuts[k].push(this.t0 + this.n / RATE); } });
    this.n++;
  }
  note(t, ...e) { if (!this.off) this.events.push([t, ...e]); }
  #at(k, f) { f = clamp(f, this.first, this.n - 1); const c = Math.floor((f - this.first) / CHUNK); return [this.chunks[c], ((f % CHUNK) * this.cars + k) * S]; }
  get(k, t, name) { const [D, o] = this.#at(k, Math.round((t - this.t0) * RATE)); return D[o + I[name]]; }
  peek(k, t) { const [D, o] = this.#at(k, Math.round((t - this.t0) * RATE)); return { x: D[o], z: D[o + 1], y: D[o + 2], yaw: D[o + 3], vx: D[o + 6], vz: D[o + 7], speed: Math.hypot(D[o + 6], D[o + 7]), beta: D[o + I.beta], hint: D[o + I.hint] }; }
  // when did car k get this far round? null if it never did
  when(k, prog, before) { let a = this.first, b = clamp(Math.round((before - this.t0) * RATE), this.first, this.n - 1); const P = (f) => { const [D, o] = this.#at(k, f); return D[o + I.prog]; }; if (P(a) >= prog || P(b) < prog) return null; while (b - a > 1) { const m = (a + b) >> 1; if (P(m) >= prog) b = m; else a = m; } return this.t0 + b / RATE; }
  // fill a stand-in car (and its race entry) with the state at time t
  read(k, t, car, entry) {
    const f = clamp((t - this.t0) * RATE, this.first, this.n - 1), i = Math.floor(f); let u = f - i; const [A, a] = this.#at(k, i), [B, b] = this.#at(k, i + 1), jump = Math.hypot(A[a] - B[b], A[a + 1] - B[b + 1]) > this.far; if (jump) u = u < 0.5 ? 0 : 1; const N = u < 0.5 ? [A, a] : [B, b];
    for (let j = 2; j < LERP; j++) car[CAR[j]] = A[a + j] + (B[b + j] - A[a + j]) * u; for (const j of [I.yaw, I.beta]) car[CAR[j]] = A[a + j] + wrap(B[b + j] - A[a + j]) * u; for (let j = LERP; j < oE; j++) car[CAR[j]] = N[0][N[1] + j];
    const h = 1 / RATE, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 1 - h0, h3 = u3 - u2; for (const [j, v] of [[0, I.vx], [1, I.vz]]) car[CAR[j]] = jump ? N[0][N[1] + j] : h0 * A[a + j] + h1 * h * A[a + v] + h2 * B[b + j] + h3 * h * B[b + v]; // smooth path even at a quarter speed
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw); car.speed = car.pace = Math.hypot(car.vx, car.vz); if (car.run) car.pace *= Math.hypot(1, car.pitch); car.u = car.vx * s + car.vz * c; car.v = car.vx * c - car.vz * s;
    car.wheels.forEach((w, q) => { const p = a + oW + q * WHEEL.length, r = b + oW + q * WHEEL.length; for (let j = 0; j < 5; j++) w[WHEEL[j]] = A[p + j] + (B[r + j] - A[p + j]) * u; w.pr.d = N[0][N[1] + oW + q * WHEEL.length + 5]; w.x = car.x + s * car.wx[q] + c * car.wy[q]; w.z = car.z + c * car.wx[q] - s * car.wy[q]; });
    if (entry) { entry.prog = A[a + I.prog] + (B[b + I.prog] - A[a + I.prog]) * u; entry.lap = N[0][N[1] + I.lap]; entry.pos = N[0][N[1] + I.pos]; const l0 = A[a + I.lapT], l1 = B[b + I.lapT]; entry.lapT = l1 >= l0 ? l0 + (l1 - l0) * u : N[0][N[1] + I.lapT]; }
    return jump;
  }
}

const standIn = (c) => ({ spec: c.spec, run: c.run, slick: c.slick, wx: c.wx, wy: c.wy, fz0: c.fz0, half: c.half, a: c.a, b: c.b, justShifted: 0, shiftT: 0, get rpm() { return this.engW * RPM; }, wheels: c.wheels.map((w) => ({ rot: w.rot, x: 0, z: 0, pr: { d: 0 } })) });

export const SPEEDS = [0.25, 0.5, 1, 2, 4];
export class Replay {
  constructor(ses) {
    this.ses = ses; this.track = ses.track; this.mode = ses.mode; this.laps = ses.laps; this.tape = ses.tape;
    this.entries = ses.entries.map((e, k) => ({ k, name: e.name, livery: e.livery, spec: e.spec, isPlayer: !!e.isPlayer, model: e.model, dmg: e.car.dmg, car: standIn(e.car), prog: 0, lap: 0, lapT: 0, pos: k + 1 }));
    this.player = this.entries.find((e) => e.isPlayer); this.focus = this.player; this.playing = true; this.speed = 1; this.t = this.tape.start; const go = this.tape.events.find((e) => e[1] === 'go'); this.go = go ? go[0] : this.tape.start; this.seek(this.t);
  }
  get order() { return [...this.entries].sort((a, b) => a.pos - b.pos); }
  get ended() { return this.t >= this.tape.end - 1e-6; }
  #fill() { for (const e of this.entries) this.tape.read(e.k, this.t, e.car, e); }
  seek(t) { this.t = clamp(t, this.tape.start, this.tape.end); this.#fill(); for (const e of this.entries) { e.g = e.car.gear; e.car.justShifted = 0; } }
  // move on by real time dt; returns the replay time that passed and what happened in it
  advance(dt) {
    if (!this.playing) return { dt: 0, events: [], shift: 0 }; const a = this.t; this.t = Math.min(this.tape.end, a + dt * this.speed); const d = this.t - a; this.#fill(); let shift = 0;
    for (const e of this.entries) { const c = e.car; for (const w of c.wheels) w.rot += w.w * d; c.justShifted = e.g !== c.gear && c.gear > 0 && e.g > 0 ? Math.sign(c.gear - e.g) : 0; if (c.justShifted && e === this.focus) shift = c.justShifted; e.g = c.gear; }
    if (this.ended) this.playing = false; return { dt: d, events: this.tape.events.filter((e) => e[0] > a && e[0] <= this.t), shift };
  }
  toggle() { if (!this.playing && this.ended) this.seek(this.tape.start); this.playing = !this.playing; return this.playing; }
  // start lights as they stood at this moment: [how many, green]
  lights() { if (this.mode === 'practice' || this.t > this.go + 2.5) return [0, false]; if (this.t >= this.go) return [0, true]; let n = 0; for (const e of this.tape.events) if (e[1] === 'light' && e[0] <= this.t) n = e[2]; return [n, false]; }
  // seconds behind the car in front of the order, the way timing screens count them
  gap(e, lead = this.order[0]) { if (e === lead) return 0; const t = this.tape.when(lead.k, e.prog, this.t); return t === null ? null : this.t - t; }
}
