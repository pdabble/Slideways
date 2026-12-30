// Headless laps with the AI driver: calibration against real lap speeds (Val Thorens 900 m, 45.0 s record = 72 km/h).
import { TRACKS } from '../js/tracks-data.js'; import { CARS } from '../js/cars-data.js'; import { Track } from '../js/track.js';
import { Vehicle } from '../js/physics.js'; import { Driver, SLIDE } from '../js/ai.js'; import { TYRE } from '../js/cars-data.js'; import { geared } from '../js/gearing.js';
for (const [k, v] of Object.entries(process.env)) { if (k.startsWith('T_')) TYRE[k.slice(2)] = +v; if (k.startsWith('S_')) SLIDE[k.slice(2)] = +v; }
const dt = 1 / 240, flair = +(process.argv[2] ?? 1), verbose = process.argv[3];
for (const td of TRACKS) { const track = new Track(td);
  if (track.open) { // one run from top to bottom, geared for it; the clock runs from the start line to the finish line
    for (const spec of CARS) { const car = new Vehicle(geared(spec, td.gears)), ai = new Driver(car, track, { flair }); car.placeOnTrack(track, track.s0 * track.ds - 5); let t = 0, on = -1, off = 0, ny = 0, top = 0, air = 0;
      while (t < 300 && !off) { if ((ny++ & 1) === 0) ai.update(dt * 2); car.step(dt, ai.ctl, track); t += dt; if (on < 0 && car.p.s >= track.s0 * track.ds) on = t; if (car.hint >= track.s1) off = t; top = Math.max(top, car.pace); if (car.airborne) air += dt; }
      const T = off - on; if (!process.env.BRIEF) console.log(td.id.padEnd(9), spec.id.padEnd(10), `${Math.floor(T / 60)}:${(T % 60).toFixed(1).padStart(4, '0')}`, '| avg', (track.runLength / T * 3.6).toFixed(0), 'km/h', (track.runLength / T * 2.23694).toFixed(0), 'mph, max', (top * 3.6).toFixed(0), 'km/h | in the air', air.toFixed(1), 's'); }
    continue; }
  for (const spec of CARS) {
    const car = new Vehicle(td.gears ? geared(spec, td.gears) : spec, { tyre: td.tyres }); car.placeOnTrack(track, 0, 0); const ai = new Driver(car, track, { flair });
    let t = 0, prog = 0, last = car.hint, laps = [], lapT = 0, maxB = 0, sumB = 0, cnt = 0, wall = 0, vmax = 0, big = 0, revs = 0, ny = 0, rearOn = 0;
    while (t < 240 && laps.length < 4) {
      if ((ny++ & 1) === 0) ai.update(dt * 2); car.step(dt, ai.ctl, track); t += dt; lapT += dt;
      let di = car.hint - last; if (di > track.n / 2) di -= track.n; if (di < -track.n / 2) di += track.n; prog += di; last = car.hint;
      if (prog >= track.n) { prog -= track.n; laps.push(lapT); lapT = 0; }
      if (laps.length) { const b = Math.abs(car.beta) * 57.3; maxB = Math.max(maxB, b); sumB += b; cnt++; if (b > 25) big++; vmax = Math.max(vmax, car.speed); if (car.hit > 1) wall++; if (Math.abs(car.steerR) > 0.03) rearOn++; }
      if (!Number.isFinite(car.x)) { console.log('NaN', t); break; }
      if (verbose && spec.id === verbose && laps.length === 1 && ny % 120 === 0) console.log(car.hint, 'v', (car.speed * 3.6).toFixed(0), 'beta', (car.beta * 57.3).toFixed(0), 'd', car.p.d.toFixed(1), 'line', track.line[car.hint].toFixed(1), 'sw', (car.sw * 57.3).toFixed(0), 'rear', (car.steerR * 57.3).toFixed(0), 'g', car.gear, 'rpm', car.rpm.toFixed(0), 'thr', car.throttle.toFixed(2), 'br', car.brake.toFixed(2), 'vt', (ai.v[car.hint] * 3.6).toFixed(0));
    }
    const best = Math.min(...laps.slice(1));
    if (process.env.BRIEF) { (globalThis.B ||= []).push([best, maxB, sumB / cnt, 100 * big / cnt, wall]); continue; }
    console.log(td.id.padEnd(9), spec.id.padEnd(10), 'laps', laps.map((l) => l.toFixed(1)).join(' '), '| avg', (track.length / best * 3.6).toFixed(0), 'km/h max', (vmax * 3.6).toFixed(0), '| yaw avg', (sumB / cnt).toFixed(0), 'max', maxB.toFixed(0), '>25deg', (100 * big / cnt).toFixed(0) + '%', 'rear steer', (100 * rearOn / cnt).toFixed(0) + '%', '| wall ticks', wall);
  } }

if (process.env.BRIEF) { const B = globalThis.B, m = (k) => (B.reduce((s, b) => s + b[k], 0) / B.length).toFixed(1); console.log(process.env.BRIEF.padEnd(44), 'best', B.map((b) => b[0].toFixed(1)).join(' '), '| max yaw', B.map((b) => b[1].toFixed(0)).join(' '), '| avg', m(2), '>25', m(3) + '%', 'wall', m(4)); }
