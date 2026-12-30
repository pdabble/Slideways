// Gear sets. Every car leaves the workshop with six short ratios for short circuits; for a long track the whole box can be made longer.
// A set is named by the speed in km/h at which the engine reaches its limiter in top gear. No rendering in here: it also runs in Node.
import { TYRE } from './cars-data.js';

const RPM = 60 / (2 * Math.PI), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const LONGEST = 380;
// the sets in the workshop: speed at the limiter in top gear, km/h. 0 is the box the car came with
export const SETS = [['auto', 'Automatic'], ['0', 'Short'], ['190', 'Medium'], ['240', 'Long'], ['300', 'Very long'], ['360', 'Longest']];
// what the driver chose for this track; left on automatic it is what the track asks for
export const wanted = (def, set) => { const g = set?.gears?.[def.id]; return g === undefined || g === 'auto' ? def.gears || 0 : +g || 0; };
// speed in m/s at `rpm` in a gear (0 is first)
export const inUnit = (kmh, unit) => (unit === 'mph' ? kmh * 0.621371 : kmh), UNIT = { kmh: 'km/h', mph: 'mph' };
export const speedAt = (e, i, rpm = e.limit) => rpm / RPM / e.ratios[i] * TYRE.r;
export const topSpeed = (spec) => speedAt(spec.engine, spec.engine.ratios.length - 1) * 3.6; // km/h

// The same car with longer gears. Top gear is stretched all the way, first gear about half as much, so it still leaves the line; the steps in between shrink towards the top.
export function geared(spec, kmh) {
  const e = spec.engine, own = topSpeed(spec), f = clamp((kmh || own) / own, 1, LONGEST / own); if (f < 1.005) return spec; const n = e.ratios.length;
  const ratios = e.ratios.map((r, i) => r / (n < 2 ? f : f ** (0.50 + 0.50 * (i / (n - 1)) ** 0.85)));
  let step = 1; for (let i = 1; i < n; i++) step = Math.max(step, ratios[i - 1] / ratios[i]); // bigger steps: change down a little sooner, but never where the next change up would land
  return { ...spec, base: spec.base || spec, gears: kmh, engine: { ...e, ratios, ...(n > 1 ? { shiftDown: Math.max(e.shiftDown, Math.min(e.shiftDown * 1.25, e.shiftUp / step / 1.17)) } : {}), ...(e.kind === 'ev' ? { wheelTorque: e.wheelTorque / f, regen: e.regen / f } : {}) } };
}
