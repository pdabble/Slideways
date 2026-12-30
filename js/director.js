// The television director for replays. Everything is on the tape already, so it can put a camera where the car is about
// to be, check that nothing stands in the way, and plan the whole programme of cuts before it starts.
import * as THREE from 'three';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
export const CAMS = [['auto', 'TV director'], ['side', 'Trackside'], ['low', 'On the wall'], ['heli', 'Helicopter'], ['wheel', 'Wheel'], ['chase', 'Chase'], ['cockpit', 'Cockpit']];
const RUN = ['side', 'heli', 'low', 'side', 'wheel', 'side', 'crane', 'cockpit', 'low', 'side', 'rear', 'side', 'chase', 'low', 'crane']; // the usual order of shots
// where a fixed camera stands: metres past the wall, height above the ice, picture width at the car (m), zoom limits (deg), how close is too far
const KIT = { side: { e: [6.2, 7.4], h: 5.3, wide: 10.5, fov: [9, 46], far: 44 }, low: { e: [0.72, 0.72], h: 0, wide: 12, fov: [13, 58], far: 30 }, crane: { e: [8.5, 10], h: 10, wide: 15, fov: [11, 44], far: 58 } };

export class Director {
  constructor(cam, world, tape, go) { this.cam = cam; this.world = world; this.tape = tape; this.go = go; this.plans = new Map(); this.aim = new THREE.Vector3(); this.v = new THREE.Vector3(); this.p = new THREE.Vector3(); this.shot = null; this.fresh = true; }

  // ---------- planning
  plan(k, mode, own) { const key = `${k}:${mode}`; let P = this.plans.get(key); if (!P) this.plans.set(key, P = this.#build(k, mode, own)); return P; }
  #build(k, mode, own) {
    const T = this.tape, end = T.end, L = []; let t = T.start, i = 0, seed = 7 + k * 13; const rnd = () => ((seed = Math.imul(seed, 48271) % 2147483647) & 0xffff) / 65536;
    const push = (type, to, ex) => { const cut = T.cuts[k].find((c) => c > t + 0.6 && c < to); to = Math.min(end, cut ?? to); if (to <= t + 0.02) to = t + 0.05; L.push({ type, t, end: to, k, ...ex }); t = to; };
    if (mode === 'heli' && this.world.tunnel) { while (t < end) { const a = this.#roof(k, t, t + 14); if (a === null) push(mode, t + 14, { side: rnd() < 0.5 ? -1 : 1, a: 0.5 + rnd() * 0.7 }); else if (a > t + 0.5) push(mode, a, { side: 1, a: 0.6 }); else { let b = t + 0.5; while (b < end && this.#roof(k, b, b + 0.3) !== null) b += 0.3; push('chase', b); } } return L; }
    if (mode === 'heli' || mode === 'wheel') { while (t < end) push(mode, t + (mode === 'heli' ? 14 : 1e9), { side: rnd() < 0.5 ? -1 : 1, a: 0.5 + rnd() * 0.7 }); return L; }
    if (T.start < this.go - 1.5) { push('grid', this.go - 1.3); push('start', this.go + 3.0); } else if (T.start < this.go + 1) push('start', this.go + 2.6);
    let last = ''; for (let guard = 0; t < end && guard < 4000; guard++) {
      let done = false; for (let q = 0; q < RUN.length && !done; q++) {
        const type = mode === 'auto' ? RUN[(i + q) % RUN.length] : mode; if (mode === 'auto' && type === last) continue;
        if (KIT[type]) { let as = type, s = this.#place(type, k, t, rnd); if (!s && mode !== 'auto') s = this.#place(as = type === 'low' ? 'side' : 'crane', k, t, rnd); if (s) { push(as, s.end, s); done = true; } if (mode !== 'auto') break; }
        else if (type === 'cockpit' && !own) continue; else if (type === 'heli' && this.#roof(k, t, t + 7) !== null) continue;
        else if (type === 'rear') { let near = 0; for (const u of [0.6, 2, 3.4]) if (this.#behind(k, t + u)) near++; if (near < 2) continue; push('rear', t + 3.8); done = true; }
        else { push(type, t + (type === 'heli' ? 5.5 : 4.2) + rnd() * 1.2, { side: rnd() < 0.5 ? -1 : 1, a: 0.4 + rnd() * 0.8 }); done = true; }
        if (done) { i += q + 1; last = type; }
      }
      if (!done) { last = this.#roof(k, t, t + 4) !== null ? 'chase' : 'heli'; push(last, t + 3.6, { side: rnd() < 0.5 ? -1 : 1, a: 0.5 + rnd() * 0.6 }); }
    }
    return L;
  }
  // the first moment between two times when car k is under a roof of ice
  #roof(k, a, b) { const C = this.world.tunnel; if (!C) return null; for (let u = a; u <= b; u += 0.25) { const h = this.tape.peek(k, Math.min(u, this.tape.end)).hint; if (h > C.a - 26 && h < C.b + 14) return u; } return null; }
  #behind(k, t) { const a = this.tape.peek(k, t), s = Math.sin(a.yaw), c = Math.cos(a.yaw); for (let j = 0; j < this.tape.cars; j++) if (j !== k) { const b = this.tape.peek(j, t), dx = b.x - a.x, dz = b.z - a.z, f = dx * s + dz * c; if (f < -3 && f > -20 && Math.abs(dx * c - dz * s) < 6) return true; } return false; }
  // does the sliding car show this spot its tail? The nose points to the inside of the bend, all the snow goes to the outside
  #outside(k, t, out, x, z) { let r = 0, n = 0; for (let u = t; u < out; u += 0.25) { const b = this.tape.peek(k, u); if (Math.abs(b.beta) < 0.3) continue; n++; if (Math.sin(b.yaw) * (x - b.x) + Math.cos(b.yaw) * (z - b.z) < 0) r++; } return n > 0 && r / n > 0.25; }
  #place(type, k, t, rnd) { // try a few spots along the road ahead; keep the one with the clearest, closest view
    const T = this.tape, W = this.world, tr = W.track, K = KIT[type]; let best = null;
    for (const lead of tr.open ? [1.6, 2.3, 3.1] : [1.3, 1.9, 2.6]) {
      const at = t + lead; if (at > T.end) break; const p = T.peek(k, at), p0 = T.peek(k, t), reach = K.far * (tr.open ? clamp(p.speed / 26, 1, 2.8) : 1); if (Math.hypot(p.x - p0.x, p.z - p0.z) < 7) continue; const i = p.hint;
      for (const sd of [1, -1]) for (const e of K.e) {
        const st = tr.low[i] > 0.4 && type === 'side', eo = st ? (e - 6.2) * 0.45 + 2.35 : e, d = sd * (tr.w[i] + eo), x = tr.px[i] + tr.tz[i] * d, z = tr.pz[i] - tr.tx[i] * d, q = W.near(x, z); if (q.e < eo * 0.8) continue; // between houses: a platform on the pavement
        const bh = tr.baseHeight(i, 0, sd * tr.w[i]), g = W.stand(x, z, q), c = [x, type === 'low' ? g + 0.62 : Math.max(bh + (st ? 4.4 : K.h), g + 2.6), z]; if (!W.room(c, st ? 0.3 : type === 'low' ? 1.5 : 4.5)) continue;
        let out = at + 0.6; while (out < at + 5 && out < T.end) { const u = T.peek(k, out); if (Math.hypot(u.x - x, u.z - z) > reach) break; out += 0.2; } out = Math.min(out, t + 7.2); if (out - t < 2.4) continue;
        let see = 0, n = 0, slide = 0, snow = 0; for (let u = t + 0.05; u < out; u += (out - t) / 9) { // a sliding car throws snow backwards, and the cloud drifts on with it: stand there and you film white
          const b = T.peek(k, u); n++; if (W.sees(c, b)) see++; slide = Math.max(slide, Math.abs(b.beta)); const cx = x - b.x, cz = z - b.z, D = Math.hypot(cx, cz) + 0.1, hw = 0.29 * (b.speed + 5), ex = 0.55 * b.vx - Math.sin(b.yaw) * hw, ez = 0.55 * b.vz - Math.cos(b.yaw) * hw, back = (ex * cx + ez * cz) / D / (Math.hypot(ex, ez) + 0.1); if (Math.abs(b.beta) > 0.35 && back > 0.35) snow += Math.min(1, (back - 0.35) * 2) * Math.min(1, 24 / D); } see /= n; snow /= n; if (type === 'low' && slide > 0.45 && this.#outside(k, t, out, x, z)) continue; if (see < 0.85 || (snow > 0.2 && type === 'low') || snow > 0.4) continue;
        const s = see * 3 - snow * 4 + Math.min(slide, 1.1) * 0.9 - Math.sign(tr.k[i]) * sd * Math.min(1, Math.abs(tr.k[i]) * 25) * 0.5 + rnd() * 0.5; if (!best || s > best.s) best = { s, pos: c, end: out };
      }
    }
    return best;
  }

  // ---------- filming
  at(k, mode, t, own) { const P = this.plan(k, mode, own); let a = 0, b = P.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (P[m].t <= t + 1e-6) a = m; else b = m - 1; } return P[a]; }
  cut() { this.fresh = true; this.shot = null; }
  // returns the kind of shot; 'chase' and 'cockpit' are left to the driving camera
  film(dt, t, e, mode) {
    const s = this.at(e.k, mode, t, e.isPlayer); if (s !== this.shot) { this.shot = s; this.fresh = true; } if (s.type === 'chase' || s.type === 'cockpit') return s;
    const cam = this.cam, c = e.car, tr = this.world.track, k = (r) => (this.fresh ? 1 : 1 - Math.exp(-dt * r)), n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.3 + b * 2) * 0.4; let fov = 40, near = 0.3, pan = 11; cam.up.set(0, 1, 0);
    const want = this.p.set(c.x + c.vx * 0.09, c.y + 0.62, c.z + c.vz * 0.09); // a good operator leads the car a little
    if (tr.open) { const i = c.hint, A = tr.ix(i - 3), B = tr.ix(i + 3); want.y += (tr.py[B] - tr.py[A]) / Math.max(1, B - A) / tr.ds * c.speed * 0.09; } // and down a mountain it falls 30 m in a second
    if (s.pos) { cam.position.set(...s.pos); const K = KIT[s.type], d = cam.position.distanceTo(want); fov = clamp(2 * Math.atan(K.wide / Math.max(cam.aspect, 0.8) / 2 / d) * 57.3, K.fov[0] * (tr.open ? 0.5 : 1), K.fov[1]); near = s.type === 'low' ? 0.12 : 0.4; if (s.type === 'low') want.y += 0.1; }
    else if (s.type === 'grid') { const u = clamp((t - s.t) / Math.max(1, s.end - s.t), 0, 1), q = tr.project(c.x, c.z, c.hint, {}), sd = q.d > 0 ? -1 : 1, a = tr.pointAt(q.s + lerp(9, 4.6, u), clamp(q.d + sd * lerp(3.4, 2.4, u), -tr.w[q.i] + 0.8, tr.w[q.i] - 0.8)); cam.position.set(a.x, a.y + lerp(1.7, 0.75, u), a.z); fov = 42; }
    else if (s.type === 'start') { const g = this.world.track, s0 = (g.open ? g.s0 * g.ds : g.length) + 34, a = g.pointAt(s0, 0), h = g.pointAt(s0, (g.w[a.i] + 0.72)); cam.position.set(h.x, this.world.stand(h.x, h.z) + 1.5, h.z); const d = cam.position.distanceTo(want); fov = clamp(2 * Math.atan(13 / Math.max(cam.aspect, 0.8) / 2 / d) * 57.3, 13, 50); }
    else if (s.type === 'heli') { let tx = 0, tz = 0; for (let o = -10; o <= 14; o += 4) { const j = tr.ix(c.hint + o); tx += tr.tx[j]; tz += tr.tz[j]; } const run = tr.open ? 0.34 : 1; const base = Math.atan2(tx, tz) + Math.PI + s.side * run * (s.a + (t - s.t) * 0.05) * (1 - 0.82 * Math.max(tr.low[c.hint], tr.low[(c.hint + 22) % tr.n], tr.low[(c.hint + tr.n - 16) % tr.n])); this.ha = this.fresh ? base : this.ha + wrap(base - this.ha) * k(0.9); const D = 23; const hx = c.x + Math.sin(this.ha) * D, hz = c.z + Math.cos(this.ha) * D; this.v.set(hx + n(0.5, 1) * 0.5, c.y + 15.5 + n(0.4, 2) * 0.5, hz + n(0.45, 3) * 0.5); if (this.world.over) this.v.y = Math.max(this.v.y, this.world.over(hx, hz, c)); if (tr.open) { this.v.y = Math.max(this.v.y, this.world.stand(hx, hz) + 13); this.v.x += c.vx / 3; this.v.z += c.vz / 3; want.x += c.vx * 0.05; want.z += c.vz * 0.05; const vy = (c.y - (this.cy0 ?? c.y)) / Math.max(dt, 1e-3); this.cy0 = c.y; if (!this.fresh && Math.abs(vy) < 60) this.v.y += vy / 3; } if (this.fresh) cam.position.copy(this.v); else cam.position.lerp(this.v, k(3)); fov = 33; near = 1; pan = 7; }
    else { // bolted to the car
      const b = e.model.inner; b.updateWorldMatrix(true, false); const j = c.speed * 0.00022, sd = s.side || 1, W = s.type === 'wheel'; this.v.set(...(W ? [sd * 1.62, 0.62 + n(31, 1) * j, 2.05] : [0, 1.62 + n(29, 1) * j, 0.35])).applyMatrix4(b.matrixWorld); cam.position.copy(this.v); this.v.set(...(W ? [sd * 0.74, 0.42, -0.9] : [0, 0.75, -9])).applyMatrix4(b.matrixWorld); cam.lookAt(this.v); cam.near = 0.06; cam.fov = W ? 58 : 60; cam.updateProjectionMatrix(); this.fresh = false; return s;
    }
    if (this.fresh) this.aim.copy(want); else this.aim.lerp(want, k(pan)); cam.lookAt(this.aim); const sh = (cam.fov / 57.3) * 0.006; cam.rotateX(n(1.7, 0.4) * sh); cam.rotateY(n(1.3, 2.2) * sh); // hand on the tripod
    cam.near = near; cam.fov = this.fresh ? fov : cam.fov + (fov - cam.fov) * k(3.5); cam.updateProjectionMatrix(); this.fresh = false; return s;
  }
}
