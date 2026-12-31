// One session on track: cars, rivals, lights, laps, positions. No rendering.
import { Vehicle, collide, applyAids } from './physics.js';
import { Driver } from './ai.js';
import { CARS, RIVALS } from './cars-data.js';
import { Tape, EVERY } from './replay.js';
import { SnowBank } from './snowbank.js';
import { Damage, LEVELS as HARM } from './damage.js';
import { geared, wanted } from './gearing.js';
import { suits, fitted } from './tyres.js';

export const heat = (track) => track.def.heat || 4; // timed laps in qualifying; fewer where a lap is long
export const STEP = 1 / 240, POINTS = [20, 17, 15, 13, 12, 11, 10, 9], QUALI_SHARE = 0.8; // the 2011 press kit: 80 % of the points come from the qualifying heats, 20 % from the final
const LEVELS = { easy: [0.86, 0.90], medium: [0.93, 0.965], hard: [0.985, 1.03] };
export const RUN_REC = 0.1; // seconds between two points of a ghost on a long run
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const fmt = (t) => (t == null || !isFinite(t) ? '-:--.---' : `${Math.floor(t / 60)}:${String((t % 60).toFixed(3)).padStart(6, '0')}`);

export class Session {
  // mode: practice | race | quali ; opts: {spec, set, laps, rivals, grid (array of entry indices), playerSlot}
  constructor(track, mode, opts) {
    Object.assign(this, { track, mode, opts, t: 0, phase: 'grid', lights: 0, lightT: -1.2, hold: 0.7 + Math.random() * 1.1, events: [], acc: 0 }); const set = opts.set;
    this.laps = track.open ? 1 : mode === 'practice' ? Infinity : mode === 'quali' ? heat(track) : opts.laps; this.entries = []; // down a mountain you go once
    const spec = opts.spec, camS = [0, 0.6, 1, 1.4][set.cam];
    this.player = { car: new Vehicle(geared(spec, wanted(track.def, set)), { camScale: camS, tyre: fitted(track.def, set) }), name: 'You', livery: { paint: spec.paint, number: spec.number }, spec, isPlayer: true };
    this.entries.push(this.player); const lv = LEVELS[set.level] || LEVELS.medium, others = CARS.filter((c) => c !== spec);
    if (mode === 'race') for (let i = 0; i < opts.rivals; i++) { const own = i < others.length, s = own ? others[i] : [spec, ...others][(i - others.length) % CARS.length], R = own ? s : RIVALS[(i - others.length) % RIVALS.length]; const f = opts.rivals > 1 ? i / (opts.rivals - 1) : 0.5, skill = lv[1] + (lv[0] - lv[1]) * f; const car = new Vehicle(geared(s, track.def.gears), { tyre: suits(track.def) }); this.entries.push({ car, name: R.driver, livery: { paint: R.paint, number: R.number, driver: R.driver }, spec: s, skill, flair: 0.75 + ((i * 37) % 10) / 14 }); }
    this.bank = new SnowBank(track, { log: true }); for (const E of this.entries) { E.car.snow = this.bank; if (HARM[set.damage]) E.car.dmg = new Damage(E.car, { level: HARM[set.damage], parts: E.spec.parts }); } this.cars = this.entries.map((E) => E.car);
    const order = opts.order && opts.order.length === this.entries.length ? opts.order : this.entries.map((_, i) => i).slice(1).concat(0); // quick race: you start last
    order.forEach((e, slot) => { const E = this.entries[e]; const row = slot >> 1; if (track.open) this.#grid(E, mode === 'race' ? 4.6 + (slot >> 2) * 8.5 : 5, mode === 'race' ? (1.5 - (slot & 3)) * 4.3 : 0); /* four abreast */ else this.#grid(E, mode === 'race' ? 4.2 + row * 6.6 + (slot & 1) * 2.4 : 5, mode === 'race' ? (slot & 1 ? -1.9 : 1.9) : 0); });
    for (const E of this.entries) if (!E.isPlayer) E.ai = new Driver(E.car, track, { skill: E.skill, flair: E.flair, seed: E.livery.number });
    this.ctl = {}; this.rank(); this.wrong = 0; this.tape = new Tape(this.entries.length, track.open ? 6 : 3.5); this.rec = []; this.recT = 0; this.held = true;
  }
  #grid(E, back, d) { const t = this.track, L = t.open ? t.s0 * t.ds : t.length, c = E.car; c.placeOnTrack(this.track, L - back, d); Object.assign(E, { prog: -back / this.track.ds, last: c.hint, lap: 0, lapT: 0, times: [], best: Infinity, total: 0, done: false, finish: null, sectors: [], delta: null, penalty: 0, top: 0 }); }

  // while the camera is still on its way to the car: engines run, nothing else happens and no clock starts
  idle(dt, raw) { this.acc += Math.min(dt, 0.1); while (this.acc >= STEP) { this.acc -= STEP; for (const e of this.entries) { const q = this.idling ||= { steer: 0, brake: 0, hand: 0, hold: true }; q.throttle = e.isPlayer ? raw?.throttle || 0 : 0.25 + 0.2 * Math.sin((this.idleT = (this.idleT || 0) + STEP) * 1.3 + e.livery.number); e.car.step(STEP, q, this.track); } } }
  get running() { return this.phase === 'go' || this.phase === 'done'; }
  update(dt, raw, inp) {
    this.acc += Math.min(dt, 0.1); const set = this.opts.set, P = this.player, pc = P.car; this.events.length = 0; pc.justShifted = 0;
    if (inp) { if (inp.hit('up')) { if (pc.shift(1)) this.events.push(['shift']); } if (inp.hit('down')) { if (pc.shift(-1)) this.events.push(['shift']); } }
    // automatic box also finds reverse for you
    let r = raw; if (!P.done && this.running) { if (set.auto && raw) { if (pc.gear < 0) { if (raw.throttle > 0.1 && raw.brake < 0.1) { if (pc.u > -1.5) pc.gear = 1; r = { steer: raw.steer, throttle: 0, brake: raw.throttle, hand: raw.hand }; } else r = { steer: raw.steer, throttle: raw.brake * 0.8, brake: 0, hand: raw.hand }; } else if (raw.brake > 0.2 && raw.throttle < 0.05 && pc.speed < 0.9) { this.revT = (this.revT || 0) + dt; if (this.revT > 0.22) { pc.gear = -1; this.revT = 0; } } else this.revT = 0; } }
    while (this.acc >= STEP) { this.acc -= STEP; this.#step(STEP, r, set); }
    this.rank(); for (const [k, a, b] of this.events) if (k !== 'shift') this.tape.note(this.t, k, a, k === 'lap' ? b : undefined);
    if (this.phase === 'go' && !P.done) { const i = pc.hint, f = pc.vx * this.track.tx[i] + pc.vz * this.track.tz[i]; const hd = Math.cos(pc.yaw - Math.atan2(this.track.tx[i], this.track.tz[i])); this.wrong = f < -2.5 && hd < -0.2 ? this.wrong + dt : 0; }
  }
  #step(dt, raw, set) {
    this.t += dt; const E = this.entries;
    if (this.phase === 'grid') { this.lightT += dt; if (this.mode === 'practice') { if (this.lightT > -0.6) this.#go(); } else { const n = Math.min(5, Math.max(0, Math.floor(this.lightT / 0.75) + 1)); if (n !== this.lights) { this.lights = n; this.events.push(['light', n]); } if (this.lightT > 0.75 * 4 + this.hold) this.#go(); } }
    this.k = (this.k || 0) + 1; const hold = this.phase === 'grid';
    for (const e of E) { const c = e.car; let ctl;
      if (e.isPlayer && !e.done) { ctl = applyAids(c, raw || { steer: 0, throttle: 0, brake: 0 }, set, this.ctl); ctl.hold = hold; if (set.auto && !hold && (this.k & 3) === 0) { const g = c.gear; c.autoShift(ctl); if (c.shiftT > 0 && c.shiftTo !== g && this.sh !== c.shiftTo) { this.sh = c.shiftTo; this.events.push(['shift']); } if (c.shiftT <= 0) this.sh = 0; } }
      else { if (e.isPlayer && !e.ai) e.ai = new Driver(c, this.track, { skill: 0.7 }); e.ai.ctl.hold = hold; if ((this.k & 1) === 0) e.ai.update(dt * 2, this.entries.map((q) => q.car)); ctl = e.ai.ctl; if (hold) { ctl.throttle = 0.4; ctl.steer = 0; } }
      c.step(dt, ctl, this.track); if (e.isPlayer && c.hit > 1.2 && this.t - (this.ht || 0) > 0.18) { this.ht = this.t; this.events.push(['wall', c.hit]); }
    }
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const h = collide(E[i].car, E[j].car); if (h > 0.8 && (E[i].isPlayer || E[j].isPlayer) && this.t - (this.ct || 0) > 0.15) { this.ct = this.t; this.events.push(['car', h]); } }
    if (!hold) for (const e of E) this.track.open ? this.#runcount(e, dt) : this.#lapcount(e, dt);
    if ((this.k & 3) === 0) { this.bank.step(dt * 4, this.cars); for (const c of this.cars) if (c.dmg) { c.dmg.step(dt * 4, this.t); if (c.dmg.lying.length) c.dmg.sweep(this.cars); } } if (this.k % EVERY === 0) { if (!this.tape.off) this.bank.log.write(this.t); this.tape.write(this); }
    if (this.track.open) { const P = this.player, c = P.car; if (P.lap && !P.done && P.lapT >= this.rec.length * RUN_REC) this.rec.push([+c.x.toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3), +this.track.baseHeight(c.p.i, c.p.f, c.p.d).toFixed(2), +c.steerF.toFixed(2), +c.steerR.toFixed(2), +c.pitch.toFixed(3)]); }
    else if (!hold && !this.player.done) { this.recT += dt; if (this.recT >= 0.05) { this.recT -= 0.05; const c = this.player.car; this.rec.push([+c.x.toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3), +this.track.baseHeight(c.hint, 0, c.p.d).toFixed(2), +c.steerF.toFixed(2), +c.steerR.toFixed(2)]); } }
  }
  #go() { this.phase = 'go'; this.lights = 0; this.goT = this.t; this.events.push(['go']); for (const e of this.entries) if (!e.isPlayer) e.react = 0; }
  // One run: the clock starts at the start line, is read at the splits and stops at the finish, each time to a fraction of a step.
  #runcount(e, dt) {
    const t = this.track, c = e.car, p0 = e.prog, p = e.prog = c.p.i + c.p.f - t.s0, over = (at) => clamp((p - at) / Math.max(1e-6, p - p0), 0, 1) * dt; if (e.done) return; e.total += dt; if (e.lap) { e.lapT += dt; e.top = Math.max(e.top, c.pace); }
    if (!e.lap && p >= 0) { e.lap = 1; e.lapT = over(0); if (e.isPlayer) this.rec = []; }
    if (e.lap && e.sectors.length < t.splits.length && p >= t.splits[e.sectors.length].at) { const k = e.sectors.length, T = e.lapT - over(t.splits[k].at); e.sectors.push(T); if (e.isPlayer) this.events.push(['split', k, T]); }
    if (e.lap && p >= t.m) { const T = e.lapT - over(t.m); e.times.push(T); e.best = e.lapT = T; e.done = true; e.finish = e.total - over(t.m); if (e.isPlayer) { this.phase = 'done'; this.events.push(['lap', T, e.sectors.length === t.splits.length, this.rec]); this.events.push(['finish']); } }
  }
  #lapcount(e, dt) {
    const n = this.track.n, c = e.car; let d = c.hint - e.last; if (d > n / 2) d -= n; if (d < -n / 2) d += n; e.last = c.hint; const p0 = e.prog; e.prog += d; if (e.done) return; e.lapT += dt; e.total += dt;
    if (p0 < 0 && e.prog >= 0 && e.lap === 0) { e.lap = 1; if (this.mode === 'practice') { e.lapT = 0; if (e.isPlayer) { this.rec = []; } } e.sectors = []; }
    if (e.lap && e.prog >= e.lap * n) { const T = e.lapT, clean = e.times.length > 0 || this.mode === 'practice'; e.times.push(T); const pb = T < e.best; if (pb) e.best = T; e.lapT = 0; e.lap++; if (e.isPlayer) { this.events.push(['lap', T, pb && clean, this.rec]); this.rec = []; } if (e.times.length >= this.laps) { e.done = true; e.finish = e.total; e.lap = this.laps; if (e.isPlayer) { this.phase = 'done'; this.events.push(['finish']); } } }
  }
  rank() { this.order = [...this.entries].sort((a, b) => (a.done && b.done ? a.finish - b.finish : a.done ? -1 : b.done ? 1 : b.prog - a.prog)); this.order.forEach((e, i) => { e.pos = i + 1; }); }
  reset() { const c = this.player.car, m = this.track.open ? 6 : 3, d = Math.max(-m, Math.min(m, c.p.d || 0)); if (!this.running) return; const h = c.hint; c.placeOnTrack(this.track, h * this.track.ds, d); this.player.last = c.hint; if (this.mode === 'practice') c.dmg?.repair(); }
  results() { // project anyone still circulating
    if (this.track.open) { const t = this.track, left = (e) => { const v = e.ai?.v; let s = 0; for (let i = Math.max(t.s0, e.car.hint); i < t.s1; i++) s += t.ds / Math.max(8, v ? v[i] * Math.min(1, e.skill || 1) : 60); return s; };
      return this.order.map((e) => { const total = e.finish ?? e.total + left(e); return { name: e.name, number: e.livery.number, car: e.spec.name, isPlayer: !!e.isPlayer, total, best: e.finish == null ? Infinity : e.best, top: e.top * 3.6, est: e.finish == null, i: this.entries.indexOf(e), paint: e.livery.paint }; }).sort((a, b) => a.total - b.total); }
    const n = this.track.n; return this.order.map((e) => { const done = e.finish ?? e.total * (this.laps * n + 5) / Math.max(1, e.prog + 5); return { name: e.name, number: e.livery.number, car: e.spec.name, isPlayer: !!e.isPlayer, total: Math.max(done, 0), best: e.best, est: e.finish == null, i: this.entries.indexOf(e), paint: e.livery.paint }; }).sort((a, b) => a.total - b.total);
  }
}

// Rivals' qualifying, driven for real by the same physics in the gaps between frames.
export class QualiSim {
  constructor(track, spec, set, rivals) { const s = new Session(track, 'race', { spec, set, laps: 2, rivals }); this.track = track; const bank = new SnowBank(track); for (const e of s.entries) e.car.snow = bank; this.list = s.entries.slice(1).map((e) => ({ e, car: e.car, ai: e.ai, name: e.name, laps: [], t: 0, prog: 0, last: 0, on: false, k: 0 })); this.i = 0; }
  run(ms) { if (this.track.open) return this.#down(ms); const end = performance.now() + ms, n = this.track.n; while (this.i < this.list.length && performance.now() < end) { const q = this.list[this.i]; if (!q.on) { q.on = true; q.car.placeOnTrack(this.track, this.track.length - 5, 0); q.last = q.car.hint; q.prog = -5; } for (let s = 0; s < 60; s++) { if ((q.k++ & 1) === 0) q.ai.update(STEP * 2); q.car.step(STEP, q.ai.ctl, this.track); q.t += STEP; let d = q.car.hint - q.last; if (d > n / 2) d -= n; if (d < -n / 2) d += n; q.prog += d; q.last = q.car.hint; if (q.prog >= n) { q.prog -= n; q.laps.push(q.t); q.t = 0; } if (q.laps.length >= 2 || q.t > 150) { if (q.laps.length < 2) q.laps = Array(2).fill(Math.max(80, this.track.length * 0.065)); this.i++; break; } } } return this.i >= this.list.length; }
  #down(ms) { const end = performance.now() + ms, t = this.track; while (this.i < this.list.length && performance.now() < end) { const q = this.list[this.i], c = q.car; if (!q.on) { q.on = true; c.placeOnTrack(t, t.s0 * t.ds - 5, 0); q.top = 0; } for (let s = 0; s < 60; s++) { if ((q.k++ & 1) === 0) q.ai.update(STEP * 2); c.step(STEP, q.ai.ctl, t); const p = c.p.i + c.p.f - t.s0; if (p >= 0) { q.t += STEP; q.top = Math.max(q.top, c.pace); } if (p >= t.m || q.t > 480) { q.laps = [q.t]; this.i++; break; } } } return this.i >= this.list.length; }
  results() { while (!this.run(50)); if (this.track.open) return this.list.map((q, i) => ({ name: q.name, number: q.e.livery.number, car: q.e.spec.name, total: q.laps[0], best: q.laps[0], top: q.top * 3.6, i: i + 1, paint: q.e.livery.paint })); return this.list.map((q, i) => { const [a, b] = q.laps, r = () => 1 + Math.random() * 0.022; const t = [a, b * r(), b * r(), b * r()].slice(0, heat(this.track)); return { name: q.name, number: q.e.livery.number, car: q.e.spec.name, total: t.reduce((x, y) => x + y, 0), best: Math.min(...t), i: i + 1, paint: q.e.livery.paint }; }); }
}
