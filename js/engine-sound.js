// Combustion engines, rendered once from their firing pulses. Each cylinder lets go a sharp pressure step with a burst of torn
// air behind it, the two halves of the engine run down separate pipes that ring, and a saturating mix gives the bark.
// Loops exist at several revs, on and off the throttle, so the pipes keep their own pitch when the engine speeds up.
export const ENGINES = {
  // V6 without a turbo: open pipes, bright and torn at the top. Each bank has its own pipe, and one is nearer the ear: that gives the growl
  v6: { cyl: 6, near: 0.40, uneven: 0.30, on: [2300, 3500, 5000, 6900], off: [2500, 5200], pipe: [5.6, 7.1], ring: 0.62, dull: 0.42, body: [[118, 60, 1.0], [205, 85, 1.1], [430, 150, 1.25], [860, 300, 0.95], [1750, 650, 0.85], [3100, 1200, 0.42]], air: 0.55, drive: 2.2, raw: 0.42, grit: 0.80,
    loud: [-13, -6, -5.5, -4.5, -7.5, -9.5, -15, -24], shut: [-8, -4, -5, -8, -14, -20, -30, -40] },
  // four cylinders and a big turbo: slower, deeper beat, the turbine takes the edge off the top and leaves a hoarse roar
  turbo: { cyl: 4, near: 0.62, uneven: 0.34, on: [2100, 3200, 4600, 6300], off: [2300, 4800], pipe: [8.3, 9.4], ring: 0.68, dull: 0.55, body: [[84, 45, 1.2], [160, 70, 1.25], [335, 120, 1.3], [640, 230, 1.0], [1250, 480, 0.62], [2300, 900, 0.30]], air: 0.95, drive: 2.6, raw: 0.30, grit: 0.72,
    loud: [-7, -4, -5, -6, -10, -13.5, -17, -25], shut: [-5, -3, -7, -10.5, -17, -24, -34, -42] },
  // six in line: every bang comes after the same wait and through a pipe of the same length, so it sings one clear note where the V6 growls, with a metallic rasp on top
  six: { cyl: 6, near: 0.92, uneven: 0.24, on: [2200, 3600, 5200, 7000], off: [2400, 5200], pipe: [6.3, 6.6], ring: 0.70, dull: 0.36, body: [[104, 50, 1.0], [228, 75, 1.2], [470, 150, 1.35], [930, 280, 1.05], [1900, 620, 0.95], [3300, 1200, 0.60]], air: 0.60, drive: 2.3, raw: 0.50, grit: 0.90,
    loud: [-15, -7.5, -5, -4, -6, -8, -12.5, -22], shut: [-9, -5, -4.5, -7, -12.5, -18, -28, -39] },
  // four cylinders without a turbo, breathing through open trumpets: a hard bark with wide gaps between the bangs, torn right up to the top
  four: { cyl: 4, near: 0.74, uneven: 0.26, on: [2500, 4000, 5900, 8000], off: [2700, 5800], pipe: [4.9, 5.4], ring: 0.60, dull: 0.38, body: [[128, 60, 1.0], [265, 95, 1.25], [540, 180, 1.35], [1080, 360, 1.10], [2150, 800, 0.90], [3700, 1400, 0.52]], air: 0.80, drive: 2.7, raw: 0.44, grit: 0.90,
    loud: [-12, -6.5, -4.5, -5, -6.5, -8.5, -13, -22], shut: [-9, -5, -4.5, -7.5, -12, -18, -28, -39] },
};
// How much sound each octave holds (dB, from below 90 Hz to above 5.6 kHz), measured from onboard recordings of the real cars.
// Without the middle octaves an engine is a hum under a whistle; small speakers play little else than those.
const EDGE = [30, 90, 180, 350, 700, 1400, 2800, 5600, 12000], SIZE = 32768;
function fft(re, im, inv) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, a = (inv ? 2 : -2) * Math.PI / len, C = new Float32Array(h), S = new Float32Array(h); for (let k = 0; k < h; k++) { C[k] = Math.cos(a * k); S[k] = Math.sin(a * k); } for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, x = re[q] * C[k] - im[q] * S[k], y = re[q] * S[k] + im[q] * C[k]; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}
function balance(q, sr, want) { // q is one whole loop, so it can be shaped as a circle: no seam
  const n = q.length, re = Float32Array.from(q), im = new Float32Array(n), f1 = sr / n, half = n >> 1; fft(re, im); const at = EDGE.map((f) => Math.min(half, Math.round(f / f1))), mid = [], gain = [];
  for (let j = 0; j < 8; j++) { let e = 0; for (let i = at[j]; i < at[j + 1]; i++) e += re[i] * re[i] + im[i] * im[i]; mid.push(Math.log(Math.sqrt(EDGE[j] * EDGE[j + 1]))); gain.push(want[j] / 20 * Math.LN10 - Math.log(Math.sqrt(e) || 1)); }
  re[0] = im[0] = 0; for (let i = 1, j = 0; i <= half; i++) { const l = Math.log(i * f1); while (j < 6 && l > mid[j + 1]) j++; const u = Math.min(1, Math.max(0, (l - mid[j]) / (mid[j + 1] - mid[j]))), g = i < at[0] ? 0 : Math.exp(gain[j] + (gain[j + 1] - gain[j]) * u); re[i] *= g; im[i] *= g; if (i < half) { re[n - i] *= g; im[n - i] *= g; } }
  fft(re, im, true); let r = 0; for (let i = 0; i < n; i++) r += re[i] * re[i]; r = Math.sqrt(r / n) || 1; for (let i = 0; i < n; i++) q[i] = re[i] / r; return q;
}
// one loop holds a whole number of engine cycles, at the revs closest to the ones asked for
export function engineLoop(K, near, on, seed) {
  const sr = 44100, n = SIZE, turns = Math.round(n * near / 120 / sr), cyc = n / turns, rpm = 120 * sr / cyc, N = n * 2; let s = seed; const rnd = () => ((s = Math.imul(s, 48271) % 2147483647) & 0xffff) / 65535 - 0.5;
  const amp = Array.from({ length: K.cyl }, () => 1 + rnd() * 2 * K.uneven), off = Array.from({ length: K.cyl }, () => rnd() * 0.05), rise = sr * (on ? 0.00022 : 0.0006), fall = sr * (on ? 0.0011 : 0.0019), tear = sr * (on ? 0.0019 : 0.0011), air = K.air * (on ? 1 : 0.4), len = Math.min(cyc / K.cyl * 2.4, sr * 0.014) | 0;
  const mix = new Float32Array(N); for (let bank = 0; bank < 2; bank++) {
    const x = new Float32Array(N); for (let c = 0; c < turns; c++) for (let k = bank; k < K.cyl; k += 2) { const t0 = ((c + (k + off[k]) / K.cyl) * cyc + rnd() * cyc * 0.010) | 0, a = amp[k] * (1 + rnd() * (on ? 0.45 : 0.8)), h = air * (1 + rnd() * 1.6); for (let i = 0; i < len; i++) { const v = a * ((1 - Math.exp(-i / rise)) * Math.exp(-i / fall) - 0.16 * Math.exp(-i / (fall * 3.2)) + rnd() * 2 * h * (1 - Math.exp(-i / (rise * 2))) * Math.exp(-i / tear)), q = (t0 + i + n) % n; x[q] += v; x[q + n] += v; } }
    const d = Math.round(sr * K.pipe[bank] / 1000), g = K.ring; let lp = 0; for (let i = d; i < N; i++) { lp += (x[i - d] - lp) * (1 - K.dull); x[i] -= g * lp; } const lv = bank ? K.near : 1; for (let i = 0; i < N; i++) mix[i] += x[i] * lv; // an open pipe throws the wave back upside down
  }
  const level = (q) => { let m = 0, r = 0; for (let i = n; i < N; i++) m += q[i]; m /= n; for (let i = n; i < N; i++) r += (q[i] - m) ** 2; r = Math.sqrt(r / n) || 1; for (let i = 0; i < N; i++) q[i] = (q[i] - m) / r; return q; };
  const y = new Float32Array(N); for (const [f, bw, gain] of K.body) { const r = Math.exp(-Math.PI * bw / sr), c = 2 * r * Math.cos(2 * Math.PI * f / sr), nrm = (1 - r * r) * Math.sin(2 * Math.PI * f / sr), g = gain * nrm * (on ? 1 : f > 1000 ? 0.35 : 1); let a = 0, b = 0; for (let i = 0; i < N; i++) { const o = mix[i] + c * a - r * r * b; b = a; a = o; y[i] += o * g; } }
  level(mix); level(y); const want = on ? K.loud : K.shut, dr = K.drive * (on ? 0.7 : 0.3), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = y[n + i] + mix[n + i] * K.raw * (on ? 1 : 0.35);
  balance(out, sr, want); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * dr + 0.28); // saturate a sound that already has its middle, or only the hum gets torn
  let env = 0, m = 0; const E = new Float32Array(n), kr = 1 - Math.exp(-1 / (sr * 0.0005)), kf = 1 - Math.exp(-1 / (sr * 0.0032)); for (let i = 0; i < N; i++) { const v = Math.abs(mix[i]) ** 1.5; env += (v - env) * (v > env ? kr : kf); if (i >= n) { E[i - n] = env; m += env / n; } }
  const grit = K.grit * (on ? 1 : 0.6); for (let i = 0; i < n; i++) out[i] *= 1 - grit + grit * Math.min(3, E[i] / m); balance(out, sr, want); // and let every single bang be felt in it: that flutter is the rasp
  const buf = new AudioBuffer({ numberOfChannels: 1, length: n, sampleRate: sr }), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = out[i] * 0.30; return { buf, rpm };
}
const made = {};
export const engineLoops = (kind) => (made[kind] ||= ((K) => ({ on: K.on.map((r, i) => engineLoop(K, r, true, 7 + i * 13)), off: K.off.map((r, i) => engineLoop(K, r, false, 91 + i * 17)) }))(ENGINES[kind])); // made once, while the game loads
