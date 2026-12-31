// Computer drivers. They use the same physics as the player: only steering, throttle and brake.
import { G } from './physics.js';
import { TYRE } from './cars-data.js';
import { KIT } from './run.js';
// how the drivers commit to a slide: extra attitude in the tightest corners (rad), yaw gain, look-ahead (s), held-back opposite lock, room left for the tail (m)
export const SLIDE = { deep: 0.7, gain: 2.6, lead: 0.5, soft: 1.0, edge: 1.5,
  // the throw, for tight corners only (measured from the Val Thorens onboard: 70 to 100 deg/s for about a second before the road bends, 60 to 80 deg held on power, then out)
  from: 0.040, full: 0.062, early: 0.45, most: 1.20, rate: 1.9, yacc: 3.4, kr: 0.9, slow: 0.45, push: 1.0, vmin: 6,
  // on the tracks with hills and mixed ground: less power while too fast, keep braking until the car is really across, back off the throw on loose ground, and brake for corners a little sooner
  over: 0.5, hold: 1, loose: 0.3, care: 0.95 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// how they drive where slicks hold: neat. look: s ahead; kr: how firmly they follow the bend; lat, brk, acc: share of the grip they plan with
export const NEAT = { near: 3.6, look: 0.34, kr: 0.30, lat: 0.90, brk: 0.74, acc: 0.85, from: 0.6 };

export function speedProfile(track, grip = 1, tune = {}, slick = false) {
  const { n, ds, lk } = track, M = new Float64Array(n), G0 = track.mix ? (slick > 1 ? track.r_mu : slick ? track.s_mu : track.g_mu) : null, fast = track.def.fast, most = fast || 42; for (let i = 0; i < n; i++) M[i] = TYRE.mu * grip * (G0 ? Math.min(G0[i], G0[(i + 4) % n]) * (1 + 0.05 * track.soft[i]) : track.hold(i, slick)) * (track.wl && track.wl[i] > -1e3 ? 0.9 : 1) * (track.pool ? 1 - 0.30 * Math.min(1, track.pool[i] / 0.012) : 1);
  const latF = tune.lat ?? (slick ? NEAT.lat : 0.92), brkF = tune.brk ?? (slick ? NEAT.brk : 0.80), accF = tune.acc ?? 0.85;
  const v = new Float64Array(n), up = (i) => G * (track.py[(i + 3) % n] - track.py[(i + n - 3) % n]) / (6 * ds); // hills help or hurt
  for (let i = 0; i < n; i++) v[i] = Math.min(most, Math.sqrt(M[i] * latF * G / Math.max(Math.abs(lk[i]), fast ? 0.001 : 0.004)));
  for (let pass = 0; pass < 2; pass++) {
    for (let q = n - 1; q >= 0; q--) { const i = q, j = (i + 1) % n; const mu = M[i], lat = v[j] * v[j] * Math.abs(lk[j]) / (M[j] * G); const a = Math.max(0.6, mu * G * brkF * Math.sqrt(Math.max(0.05, 1 - lat * lat)) + up(i)); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * a * ds)); }
    for (let q = 0; q < 2 * n; q++) { const i = q % n, j = (i + 1) % n; const mu = M[i], lat = v[i] * v[i] * Math.abs(lk[i]) / (mu * G); const a = Math.max(0.3, mu * G * accF * Math.sqrt(Math.max(0.05, 1 - lat * lat)) - up(i)); v[j] = Math.min(v[j], Math.sqrt(v[i] * v[i] + 2 * a * ds)); }
  }
  return v;
}

// How fast a run can be driven: grip in the bends, wings, power, drag and the slope, from a standing start to a stop beyond the finish.
export const RUN = { lat: 0.86, brk: 0.62, acc: 0.80, look: 0.72, near: 10, kr: 0.26, drift: 0.05 };
export function runProfile(track, spec, slick) {
  const { n, ds, lk, py } = track, v = new Float64Array(n), e = spec.engine, m = spec.mass, P = (e.kind === 'ev' ? e.watts : spec.power * 735.5) * 0.95, top = e.limit * 0.995 / (60 / (2 * Math.PI)) / e.ratios[e.ratios.length - 1] * TYRE.r, dn = KIT.down / m, cd = 0.46 / m, stop = track.end - Math.round(96 / ds);
  const down = (i) => G * (py[track.ix(i - 2)] - py[track.ix(i + 2)]) / (4 * ds), M = (i) => TYRE.mu * track.hold(i, slick), cap = new Float64Array(n);
  for (let i = 0; i < n; i++) { const k = Math.abs(lk[i]), mu = M(i) * RUN.lat, q = 8, bow = (py[track.ix(i + q)] - 2 * py[i] + py[track.ix(i - q)]) / (q * ds) ** 2, help = Math.max(0, -track.bank[i] * Math.sign(lk[i])) * G, den = k - mu * (dn + clamp(bow, -0.0006, 0.0004)); v[i] = cap[i] = i >= stop ? 0 : Math.min(top, den > 1e-6 ? Math.sqrt((mu * G + help) / den) : 200); }
  const left = (i, u) => { const a = u * u * Math.abs(lk[i]) / (M(i) * (G + dn * u * u)); return Math.sqrt(Math.max(0.05, 1 - a * a)); };
  for (let i = n - 2; i >= 0; i--) { const u = v[i + 1], a = Math.max(0.5, M(i) * RUN.brk * (G + dn * u * u) * left(i, u) + cd * u * u - down(i)); v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * a * ds)); }
  for (let i = 0; i < n - 1; i++) { if (i <= track.s0 - 24) { v[i] = Math.min(v[i], 4); continue; } const u = Math.max(3, v[i]), a = Math.min(M(i) * RUN.acc * (G + dn * u * u) * left(i, u), P / (u * m)) - cd * u * u - 0.017 * G + down(i); v[i + 1] = Math.min(v[i + 1], Math.sqrt(Math.max(1, u * u + 2 * a * ds))); }
  return v;
}

export class Driver {
  constructor(car, track, opts = {}) {
    this.car = car; this.track = track;
    this.skill = opts.skill ?? 1; this.flair = opts.flair ?? 1; // flair: how sideways they like it
    this.offset = 0; this.wantOffset = 0; this.seed = opts.seed ?? 1; this.t = 0;
    this.v = track.open ? runProfile(track, car.spec, car.slick) : speedProfile(track, track.mix ? SLIDE.care : 1, opts.tune, car.slick);
    this.ctl = { steer: 0, throttle: 0, brake: 0, hold: false };
    this.stuck = 0; this.rev = 0; this.commit = 0; this.sl = 0;
  }
  #tight(i, back, ahead) { // how much of a throw-it-in corner lies between here and there, 0..1, and which way
    const { lk, n, ds } = this.track; let best = 0, k0 = 0; for (let q = -Math.round(back / ds); q <= Math.round(ahead / ds); q += 2) { const k = lk[(i + q + n) % n]; if (Math.abs(k) > Math.abs(k0)) k0 = k; } best = clamp((Math.abs(k0) - SLIDE.from) / (SLIDE.full - SLIDE.from), 0, 1); return Math.sign(k0) * best;
  }
  // On a long run: look far ahead, hold the line, brake in time. No throwing the car about: at 300 km/h a few degrees are plenty.
  #run(dt, others) {
    const { car, track, ctl } = this, p = car.p, i = p.i ?? car.hint, spd = car.speed, ds = track.ds, at = (m) => track.ix(i + Math.round(m / ds)), here = track.line[i]; let want = 0, lift = 1;
    if (others) for (const o of others) { if (o === car) continue; const gap = (o.hint - i) * ds; if (gap > 80 || gap < -9) continue; const od = (o.p.d ?? 0) - (p.d ?? 0), close = spd - o.speed;
      if (gap > 3 && gap < 12 + Math.max(0, close) * 2.4 && Math.abs(od) < 3.1) { const L = (o.p.d ?? 0) - 3.4, R = (o.p.d ?? 0) + 3.4, room = track.w[i] - 2.4, sd = R > room ? -1 : L < -room ? 1 : (p.d ?? 0) >= (o.p.d ?? 0) ? 1 : -1; want = (o.p.d ?? 0) + sd * 3.6 - here; if (gap < 6 + Math.max(0, close) * 0.8 && Math.abs(od) < 2.1) lift = Math.min(lift, 0.94 - clamp(close * 0.02, 0, 0.3)); }
      else if (Math.abs(gap) <= 7 && Math.abs(od) < 3.6) want -= Math.sign(od || 1) * (4.4 - Math.abs(od)) * 1.1; }
    if (car.speed < 1) this.lane = p.d ?? 0; const own = clamp(1 - (i - track.s0) * ds / 280, 0, 1); // away from the start everybody keeps to the lane they stood in
    this.offset += clamp(want - this.offset, -3.6 * dt, 3.6 * dt); const past = i > track.s1 + 60 / ds, slot = past ? clamp((i - track.s1 - 60 / ds) * ds / 260, 0, 1) : 0, sway = Math.sin(this.t * 0.23 + this.seed * 7) * 5 * (1.1 - this.skill);
    const j = at(RUN.near + spd * RUN.look), lim = track.w[j] - 2.3, off = clamp(((track.line[j] + sway) * (1 - own) + (this.lane || 0) * own + this.offset) * (1 - slot) + slot * (((this.seed * 5) % 7) / 3 - 1) * (track.w[j] - 5), -lim, lim), tx = track.px[j] + track.tz[j] * off, tz = track.pz[j] - track.tx[j] * off;
    const dir = spd > 2 ? Math.atan2(car.vx, car.vz) : car.yaw, eta = wrap(Math.atan2(tx - car.x, tz - car.z) - dir), L = Math.hypot(tx - car.x, tz - car.z), curv = 2 * Math.sin(eta) / Math.max(L, 6), hold = TYRE.mu * track.hold(i, car.slick) * (G + KIT.down / car.spec.mass * spd * spd);
    const ay = clamp(curv * spd * spd / hold, -0.97, 0.97), bite = Math.abs(ay) < 1e-3 ? 0 : TYRE.peakLat * track.give(i, car.slick) * (1 - Math.sqrt(1 - ay * ay)) / ay, vf = Math.atan2(car.v + car.r * car.a, Math.max(car.u, 1));
    let df = vf + bite + (curv * spd - car.r) * RUN.kr + ay * RUN.drift * this.flair; if (spd < 3) df = eta * 1.2; ctl.steer = clamp(df / car.spec.front, -1, 1);
    const vt = Math.min(this.v[at(spd * 0.10)], this.v[i] + 2) * this.skill * lift, e = vt - spd, W = car.wheels, slip = (W[0].w + W[1].w + W[2].w + W[3].w) / 4 * TYRE.r - spd; let th = clamp(0.75 + e * 0.4, 0, 1), br = e < -1 ? clamp(-(e + 0.8) * 0.16, 0, 0.95) : 0; if (slip > 2.2 + 0.07 * spd) th *= clamp(1 - (slip - 2.2 - 0.07 * spd) / 4, 0.15, 1);
    let s = 0; for (const w of W) s = Math.min(s, w.sx); if (s < -0.22) br *= 0.4; const b = Math.abs(car.beta); if (b > 0.32 && spd > 25) { th *= 0.4; br = Math.min(br, 0.25); } if (past && vt < 2 && spd < 6) { th = 0; br = 1; }
    ctl.throttle = br > 0.03 ? 0 : th; ctl.brake = br; if (past || i < track.s0) { ctl.hand = 0; this.stuck = this.rev = this.turn = 0; if (car.gear < 1) car.gear = 1; car.autoShift(ctl); return ctl; }
    return this.#rescue(dt, i, p, spd, eta);
  }
  update(dt, others) {
    const { car, track, ctl } = this, n = track.n; this.t += dt; if (track.open) return this.#run(dt, others);
    const p = car.p, i = p.i ?? car.hint, spd = car.speed, slick = car.slick, here = track.hold(i, slick), neat = slick && here > NEAT.from, side = track.mix ? (slick > 1 ? track.r_side : slick ? track.s_side : track.side)[(i + Math.round(spd * 0.5 / track.ds)) % n] : 1, grip = TYRE.mu * G * here, flair = this.flair * side;
    // --- room for others
    let want = 0, lift = 1;
    if (others) for (const o of others) {
      if (o === car) continue;
      const dx = o.x - car.x, dz = o.z - car.z, dist = Math.hypot(dx, dz); if (dist > 16) continue;
      const vx = car.vx / (spd + 0.1), vz = car.vz / (spd + 0.1), ahead = dx * vx + dz * vz;
      const od = (o.p.d ?? 0) - (p.d ?? 0);
      if (ahead > 0.5 && ahead < 14 && Math.abs(od) < 2.6) {
        const sd = (o.p.d ?? 0) > 0 ? -1 : 1; want += sd * 2.8 * (1 - ahead / 18);
        const close = spd - (o.vx * vx + o.vz * vz);
        if (ahead < 4.6 + close * 0.9 && Math.abs(od) < 1.7) lift = Math.min(lift, 0.45);
      } else if (Math.abs(ahead) <= 3.6 && Math.abs(od) < 3) want -= Math.sign(od || 1) * 1.1;
    }
    this.offset += clamp(want - this.offset, -3.2 * dt, 3.2 * dt);
    const wobble = Math.sin(this.t * 0.31 + this.seed * 7) * 0.35 * (1.15 - this.skill) * 4;
    // --- aim point on the line, measured against the direction of travel, not the nose
    const look = neat ? NEAT.near + spd * NEAT.look : 4.2 + spd * 0.42, j = (i + Math.round(look / track.ds)) % n;
    const sb = Math.min(1, Math.abs(Math.sin(car.beta))), lim = track.w[j] - 1.55 - SLIDE.edge * sb, off = clamp(track.line[j] + this.offset + wobble, -lim, lim);
    const tx = track.px[j] + track.tz[j] * off, tz = track.pz[j] - track.tx[j] * off;
    const aim = Math.atan2(tx - car.x, tz - car.z), L = Math.hypot(tx - car.x, tz - car.z);
    const dir = spd > 2 ? Math.atan2(car.vx, car.vz) : car.yaw, eta = wrap(aim - dir);
    const curv = 2 * Math.sin(eta) / Math.max(L, 3);                       // path curvature we need
    const ayWant = clamp(curv * spd * spd / grip, -1.3, 1.3);
    if (neat) return this.#neat(dt, i, p, spd, eta, curv, grip, lift);
    // --- nose attitude: point into the corner ahead by an angle that grows with curvature
    const m = (i + Math.round((3 + spd * SLIDE.lead) / track.ds)) % n;
    // Val Thorens onboards show 60 degrees and more in the hairpins, far less in the quick bends
    const kk = Math.abs(track.lk[m]), deep = clamp((kk - 0.035) / 0.065, 0, 1), slide = Math.sign(track.lk[m]) * Math.min(1.25, (clamp(kk * 15, 0, 1) * 0.55 + deep * deep * (3 - 2 * deep) * SLIDE.deep) * flair) * clamp((spd - 4) / 5, 0, 1);
    const g = grip, vt = this.v[(i + Math.round(spd * 0.16 / track.ds)) % n] * this.skill * lift, S = SLIDE;
    const T = spd > S.vmin && flair > 0.5 ? this.#tight(i, 1, 2 + spd * S.early) : 0, com = this.commit += clamp(Math.abs(T) - this.commit, -2.2 * dt, 6 * dt);
    let want2 = slide; if (com > 0.02) { // point the nose along the push we need: across for the bend, back a little if too fast, forward again to leave
      let kA = 0; for (const u of [0, 0.35, 0.7, 1]) { const c = track.lk[(i + Math.round((2 + spd * S.early * u) / track.ds)) % n]; if (Math.abs(c) > Math.abs(kA)) kA = c; } const sg = Math.sign(kA || slide || 1), need = clamp(Math.max(Math.abs(kA) * spd * spd, sg * curv * spd * spd) / g, 0.15, 1.2), on = clamp((this.v[(i + Math.round((3 + spd * 0.5) / track.ds)) % n] * this.skill - spd) * S.push, -0.5, 1);
      want2 = slide + (sg * Math.min(S.most * Math.min(1.1, flair) * (track.mix ? 1 - S.loose * track.soft[i] : 1), Math.atan2(need, on)) - slide) * com; }
    this.sl += clamp(want2 - this.sl, -3 * dt, 3 * dt); if (com < 0.02) this.sl = slide;
    const yawWant = dir + want2, ey = wrap(yawWant - car.yaw), ae = Math.abs(ey);
    const calm = clamp(curv * spd + ey * SLIDE.gain, -3.4, 3.4), bold = clamp(curv * spd + Math.sign(ey) * Math.min(ae * 5, Math.sqrt(2 * S.yacc * ae) * 0.72, S.rate), -3.4, 3.4), rWant = calm + (bold - calm) * com;
    const vf = Math.atan2(car.v + car.r * car.a, Math.max(car.u, 1));
    const d0 = vf * 0.92 + ayWant * 0.16 + (calm - car.r) * 0.34 + (Math.abs(slide) > 0.4 && ey * slide > 0 ? ey * SLIDE.soft : 0), d1 = vf + (rWant - car.r) * S.kr; let df = d0 + (d1 - d0) * com;
    if (spd < 3) df = eta * 1.2;
    ctl.steer = clamp(df / car.spec.front, -1, 1);
    // --- speed
    const e = vt - spd, W = car.wheels, mw = (W[0].w + W[1].w + W[2].w + W[3].w) / 4 * TYRE.r;
    const slip = mw - spd;
    let th = clamp(0.35 + e * 0.55, 0, 1);
    const allow = 2.0 + 0.14 * spd + 2.5 * Math.abs(slide);
    if (slip > allow) th *= clamp(1 - (slip - allow) / 3, 0.15, 1);
    let br = e < -0.6 ? clamp(-e * 0.28, 0, 0.75) : 0;
    let s = 0; for (const w of W) s = Math.min(s, w.sx); if (s < -0.28) br *= 0.45;
    if (com > 0.3 && Math.abs(car.beta) > 0.25) { // sideways: the wheels do the braking and the turning, the pedal sets how hard they push
      const across = Math.abs(Math.sin(car.beta)), fast = clamp((spd - vt) / 4, 0, 1); const br0 = br; br *= 1 - com; th = Math.max(th * (1 - com), com * clamp(S.slow + 0.55 * across + (1 - fast) * 0.3, 0, 1) * (slip > allow + 3 ? 0.35 : 1)); if (track.mix) { th *= 1 - fast * S.over * com; br = Math.max(br, br0 * S.hold * (1 - across)); } }
    ctl.throttle = br > 0.05 ? 0 : th; ctl.brake = br;
    return this.#rescue(dt, i, p, spd, eta);
  }
  // --- slicks on a road that holds them: no throwing it in. The wheels are turned to the angle that gives the push the bend needs, and the pedals get what the bend leaves over.
  #neat(dt, i, p, spd, eta, curv, grip, lift) {
    const { car, track, ctl } = this, n = track.n, sp = car.spec, ay = clamp(curv * spd * spd / (grip * 1.02), -0.97, 0.97), bite = Math.abs(ay) < 1e-3 ? 0 : TYRE.peakLat * car.give * (1 - Math.sqrt(1 - ay * ay)) / ay, vf = Math.atan2(car.v + car.r * car.a, Math.max(car.u, 1));
    let df = vf + bite + (curv * spd - car.r) * NEAT.kr; if (spd < 3) df = eta * 1.2; ctl.steer = clamp(df / sp.front, -1, 1);
    const vt = Math.min(this.v[(i + Math.round(spd * 0.12 / track.ds)) % n], this.v[i] + 3) * this.skill * lift, e = vt - spd, W = car.wheels, slip = (W[0].w + W[1].w + W[2].w + W[3].w) / 4 * TYRE.r - spd, now = Math.min(0.99, Math.abs(car.r * spd) / grip), left = Math.sqrt(1 - Math.max(ay * ay, now * now));
    const watts = (sp.engine.kind === 'ev' ? sp.engine.watts : sp.power * 735.5) * 0.9, most = Math.max(0.12, 1.5 - spd / 8, left * grip * sp.mass * Math.max(spd, 5) / watts); /* off the line the engine has no power yet to spoil anything with */ let th = Math.min(clamp(0.45 + e * 0.5, 0, 1), most); const allow = 0.7 + (0.05 + 0.10 * car.give) * spd; if (slip > allow) th *= clamp(1 - (slip - allow) / 1.8, 0.12, 1);
    let br = e < -0.5 ? clamp(-(e + 0.3) * 0.26, 0, 0.92) * (0.35 + 0.65 * left) : 0, s = 0; for (const w of W) s = Math.min(s, w.sx); if (s < -0.05 - 0.14 * car.give) br *= 0.45; if (Math.abs(car.beta) > 0.35 && spd > 8) { th *= 0.5; br *= 0.5; }
    ctl.throttle = br > 0.04 ? 0 : th; ctl.brake = br; return this.#rescue(dt, i, p, spd, eta);
  }
  // --- lost it: back out of the snow, and if the car points the wrong way, swing it round with the handbrake and the front wheels pulling
  #rescue(dt, i, p, spd, eta) {
    const { car, track, ctl } = this, tw = wrap(Math.atan2(track.tx[i], track.tz[i]) - car.yaw), facing = Math.abs(tw), slow = spd < 1.6 && !ctl.hold; ctl.hand = 0;
    this.stuck = slow ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.turn ? facing < 0.55 || spd > 9 : facing > 1.25 && spd < 4.5 && !ctl.hold) { this.turn = this.turn ? 0 : Math.sign(tw) || 1; this.way = 1; this.rev = this.wait = 0; if (!this.turn) car.gear = 1; }
    if (this.turn) {
      const side = Math.sin(-tw), room = (q) => track.w[i] - Math.abs((p.d ?? 0) + side * q * 3.1); this.wait += slow ? dt : -dt; if (this.wait < 0) this.wait = 0; // side: how far the nose points towards the left bank
      if (room(this.way) < 0.4 && room(-this.way) > room(this.way) || this.wait > 0.7) { if (this.wait > 0.7 || (this.held = (this.held || 0) + dt) > 0.15) { this.way = -this.way; this.wait = this.held = 0; } } else this.held = 0;
      car.gear = this.way > 0 ? 1 : -1; ctl.brake = 0; ctl.throttle = this.way > 0 ? 1 : 0.9; ctl.steer = this.turn * this.way; ctl.hand = this.way > 0 && this.wait < 0.3 ? 1 : 0; return ctl;
    }
    if (this.rev > 0) {
      this.rev -= dt; ctl.throttle = 0.85; ctl.brake = 0; if (car.gear > 0) car.gear = -1; ctl.steer = -clamp(eta * 1.5, -1, 1); if (this.rev <= 0) { car.gear = 1; this.stuck = 0; }
    } else if (this.stuck > 1.1) this.rev = 1.2;
    car.autoShift(ctl);
    return ctl;
  }
}
