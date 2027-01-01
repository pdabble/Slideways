// Where the tyres leave their rubber: drives every car round a track on slicks and notes where each wheel ran and how hard it scrubbed.
// node tools/rubber.mjs jabalia js/jabalia-rubber.js   (without a file name it only prints a summary)
import fs from 'fs';
import { TRACKS } from '../js/tracks-data.js'; import { CARS } from '../js/cars-data.js'; import { Track } from '../js/track.js'; import { Vehicle } from '../js/physics.js'; import { Driver } from '../js/ai.js'; import { geared } from '../js/gearing.js';
const [id = 'jabalia', file] = process.argv.slice(2), def = TRACKS.find((t) => t.id === id), track = new Track(def), N = Math.round(track.length / 2), dt = 1 / 240, runs = [];
for (const spec of CARS) {
  const car = new Vehicle(geared(spec, def.gears), { tyre: 'slicks' }), ai = new Driver(car, track, { flair: 1, skill: 1 }); car.placeOnTrack(track, track.length - 5);
  const D = new Float64Array(N), A = new Float64Array(N), W = new Float64Array(N * 4), K = new Float64Array(N); let prog = -5 / track.ds, last = car.hint, step = 0, t = 0; const p = {};
  while (prog < track.n * 2 && t < 300) { // the first lap starts from standing, so the second one counts
    if (!(step++ & 1)) ai.update(dt * 2); car.step(dt, ai.ctl, track); t += dt; let d = car.hint - last; if (d > track.n / 2) d -= track.n; if (d < -track.n / 2) d += track.n; prog += d; last = car.hint; if (prog < track.n) continue;
    track.project(car.x, car.z, car.hint, p); const o = ((Math.round(p.s / track.length * N) % N) + N) % N, i = p.i; let a = car.yaw - Math.atan2(track.tx[i], track.tz[i]); a = Math.atan2(Math.sin(a), Math.cos(a)); D[o] += p.d; A[o] += a; K[o]++;
    car.wheels.forEach((w, q) => { W[o * 4 + q] += Math.hypot(w.fx, w.fy) * w.slipV * dt / 2; }); // joules for every metre of road
  }
  let bad = 0; for (let o = 0; o < N; o++) if (K[o]) { D[o] /= K[o]; A[o] /= K[o]; } else { bad++; D[o] = D[(o + N - 1) % N]; A[o] = A[(o + N - 1) % N]; for (let q = 0; q < 4; q++) W[o * 4 + q] = W[((o + N - 1) % N) * 4 + q]; }
  runs.push({ id: spec.id, D, A, W, at: [0, 1, 2, 3].map((q) => [+car.wx[q].toFixed(2), +car.wy[q].toFixed(2)]) }); console.log(spec.id, 'lap', (t / 2).toFixed(1), 'empty', bad, 'most', Math.max(...W).toFixed(0), 'J/m, middle', W.slice().sort()[W.length >> 1].toFixed(0));
}
const all = []; for (const r of runs) all.push(...r.W); all.sort((a, b) => a - b); console.log('share', [0.1, 0.25, 0.5, 0.75, 0.9, 0.97, 0.99].map((q) => `${q}: ${all[(all.length * q) | 0].toFixed(0)}`).join('  '));
if (process.env.V) { const r = runs[+(process.env.R || 0)]; for (let o = 0; o < N; o += +process.env.V) { const i = Math.round(o * 2 / track.ds) % track.n; console.log(String(o * 2).padStart(5), 'd', r.D[o].toFixed(1).padStart(5), 'line', track.line[i].toFixed(1).padStart(5), 'yaw', (r.A[o] * 57.3).toFixed(0).padStart(4), 'scrub', [0, 1, 2, 3].map((q) => r.W[o * 4 + q].toFixed(0).padStart(5)).join(' '), 'grit', track.weight.grit[i].toFixed(1), 'R', (1 / (Math.abs(track.lk[i]) + 1e-4)).toFixed(0)); } }
// six bytes for every two metres: how far left of the middle (5 cm), the way the nose points (half a degree), and the work of the four tyres (square root, so that small amounts keep their steps)
if (file) { const out = new Uint8Array(runs.length * N * 6), r8 = (v) => Math.max(0, Math.min(255, Math.round(v))); runs.forEach((r, k) => { for (let o = 0; o < N; o++) { const b = (k * N + o) * 6; out[b] = r8(128 + r.D[o] * 20); out[b + 1] = r8(128 + r.A[o] * 57.2958 * 2); for (let q = 0; q < 4; q++) out[b + 2 + q] = r8(Math.sqrt(r.W[o * 4 + q]) * 6); } });
  fs.writeFileSync(file, `// Where five cars on slicks ran on a lap of ${def.name} and how hard each tyre scrubbed. Made by tools/rubber.mjs from the game's own physics; run that again if the lap changes.\nexport const LAPS = { n: ${N}, wheels: ${JSON.stringify(runs.map((r) => r.at))}, data: '${Buffer.from(out).toString('base64')}' };\n`); console.log(file, fs.statSync(file).size, 'bytes'); }
