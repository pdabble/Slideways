// Vehicle simulation. Pure JS, no rendering, so it runs in Node for tuning (tools/laps.mjs).
// Axes: yaw 0 faces +Z, +X is the car's LEFT, +Y up. Positive yaw rate turns left.
// Per car: planar body (3 dof) + heave/pitch/roll on real springs (3) + four spinning wheels (4) + engine (1).
import { TYRE, stance } from './cars-data.js';
import { WADE, SETS, SORT, afloat } from './ground.js';
import { SnowBank } from './snowbank.js';
import { KIT } from './run.js';

export const G = 9.81;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RPM = 60 / (2 * Math.PI), ICE = { mu: 1, peak: 1, slide: 1, drag: 0 }, BARE = SETS.map((s) => ({ ...s.ice, drag: 0 })); // clean ice on studs, and on every sort of tyre

function lut(t, x) {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x < t[i][0]) { const a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
  return t[t.length - 1][1];
}

// automatic box, in seconds unless noted: smoothing of wheel speed; slide angle (rad) that counts as a slide; how long revs must stay high or low; how long a gear is kept
export const AUTO = { smooth: 0.35, slide: 0.30, room: 1.12, up: 0.10, upSlide: 0.35, limiter: 0.45, down: 0.25, downStop: 0.08, hold: 1.6, holdStop: 0.45 };

export class Vehicle {
  constructor(spec, opts = {}) {
    this.spec = spec;
    this.camScale = opts.camScale ?? 1;   // 0 = rear steer off, 1 = standard cam, >1 aggressive
    this.gripScale = opts.gripScale ?? 1;
    this.slick = SORT[opts.tyre] || 0; this.give = 1; // what is on the wheels (tyres.js), and how far it can slip on this ground against studs on ice
    this.a = spec.wheelbase * (1 - spec.frontWeight); // CG to front axle
    this.b = spec.wheelbase * spec.frontWeight;       // CG to rear axle
    const t = stance(spec, this.slick, 0), tr = stance(spec, this.slick, 1);
    this.wx = [this.a, this.a, -this.b, -this.b];     // forward position of FL FR RL RR
    this.wy = [t, -t, tr, -tr];                         // left position
    const mf = spec.mass * G * spec.frontWeight / 2, mr = spec.mass * G * (1 - spec.frontWeight) / 2;
    this.fz0 = [mf, mf, mr, mr];
    this.half = spec.half || { l: 1.97, w: 0.88 }; if (this.slick) this.half = { l: this.half.l, w: this.half.w + 0.10 }; /* the wide wheels stand out of the arches */    // body half extents for contact
    this.wheels = [0, 1, 2, 3].map(() => ({ w: 0, rot: 0, fz: 0, comp: 0, steer: 0, slipV: 0, sx: 0, sy: 0, x: 0, z: 0, h: 0, fx: 0, fy: 0, sat: 0 }));
    this.p = {}; this.tmp = {};
    this.place(0, 0, 0, 0);
  }

  place(x, z, yaw, h, hint = -1) {
    Object.assign(this, {
      x, z, yaw, vx: 0, vz: 0, r: 0, y: h, vy: 0, pitch: 0, pv: 0, roll: 0, rv: 0, sw: 0, hint,
      gear: 1, shiftT: 0, shiftTo: 0, engW: (this.spec.engine.idle || 0) / RPM, boost: 0, cutT: 0,
      u: 0, v: 0, speed: 0, pace: 0, grab: 8, beta: 0, ax: 0, ay: 0, hit: 0, core: 0, hitX: 0, hitZ: 0, scrape: 0, plow: 0, crush: 0, throttle: 0, brake: 0, hand: 0, free: false, load: 0, clutch: 0, stuckT: 0, airborne: false,
    });
    for (const w of this.wheels) { w.w = 0; w.sx = w.sy = w.slipV = 0; } this.box = { t: this.now ||= 0, w: 0, up: 0, down: 0, held: 0 };
  }
  placeOnTrack(track, s, d = 0) {
    const p = track.pointAt(s, d);
    this.place(p.x, p.z, p.yaw, p.y, p.i);
    this.settle(track);
  }
  settle(track) { for (let i = 0; i < 240; i++) this.step(1 / 240, { steer: 0, throttle: 0, brake: 1, hold: true }, track); this.vx = this.vz = this.r = 0; }

  get rpm() { return this.engW * RPM; }
  shift(dir) {
    const n = this.spec.engine.ratios.length;
    if (this.spec.engine.kind === 'ev') { if (dir < 0 && this.speed < 2) this.gear = -1; else if (dir > 0) this.gear = 1; return false; }
    if (this.shiftT > 0) return false;
    let g = this.gear + dir; if (g === 0) g = dir > 0 ? 1 : -1;
    if (g < -1 || g > n || g === this.gear) return false;
    if (g === -1 && this.speed > 3) return false;
    if (dir < 0 && g > 0 && this.#driveRpm(g) > this.spec.engine.limit * 1.06) return false; // money shift guard
    this.shiftTo = g; this.shiftT = this.spec.engine.shiftTime; this.justShifted = dir;
    return true;
  }
  #ratio(g) { const r = this.spec.engine.ratios; return g < 0 ? -r[0] : r[g - 1]; }
  #meanW() { const w = this.wheels; return this.free ? (w[0].w + w[1].w) / 2 : (w[0].w + w[1].w + w[2].w + w[3].w) / 4; }
  #driveRpm(g) { return Math.abs(this.#meanW() * this.#ratio(g)) * RPM; }

  // Automatic box. It judges by smoothed wheel speed, so a burst of wheelspin is not a reason to change; it holds the gear
  // through a slide, and it waits before undoing its last change. Pulling on the limiter or braking hard cuts the wait short.
  autoShift(ctl) {
    const e = this.spec.engine; if (e.kind === 'ev' || this.gear < 1) return;
    const B = this.box, dt = Math.min(0.1, this.now - B.t); B.t = this.now; if (dt <= 0) return;
    const road = this.speed / TYRE.r, W = Math.max(road, Math.abs(this.#meanW())); B.w += (W - B.w) * Math.min(1, dt / AUTO.smooth);
    if (this.shiftT > 0) { B.held = 0; B.up = B.down = 0; return; }
    B.held += dt; if (this.free) { B.up = B.down = 0; return; } // hold the gear while the handbrake is on
    if (this.gear > 1 && this.speed < 3 && (ctl.throttle || 0) > 0.2 && B.held > 0.3 && this.#driveRpm(1) < e.shiftUp) { this.shiftTo = 1; this.shiftT = e.shiftTime; this.justShifted = -1; return; } // stopped by a wall: straight back to first
    const r = this.#ratio(this.gear), top = this.gear >= e.ratios.length, slide = Math.abs(this.beta) > AUTO.slide && this.speed > 4, stop = (ctl.brake || 0) > 0.25;
    // up: the engine is at the top of its range and the speed is real, not just spin
    const next = top ? 0 : B.w * this.#ratio(this.gear + 1) * RPM, want = !top && !stop && this.rpm > e.shiftUp && next > e.shiftDown * AUTO.room; B.up = want ? B.up + dt : Math.max(0, B.up - dt * 2);
    if (want && B.up > (slide ? AUTO.upSlide : AUTO.up) && (B.held > AUTO.hold || B.up > AUTO.limiter)) { this.shift(1); return; }
    // down: the engine has really dropped out of its useful range
    if (this.gear < 2) { B.down = 0; return; } const now = B.w * r * RPM, lower = Math.max(B.w, W) * this.#ratio(this.gear - 1) * RPM, bog = now < e.shiftDown && lower < e.shiftUp * 0.86; B.down = bog ? B.down + dt : 0;
    if (bog && B.down > (stop ? AUTO.downStop : AUTO.down) && B.held > (stop ? AUTO.holdStop : AUTO.hold)) this.shift(-1);
  }

  // ctl: { steer -1..1 (left +), throttle 0..1, brake 0..1, hand 0..1, hold }
  // The handbrake is ours: the real cars had none. It works like a rally car's: locks the rear wheels and frees them from the engine.
  step(dt, ctl, track) {
    const sp = this.spec, W = this.wheels, T = TYRE; this.now += dt;
    // --- steering: hands move the wheel at a finite rate; rear follows through the cam
    const target = clamp(ctl.steer, -1, 1) * sp.lock;
    this.sw += clamp(target - this.sw, -15.5 * dt, 15.5 * dt);
    const sw = this.sw, asw = Math.abs(sw);
    const df = sp.front * sw / sp.lock;
    const c = sp.cam, over = clamp((asw - c.dead) / (sp.lock - c.dead), 0, 1);
    const dr = -Math.sign(sw) * c.max * this.camScale * over * (0.55 + 0.45 * over);
    this.steerF = df; this.steerR = dr;
    W[0].steer = W[1].steer = df; W[2].steer = W[3].steer = dr;
    // a little Ackermann
    const ack = 0.10 * df * Math.abs(df) / sp.front; W[0].steer += ack; W[1].steer -= ack; const D0 = this.dmg?.level === 2 ? this.dmg : null; if (D0) { W[0].steer += D0.toe; W[1].steer += D0.toe; W[2].steer += D0.toeR; W[3].steer += D0.toeR; }

    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const u = this.vx * sy + this.vz * cy, v = this.vx * cy - this.vz * sy; // body frame: forward, left
    const pr = track.project(this.x, this.z, this.hint, this.p); this.hint = pr.i;

    const B = this.snow || (track.snow ||= new SnowBank(track)); // whose snow this car digs in
    // slope of the road here, along it and across it. On a long run (track.open) the cars wear the speed kit: stiffer springs, wings, a fin.
    const O = track.open ? KIT : null, n = track.n; this.run = !!O; const i0 = pr.i, ia = (i0 + n - 2) % n, ib = (i0 + 2) % n, gs = (track.py[ib] - track.py[ia]) / (4 * track.ds), gd = track.bank[i0];
    const fall = O ? gs * (this.vx * track.tx[i0] + this.vz * track.tz[i0]) + gd * (this.vx * track.tz[i0] - this.vz * track.tx[i0]) : 0, stiff = O ? O.spring : 1; // how fast the road itself drops away below the car

    // --- vertical: per-wheel springs against the ice
    let fzSum = 0, mPitch = 0, mRoll = 0;
    const comp = this.tmp;
    for (let i = 0; i < 4; i++) {
      const w = W[i], ax = this.wx[i], ly = this.wy[i];
      w.x = this.x + sy * ax + cy * ly; w.z = this.z + cy * ax - sy * ly;
      const h = track.height(w.x, w.z, pr.i, (w.pr ||= {}));
      const dh = w.hInit ? fall + clamp((h - w.h) / dt - fall, -6, 6) : 0; w.h = h; w.hInit = true;
      const k = sp.spring[i >> 1] * stiff, cd = sp.damp[i >> 1] * (O ? O.damp : 1);
      const x0 = this.fz0[i] / k;
      const q = x0 - (this.y + ax * this.pitch + ly * this.roll - h);
      const qd = dh - (this.vy + ax * this.pv + ly * this.rv);
      w.comp = q;
      let f = k * q + cd * qd * (qd < 0 ? 1.15 : 0.8);
      if (q > 0.19) f += (q - 0.19) * 160000;       // bump stop
      comp[i] = f;
    }
    for (let ax = 0; ax < 2; ax++) {
      const l = W[ax * 2], r = W[ax * 2 + 1], f = sp.arb[ax] * stiff * (l.comp - r.comp);
      comp[ax * 2] += f; comp[ax * 2 + 1] -= f;
    }
    let grounded = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i]; w.fz = w.comp > -0.02 ? clamp(comp[i], 0, O ? 28000 : 16000) : 0;
      if (w.fz > 0) grounded++;
      fzSum += w.fz; mPitch += w.fz * this.wx[i]; mRoll += w.fz * this.wy[i];
    }
    this.airborne = grounded === 0;

    // --- driveline torque at each wheel
    const e = sp.engine, tq = this.tq ||= [0, 0, 0, 0];
    let thr = clamp(ctl.throttle, 0, 1); const brk = clamp(ctl.brake, 0, 1);
    this.throttle = thr; this.brake = brk; const hb = this.hand = clamp(ctl.hand || 0, 0, 1), free = this.free = hb > 0.15;
    let Ieff = T.inertia;
    if (e.kind === 'ev') {
      const dir = this.gear < 0 ? -1 : 1, regen = brk > 0.02 ? 1 : 0.45 * (1 - Math.min(1, thr * 5));
      for (let ax = 0; ax < 2; ax++) {
        const m = (W[ax * 2].w + W[ax * 2 + 1].w) / 2, share = ax ? 1 - sp.split : sp.split;
        let t = Math.min(e.wheelTorque, e.watts / Math.max(Math.abs(m), 8)) * thr * share * dir * (D0 ? D0.power : 1);
        if (Math.abs(m) * e.ratios[0] * RPM > e.limit) t = 0;
        t -= Math.tanh(m * 0.25) * e.regen * regen * share;
        tq[ax * 2] = tq[ax * 2 + 1] = ax && free ? 0 : t / 2;
      }
      this.engW = Math.abs(this.#meanW()) * e.ratios[0]; Ieff += e.inertia * e.ratios[0] ** 2 / 2;
      this.load += (thr - this.load) * Math.min(1, dt * 20); this.clutch = 1;
    } else {
      if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= 0) this.gear = this.shiftTo; }
      const R = this.#ratio(this.gear), wd = this.#meanW() * R, rpm = this.engW * RPM;
      if (rpm > e.limit) this.cutT = 0.035;
      const cut = this.cutT > 0 || this.shiftT > 0; if (this.cutT > 0) this.cutT -= dt;
      if (rpm < e.idle && thr < 0.15) thr = 0.15;
      let te = lut(e.torque, rpm);
      if (e.kind === 'turbo') {
        const want = thr * clamp((rpm - 2300) / 2200, 0, 1);
        this.boost += (want - this.boost) * dt * (want > this.boost ? 0.9 + 3.6 * clamp((rpm - 2500) / 3500, 0, 1) : 3.2);
        te *= 1 + e.boostGain * this.boost;
      }
      const drag = e.brake * (0.35 + 0.65 * rpm / e.limit);
      if (D0) te *= D0.power;
      const tEng = (cut ? 0 : te * thr) - drag * (1 - thr * 0.9) - (rpm < 300 ? -40 : 0);
      this.load += ((cut ? 0 : thr) - this.load) * Math.min(1, dt * 25);
      // clutch: solid when speeds match, slips off the line
      const low = Math.abs(wd) * RPM < e.idle * 1.35;
      let cap = this.shiftT > 0 || ctl.hold ? 0 : 900;
      if (cap && low) cap = 900 * clamp((rpm - e.idle * 1.1) / 2600, 0, 1) * (thr > 0.05 ? 1 : 0.0);
      const Id = (free ? 2 : 4) * T.inertia / (R * R);
      const tc = clamp((this.engW - wd) / (dt * (1 / e.inertia + 1 / Id)), -cap, cap);
      this.clutch = cap > 0 ? 1 : 0;
      this.engW = Math.max(0, this.engW + dt * (tEng - tc) / e.inertia);
      for (let i = 0; i < 4; i++) tq[i] = tc * R * (free ? (i < 2 ? 1 : 0) : i < 2 ? sp.split : 1 - sp.split) / 2;
    }

    // --- tyres
    let Fx = 0, Fy = 0, Mz = 0, Mp = 0, Mr = 0, most = 0;
    const sub = Ieff;
    for (let i = 0; i < 4; i++) {
      const w = W[i], cs = Math.cos(w.steer), sn = Math.sin(w.steer);
      const px = u - this.r * this.wy[i], py = v + this.r * this.wx[i];
      const vl = px * cs + py * sn, vt = -px * sn + py * cs;
      const wr = w.w * T.r, den = Math.max(Math.abs(vl), Math.abs(wr) * 0.8, 2.2);
      const sx = (wr - vl) / den, st = -vt / Math.max(Math.abs(vl), 2.2, Math.abs(wr) * 0.45);
      const pd = Math.abs(w.pr.d), gr = track.grip(w.pr.i, clamp(w.pr.d, -20, 20)), on = track.mix ? track.feel(w.pr.i, w.pr.d, (w.on ||= {}), this.slick) : this.slick ? BARE[this.slick] : ICE, wet = w.wet = track.wl ? track.depth(w.pr) : track.film ? track.film(w.x, w.z, w.pr) : 0;
      const pL = T.peakLong * on.peak, nx = sx / pL, ny = st / (T.peakLat * on.peak), rho = Math.hypot(nx, ny) + 1e-9, Sl = T.slide * on.slide;
      const g = rho < 1 ? 2 * rho / (1 + rho * rho) : Sl + (1 - Sl) * 2 * rho / (1 + rho * rho);
      if (i === 0) this.give = on.peak; const mu = T.mu * this.gripScale * gr * on.mu * (track.film ? afloat(wet, Math.abs(vl), this.slick) : this.slick ? 1 / (1 + (this.slick > 1 ? 5 : 14) * wet) /* no grooves: they float up at once */ : 1 - 0.9 * Math.min(0.4, wet)) * (1 - 0.10 * (w.fz / this.fz0[i] - 1));
      const D = mu * w.fz * (D0 ? D0.grip[i] : 1), f = D * g / rho; most += D;
      let fl = f * nx, ft = f * ny;
      w.sx = sx; w.sy = st; w.sat = rho; w.slipV = Math.hypot(wr - vl, vt); w.fx = fl; w.fy = ft; w.off = pd - track.w[w.pr.i];
      // wheel spin, implicit in tyre stiffness so it is stable at 240 Hz
      const K = f / pL / den * T.r;
      let nw = w.w + dt * (tq[i] - fl * T.r) / (sub + dt * K * T.r);
      const bt = (brk * sp.brake[i >> 1] * (i > 1 ? REAR[this.slick] : 1) + (i > 1 ? hb * 1700 : 0)) * dt / sub + (ctl.hold ? 1e3 : 0);
      nw = Math.abs(nw) <= bt ? 0 : nw - Math.sign(nw) * bt;
      w.w = nw;
      // loose snow at the edge drags
      if (w.off > -0.75 && w.fz > 0) { let dgr = B.wheel(w, dt, Math.hypot(vl, vt)); if (dgr < 0) dgr = clamp((w.off + 0.5) * 420, 0, 520); const vv = Math.hypot(vl, vt) + 0.5; fl -= dgr * vl / vv; ft -= dgr * vt / vv; }
      if ((wet > 0.01 || on.drag > 0) && w.fz > 0) { const vv = Math.hypot(vl, vt) + 0.5, q = (on.drag * w.fz * Math.min(1, vv / 2) + WADE * wet * vv * Math.min(vv, 14)) / vv; fl -= q * vl; ft -= q * vt; } // soft ground holds the car back, water far more
      const bx = fl * cs - ft * sn, by = fl * sn + ft * cs;
      Fx += bx; Fy += by; Mz += by * this.wx[i] - bx * this.wy[i];
    }
    // limited-slip couplings: front, rear, centre
    const lock = (A, B, lim) => { // A,B arrays of wheel indices
      const ma = A.reduce((s, i) => s + W[i].w, 0) / A.length, mb = B.reduce((s, i) => s + W[i].w, 0) / B.length;
      const d = clamp((ma - mb) * 0.5, -lim * dt / sub, lim * dt / sub);
      for (const i of A) W[i].w -= d / A.length * (A.length); for (const i of B) W[i].w += d / B.length * (B.length);
    };
    lock(FL_, FR_, sp.lsd[0]); lock(RL_, RR_, sp.lsd[1]); if (sp.centre && !free) lock(F_, R_, sp.centre / 2);
    for (const w of W) w.rot += w.w * dt; this.grab += (most / sp.mass - this.grab) * Math.min(1, dt * 6); // what the tyres could hold right now, m/s^2

    // --- body forces
    Mp += Fx * sp.cgH; Mr += Fy * sp.cgH;
    const spd = Math.hypot(u, v);
    const drag = 0.46 * spd * spd * (O ? 1 + O.broad * (v / (spd + 0.1)) ** 2 : 1) + (grounded ? 0.014 * sp.mass * G * Math.min(1, spd) : 0);
    if (spd > 0.05) { Fx -= drag * u / spd; Fy -= drag * v / spd; }
    // hill: gravity along the smooth surface
    const Df = O && u > 0 ? O.down * u * spd : 0, Gh = O ? Math.max(0, fzSum - Df) / sp.mass : G, gx = -Gh * (gs * track.tx[i0] + gd * track.tz[i0]), gz = -Gh * (gs * track.tz[i0] - gd * track.tx[i0]);
    if (O) { Fy -= O.side * spd * v; this.vy -= Df / sp.mass * dt; Mp += Df * O.back + O.arrow * spd * (spd * clamp(this.vy / Math.max(spd, 8) - this.pitch, -0.3, 0.3) - 40 * this.pv); }
    let ax = Fx / sp.mass, ay = Fy / sp.mass;
    let wax = ax * sy + ay * cy + (ctl.hold ? 0 : gx), waz = ax * cy - ay * sy + (ctl.hold ? 0 : gz);
    let mz = Mz - this.r * 140 * Math.min(1, spd / 3);
    if (O) { mz += O.fin * u * v; // the fin turns the nose into the wind
      // both ends of a run lie in deep snow with a wall behind it
      const e1 = track.end * track.ds, e0 = track.begin * track.ds, p = Math.max(pr.s - (e1 - 70), e0 + 12 - pr.s), q = p > 0 ? Math.min((2 + p * 0.30) * Math.min(1, spd), spd / dt) / (spd + 1e-6) : 0; wax -= this.vx * q; waz -= this.vz * q;
      const over = pr.s > e1 ? pr.s - e1 : pr.s < e0 ? pr.s - e0 : 0; if (over) { const vt = this.vx * track.tx[i0] + this.vz * track.tz[i0], a = -over * 70 - (vt * over > 0 ? vt * 9 : 0); wax += track.tx[i0] * a; waz += track.tz[i0] * a; } }

    // --- snow banks: loose snow drags, packed snow pushes back and breaks, the core is hard (snowbank.js)
    { const f = Math.max(0, 1 - dt * 12), q = Math.max(0, 1 - dt * 9); this.hit = this.core = 0; this.scrape *= f; this.plow *= q; this.crush *= q; }
    if (Math.abs(pr.d) > track.w[pr.i] - 2.85) { const q = B.press(this, dt, sy, cy); wax += q.x / sp.mass; waz += q.z / sp.mass; mz += q.m; }

    // --- integrate
    this.vx += wax * dt; this.vz += waz * dt; this.r += mz / sp.Iz * dt;
    if (ctl.hold) { this.vx = this.vz = this.r = 0; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.r * dt;
    this.vy += (fzSum / sp.mass - G) * dt; this.pv += (mPitch + Mp) / sp.Ip * dt; this.rv += (mRoll + Mr) / sp.Ir * dt;
    this.y += this.vy * dt; this.pitch = clamp(this.pitch + this.pv * dt, O ? -0.8 : -0.35, O ? 0.6 : 0.35); this.roll = clamp(this.roll + this.rv * dt, -0.35, 0.35);
    this.u = u; this.v = v; this.speed = spd; this.pace = O ? Math.hypot(spd, this.vy) : spd; this.beta = spd > 1.5 ? Math.atan2(v, Math.abs(u) < 1e-6 && Math.abs(v) < 1e-6 ? 1 : u) : 0;
    const kf = Math.min(1, dt * 14);
    this.ax += (ax - this.ax) * kf; this.ay += (ay - this.ay) * kf;
  }
}
const REAR = [1, 0.66, 0.78]; // slicks stop the car so hard that the back goes light, so the brake balance is wound forward for them, and half as far for rain tyres
const FL_ = [0], FR_ = [1], RL_ = [2], RR_ = [3], F_ = [0, 1], R_ = [2, 3];
const CORNER = [[1, 0.86], [1, -0.86], [-1, 0.9], [-1, -0.9], [0, 1], [0, -1]];

// Car to car: oriented boxes, impulse at the deepest corner.
export function collide(A, B) {
  const dx = B.x - A.x, dz = B.z - A.z; if (dx * dx + dz * dz > 19) return 0;
  let hit = 0;
  for (const [P, Q, flip] of [[A, B, 1], [B, A, -1]]) {
    const sp = Math.sin(P.yaw), cp = Math.cos(P.yaw), sq = Math.sin(Q.yaw), cq = Math.cos(Q.yaw);
    for (let q = 0; q < 6; q++) {
      const cl = CORNER[q][0] * P.half.l, cw = CORNER[q][1] * P.half.w;
      const wx = P.x + sp * cl + cp * cw, wz = P.z + cp * cl - sp * cw;
      const rx = wx - Q.x, rz = wz - Q.z, f = rx * sq + rz * cq, l = rx * cq - rz * sq;
      const pf = Q.half.l - Math.abs(f), pl = Q.half.w - Math.abs(l);
      if (pf <= 0 || pl <= 0) continue;
      let nx, nz, pen; // normal pushes P out of Q
      if (pl < pf) { const g = Math.sign(l); nx = cq * g; nz = -sq * g; pen = pl; } else { const g = Math.sign(f); nx = sq * g; nz = cq * g; pen = pf; }
      const ax = wx - P.x, az = wz - P.z;
      const vx = P.vx + P.r * az - (Q.vx + Q.r * rz), vz = P.vz - P.r * ax - (Q.vz - Q.r * rx);
      const vn = vx * nx + vz * nz;
      const push = Math.min(pen, 0.25) * 0.4; P.x += nx * push * 0.5; P.z += nz * push * 0.5; Q.x -= nx * push * 0.5; Q.z -= nz * push * 0.5;
      if (vn >= 0) continue;
      const ca = az * nx - ax * nz, cb = rz * nx - rx * nz;
      const mP = P.spec.mass, mQ = Q.spec.mass, iP = P.spec.Iz * 1.3, iQ = Q.spec.Iz * 1.3;
      const j = -1.18 * vn / (1 / mP + 1 / mQ + ca * ca / iP + cb * cb / iQ);
      const tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * 220, -0.18 * j, 0.18 * j);
      const jx = nx * j + tx * jt, jz = nz * j + tz * jt, E = 0.24 * -vn * j, rub = Math.abs(jt * vt) * 0.5; // each car takes half of what the knock swallows
      P.dmg?.take(cl, cw, nx * sp + nz * cp, nx * cp - nz * sp, E, rub); Q.dmg?.take(f, l, -(nx * sq + nz * cq), -(nx * cq - nz * sq), E, rub);
      P.vx += jx / mP; P.vz += jz / mP; P.r += (az * jx - ax * jz) / iP;
      Q.vx -= jx / mQ; Q.vz -= jz / mQ; Q.r -= (rz * jx - rx * jz) / iQ;
      hit = Math.max(hit, -vn);
    }
  }
  return hit;
}

// ---- driver aids: turn raw stick/key input into what the hands and feet do.
// steerHelp 0..1: how much of the opposite lock is applied for you (the caster effect plus a good co-driver).
export const FAST = { most: 0.94, run: 0.985, kr: 0.24, lock: 0.34 }; // run: on the long downhill the bends are long and even, so full lock may ask for nearly all the grip
export const CATCH = { from: 1.15, over: 0.55, ahead: 0.32, most: 2 };
export function applyAids(car, raw, set, out) {
  const sp = car.spec;
  let st = raw.steer;
  if (set.steerHelp > 0 && car.speed > 2 && car.gear > 0) {
    const vf = Math.atan2(car.v + car.r * car.a, Math.max(car.u, 1.5)); // direction the front axle is travelling
    const fade = clamp((car.speed - 2) / 5, 0, 1) * clamp((Math.PI * 0.62 - Math.abs(car.beta)) / 0.5, 0, 1);
    const own = clamp(vf / sp.front, -1, 1) * set.steerHelp * fade * (1 - 0.75 * (raw.hand || 0)); // you asked for the slide, so do not fight it
    const reach = 1 - 0.42 * set.steerHelp * clamp((car.speed - 9) / 16, 0, 1);
    // Keep the stick over and the slide should swing out to a big angle and stay there, as the real cars do, not go round: past CATCH.from
    // the help takes back the steering that would add more, sooner the faster the car is turning. Let go or use the handbrake to do otherwise.
    const more = raw.steer * -car.beta > 0 ? 1 : 0, at = Math.abs(car.beta) + Math.max(0, -Math.sign(car.beta) * car.r) * CATCH.ahead, held = 1 - more * fade * Math.min(1, set.steerHelp * 1.4) * (1 - (raw.hand || 0)) * clamp((at - CATCH.from) / CATCH.over, 0, 1) * CATCH.most;
    st = clamp(own - car.r * 0.09 * set.steerHelp * fade + raw.steer * reach * held, -1, 1);
  }
  // Beyond 145 km/h a few degrees too many put the car round (and on the long run nobody needs a hairpin slide). There the stick asks for a share of the grip, not for an angle:
  // the hands find the angle that gives it, follow the tail when it steps out, and let the car settle when you let go. Without steering help only the lock is cut.
  // On slicks that hold, it works like this from town speed on: they want about six degrees, and more only costs grip.
  const top = clamp((car.speed - 40) / 25, 0, 1), fast = car.run ? clamp((car.speed - 16) / 24, 0, 1) : car.slick ? Math.max(top, clamp((car.speed - 5) / 8, 0, 1) * clamp((car.grab - 4.5) / 3.5, 0, 1)) : top; if (fast > 0 && car.gear > 0) {
    const share = clamp(set.steerHelp * (car.run ? 2.2 : 1.5), 0, 1), help = share * (1 - 0.7 * (raw.hand || 0)) * clamp((Math.PI * 0.6 - Math.abs(car.beta)) / 0.5, 0, 1), a = clamp(raw.steer, -1, 1) * (car.run ? FAST.run : FAST.most), vf = Math.atan2(car.v + car.r * car.a, Math.max(car.u, 1.5));
    const bite = Math.abs(a) < 1e-3 ? 0 : TYRE.peakLat * (car.slick ? car.give : 1) * (1 - Math.sqrt(1 - a * a)) / a, held = (vf + bite + (a * car.grab / car.speed - car.r) * FAST.kr) / sp.front, bare = st + (raw.steer * FAST.lock - raw.steer) * (1 - share) * (car.slick && !car.run ? top : 1);
    st = clamp(st + (bare + (held - bare) * help - st) * fast, -1, 1);
  }
  out.steer = st;
  let th = raw.throttle, br = raw.brake;
  if (set.traction > 0 && th > 0) { // hold the studs near useful slip instead of bouncing off the limiter
    const w = car.wheels, m = (car.free ? (w[0].w + w[1].w) / 2 : (w[0].w + w[1].w + w[2].w + w[3].w) / 4) * TYRE.r;
    const slip = m - Math.max(car.run ? car.pace : car.speed, 0) /* on a steep slope the wheels roll further than the map says */, allow = 4.2 + 5.5 * (1 - set.traction) + 0.12 * car.speed;
    if (car.slick) { const most = 0.7 + 4 * (1 - set.traction) + (0.05 + 0.10 * car.give) * car.speed; if (slip > most) th *= clamp(1 - (slip - most) / 1.8, 0.12, 1); }
    else if (slip > allow) th *= clamp(1 - (slip - allow) / 3.5, 0.12, 1);
  }
  if (set.antilock && br > 0 && car.speed > 4) {
    let s = 0; for (const w of car.wheels) s = Math.min(s, w.sx);
    if (car.slick) { const lim = 0.05 + 0.17 * car.give; if (s < -lim) br *= clamp(1 + (s + lim) * 5, 0.25, 1); }
    else if (s < -0.3) br *= clamp(1 + (s + 0.3) * 2.6, 0.3, 1);
  }
  out.throttle = th; out.brake = br; out.hand = raw.hand || 0; out.hold = raw.hold;
  return out;
}
