// What is on the wheels, a choice for every track like the gears. The grip of both sorts on every ground stands in ground.js. No rendering in here: it also runs in Node.
import { TYRE } from './cars-data.js';
import { SETS, SORT } from './ground.js';

export const TYRES = [['auto', 'Automatic'], ['studs', 'Studs'], ['slicks', 'Slicks'], ['rain', 'Rain']];
// the grounds a lap is made of: [kind, share of the lap in whole hundredths], the longest first
export function grounds(t) {
  const N = {}; let n = 0; for (let i = t.open ? t.s0 : 0, e = t.open ? t.s1 : t.n; i < e; i++) { const k = t.mix ? t.mainGround(i) : 'ice'; N[k] = (N[k] || 0) + 1; n++; }
  const G = Object.entries(N).map(([k, m]) => [k, m / n]).filter((q) => q[1] > 0.03).sort((a, b) => b[1] - a[1]);
  // whole per cents that add up: rounding each one by itself can end at 101
  const part = (q) => q[1] * 100 % 1; const rest = Math.round(G.reduce((s, q) => s + q[1] * 100, 0)) - G.reduce((s, q) => s + Math.floor(q[1] * 100), 0);
  const up = new Set([...G].sort((a, b) => part(b) - part(a)).slice(0, rest)); return G.map((q) => [q[0], (Math.floor(q[1] * 100) + (up.has(q) ? 1 : 0)) / 100]);
}
// how hard a tyre can push, in g; sort: 'studs', 'slicks' or 'rain'
export const grip = (kind, sort) => TYRE.mu * SETS[SORT[sort]][kind].mu;
export const NAMES = { ice: 'Ice', snow: 'Packed snow', slush: 'Slush', gravel: 'Gravel', tarmac: 'Dry road', cobble: 'Cobblestones', mud: 'Wet grass', piste: 'Ski piste', blue: 'Blue ice', asphalt: 'Asphalt', paver: 'Concrete pavers', sand: 'Sand', grit: 'Packed gravel', soaked: 'Wet street', basin: 'Wet concrete' };
// what the driver chose for this track; left on automatic it is what the track asks for
export const suits = (def) => def.tyres || 'studs';
export const fitted = (def, set) => { const t = set?.tyres?.[def.id]; return t in SORT ? t : suits(def); };
