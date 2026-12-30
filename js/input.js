// Keyboard, touch, gamepads, and wheels with separate pedals.
// Wheels report axes in any order and direction, so each control is a learned binding:
//   { pad: device id, kind: 'axis'|'button', i, rest, full }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const WHEEL_RE = /wheel|racing|G2[579]|G9[02]\d|driving force|momo|T80|T128|T150|T248|T300|T500|TMX|TS-|\bTX\b|T-GT|fanatec|ftec|csl|clubsport|podium|moza|simagic|simucube|cammus|asetek|pedal|heusinkveld|logitech.*pro/i;

export const KEYS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], throttle: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], up: ['KeyE', 'ShiftRight'], down: ['KeyQ', 'ControlRight'], camera: ['KeyC'], look: ['KeyV'], reset: ['KeyR'], pause: ['Escape', 'KeyP'], hud: ['KeyH'], lookL: ['KeyZ'], lookR: ['KeyX'], back: ['KeyB'], hand: ['Space'] };
const PAD = { up: [5], down: [4, 2], camera: [3], look: [11, 12], reset: [8], pause: [9], back: [10] };

export class Input {
  constructor(settings) {
    this.set = settings; this.k = {}; this.edge = {}; this.raw = { steer: 0, throttle: 0, brake: 0, hand: 0 }; this.look = { x: 0, y: 0 }; this.device = 'keyboard'; this.prev = {}; this.blocked = false; this.touch = { on: false, steer: 0, throttle: 0, brake: 0, hand: 0 }; this.seen = {}; this.listeners = [];
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea') && e.code !== 'Escape') return; if (!e.repeat) { this.k[e.code] = true; for (const a in KEYS) if (KEYS[a].includes(e.code)) this.edge[a] = true; } if (/^Arrow|Space|Tab/.test(e.code) && this.playing) e.preventDefault(); this.device = this.playing && /Arrow|Key[WASD]/.test(e.code) ? 'keyboard' : this.device; });
    addEventListener('keyup', (e) => { this.k[e.code] = false; }); addEventListener('blur', () => { this.k = {}; });
    addEventListener('gamepadconnected', (e) => this.onDevice?.(e.gamepad, true)); addEventListener('gamepaddisconnected', (e) => this.onDevice?.(e.gamepad, false));
  }
  pads() { try { this.blocked = false; return [...(navigator.getGamepads?.() ?? [])].filter((p) => p && p.connected); } catch { this.blocked = true; return []; } }
  static isWheel(p) { return p.mapping !== 'standard' || WHEEL_RE.test(p.id); }
  hit(a) { const v = this.edge[a]; this.edge[a] = false; return !!v; }
  clearEdges() { this.edge = {}; }

  #read(b, pads) { // -> 0..1 for pedals/buttons, or null when that device is missing
    if (!b) return null; const p = pads.find((q) => q.id === b.pad); if (!p) return null;
    if (b.kind === 'button') return p.buttons[b.i]?.value ?? 0; const v = p.axes[b.i] ?? 0, key = b.pad + b.i;
    if (!this.seen[key]) { if (v === 0 && Math.abs(b.rest) > 0.5) return 0; this.seen[key] = true; } // pedals report 0 until first touched
    const f = (v - b.rest) / (b.full - b.rest); if (f > 1.03 && b === this.set.wheel?.throttle) b.full = v; // learned too short: stretch
    return f < 0.02 ? 0 : clamp(f, 0, 1);
  }
  update(dt) {
    const pads = this.pads(), W = this.set.wheel, down = (a) => KEYS[a].some((c) => this.k[c]); const press = (name, v) => { if (v && !this.prev[name]) this.edge[name.split(':')[0]] = true; this.prev[name] = v; };
    // ---- keyboard, always available
    const ks = (down('left') ? 1 : 0) - (down('right') ? 1 : 0), kt = down('throttle') ? 1 : 0, kb = down('brake') ? 1 : 0; const r = this.kr ||= { s: 0, t: 0, b: 0, h: 0 };
    const rate = (ks === 0 ? 5.2 : Math.sign(ks) !== Math.sign(r.s) && r.s ? 7.5 : 3.6) * (this.calm ?? 1); r.s += clamp(ks - r.s, -rate * dt, rate * dt); r.t += clamp(kt - r.t, -9 * dt, 5.5 * dt); r.b += clamp(kb - r.b, -9 * dt, 5 * dt); r.h += clamp((down('hand') ? 1 : 0) - r.h, -14 * dt, 14 * dt); let steer = r.s, thr = r.t, brk = r.b, hnd = r.h; this.direct = false; this.look.x = (down('lookL') ? 1 : 0) - (down('lookR') ? 1 : 0);
    // ---- wheel: bound controls win if their device is plugged in
    let usedWheel = false;
    if (W?.steer) { const p = pads.find((q) => q.id === W.steer.pad); if (p) { const b = W.steer, v = clamp(((p.axes[b.i] ?? 0) - (b.centre ?? 0)) * b.sign, -1, 1); // 1:1 with the car's 540 degree rack; a wheel with less travel is geared up so it still reaches full lock
          const s = clamp(v * Math.max(1, (this.set.wheelRange ?? 900) / 540), -1, 1), t = this.#read(W.throttle, pads) ?? 0, q = this.#read(W.brake, pads) ?? 0; if (Math.abs(s) > 0.02 || t > 0.03 || q > 0.03) this.device = 'wheel'; if (this.device === 'wheel') { steer = s; thr = Math.max(kt ? thr : 0, t); brk = Math.max(kb ? brk : 0, q); this.direct = true; usedWheel = true; } hnd = Math.max(hnd, this.#read(W.hand, pads) ?? 0); for (const a of ['up', 'down', 'camera', 'look', 'reset', 'pause']) if (W[a]) press(a + ':w', (this.#read(W[a], pads) ?? 0) > 0.5); } }
    // ---- standard gamepad
    if (!usedWheel) for (const p of pads) { if (p.mapping !== 'standard') continue; const dz = 0.09, x = p.axes[0] ?? 0, ax = Math.abs(x) < dz ? 0 : (Math.abs(x) - dz) / (1 - dz) * Math.sign(x), t = p.buttons[7]?.value ?? 0, b = p.buttons[6]?.value ?? 0; if (ax || t > 0.04 || b > 0.04) this.device = 'pad'; if (this.device === 'pad') { steer = -Math.sign(ax) * Math.abs(ax) ** 1.45; thr = Math.max(kt ? thr : 0, t); brk = Math.max(kb ? brk : 0, b); const lx = p.axes[2] ?? 0, ly = p.axes[3] ?? 0; if (Math.hypot(lx, ly) > 0.25) this.look.x = -lx; this.pad = p; hnd = Math.max(hnd, p.buttons[0]?.value ?? 0); } for (const a in PAD) for (const i of PAD[a]) press(a + ':' + i, p.buttons[i]?.pressed); for (const [n, i] of [['navU', 12], ['navD', 13], ['navL', 14], ['navR', 15], ['ok', 0], ['esc', 1]]) press(n, p.buttons[i]?.pressed); break; }
    // ---- touch
    if (this.touch.on) { steer = this.touch.steer; thr = this.touch.throttle; brk = this.touch.brake; hnd = this.touch.hand; this.device = 'touch'; }
    this.raw.steer = steer; this.raw.throttle = thr; this.raw.brake = brk; this.raw.hand = hnd; return this.raw;
  }
  rumble(strong, weak) { const now = performance.now(); if (this.device !== 'pad' || !this.set.rumble || now - (this.rt || 0) < 55) return; this.rt = now; if (strong < 0.03 && weak < 0.03) return; try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 80, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch { /* not supported */ } }

  // First guess for common wheels so they work before calibration.
  guess(p) {
    const id = p.id, ax = (i, rest, full) => ({ pad: id, kind: 'axis', i, rest, full }), bt = (i) => ({ pad: id, kind: 'button', i }); const st = { pad: id, i: 0, sign: -1, centre: 0 };
    if (/c24f|G29/i.test(id)) return { steer: st, throttle: ax(2, 1, -1), brake: ax(5, 1, -1), up: bt(4), down: bt(5), hand: bt(0), camera: bt(3), look: bt(1), reset: bt(8), pause: bt(9), guessed: true };
    if (p.mapping === 'standard') return { steer: st, throttle: { pad: id, kind: 'button', i: 7 }, brake: { pad: id, kind: 'button', i: 6 }, up: bt(5), down: bt(4), hand: bt(0), camera: bt(3), look: bt(2), pause: bt(9), guessed: true };
    return null;
  }
  // Calibration: watch every device and report the control that moved the most since `mark()`.
  mark() { this.base = this.pads().map((p) => ({ id: p.id, axes: [...p.axes], buttons: p.buttons.map((b) => b.value) })); this.ext = {}; }
  moved(minAxis = 0.35, wantButton = false, skip = null) {
    let best = null; for (const p of this.pads()) { const b = this.base?.find((q) => q.id === p.id); if (!b) continue; if (!wantButton) p.axes.forEach((v, i) => { if (skip && skip.pad === p.id && skip.i === i) return; const key = p.id + i, e = this.ext[key] ||= { rest: b.axes[i], far: v }; if (v !== e.rest && !e.ok) { e.ok = true; if (e.rest === 0 && Math.abs(v) > 0.7) e.rest = e.far = Math.sign(v); } /* pedals read 0 until touched, then jump to their real rest */ if (Math.abs(v - e.rest) > Math.abs(e.far - e.rest)) e.far = v; const d = Math.abs(e.far - e.rest); if (d > minAxis && (!best || d > best.d)) best = { d, pad: p.id, kind: 'axis', i, rest: e.rest, full: e.far, now: v }; }); p.buttons.forEach((q, i) => { const d = q.value - b.buttons[i]; if (d > 0.5 && (wantButton || !best)) best = { d, pad: p.id, kind: 'button', i, rest: 0, full: 1, now: q.value }; }); }
    return best;
  }
}
