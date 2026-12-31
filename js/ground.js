// What the road is made of. Numbers are relative to racing studs on clean ice, which is TYRE.mu = 0.85.
// Checked against real figures: ordinary tyres manage about 0.1 on ice, 0.2 (summer) to 0.4 (winter) on packed snow, 0.6 on gravel and 0.8 to 0.9 on dry asphalt.
// Long racing studs turn the order round: they bite into ice, less so into snow (Pirelli: studs on snow and ice are level with, or a little above,
// gravel tyres on gravel), and they lift the rubber off asphalt. The electric Andros cars were quoted at 4.5 and 5.9 s for 0-100 km/h on ice; 90 kW and 800 kg do it in 5.3 s here.
//   mu: grip. peak: how far the tyre can slip before it lets go. slide: how much grip is left once it has.
//   drag: rolling resistance (share of the wheel's load). rough: size of the bumps. side: how sideways a good driver goes here.
export const GROUND = {
  ice: { mu: 1.00, peak: 1.00, slide: 1.00, drag: 0, rough: 1.0, side: 1.0 },
  snow: { mu: 0.80, peak: 1.30, slide: 1.02, drag: 0.018, rough: 1.5, side: 1.0 },
  slush: { mu: 0.64, peak: 1.35, slide: 0.97, drag: 0.050, rough: 0.9, side: 0.9 },
  gravel: { mu: 0.74, peak: 1.45, slide: 1.02, drag: 0.028, rough: 2.0, side: 0.95 },
  tarmac: { mu: 1.12, peak: 0.62, slide: 0.88, drag: 0, rough: 0.25, side: 0.25 },
  // Frosted stone setts. Ordinary tyres find a little less grip on dry setts than on asphalt (BASt F 117/25: above 0.5 either way) and far less once
  // they are wet. Studs skate on polished stone and only bite in the icy joints, so this sits below asphalt and below clean ice.
  cobble: { mu: 0.90, peak: 0.80, slide: 0.91, drag: 0.006, rough: 1.1, side: 0.5 },
  // A wet lawn after the first cars: mud. Tables put a wet earth road a little below gravel (0.55 against 0.60) with far less left once the tyre slides,
  // and rolling resistance at 0.05 on a dirt road, 0.10 and more on a field. The tyres dig, so it lets go late and slowly.
  mud: { mu: 0.67, peak: 1.55, slide: 0.95, drag: 0.055, rough: 2.0, side: 0.95 },
  // A race piste: water is injected 20 to 30 cm deep until the snow is one hard slab, then it is groomed flat. Studs bite almost as they do in ice, and there is nothing loose to plough through.
  piste: { mu: 0.97, peak: 1.08, slide: 1.00, drag: 0.003, rough: 0.16, side: 0.6 },
  // Old glacier ice, swept bare and polished by the wind: hard as glass, so the studs scratch more than they bite.
  blue: { mu: 0.86, peak: 0.95, slide: 0.99, drag: 0, rough: 0.09, side: 0.8 },
  // Streets in a warm town: asphalt under a film of dust, interlocking concrete pavers, and hard earth with sand on it. Studs stand on the first two like football boots on a pavement.
  asphalt: { mu: 1.08, peak: 0.62, slide: 0.88, drag: 0, rough: 0.30, side: 0.25 },
  paver: { mu: 0.94, peak: 0.66, slide: 0.88, drag: 0.001, rough: 0.55, side: 0.3 },
  sand: { mu: 0.70, peak: 1.35, slide: 1.02, drag: 0.030, rough: 1.0, side: 0.9 },
  // Crushed stone, spread and rolled hard, as under a road that waits for its asphalt. Accident tables give ordinary tyres 0.55 to 0.85 on packed gravel against 0.40 to 0.70 on loose.
  grit: { mu: 0.84, peak: 1.10, slide: 0.98, drag: 0.012, rough: 0.85, side: 0.7 },
};
// The same grounds on slicks: wide smooth tyres of soft rubber without a single stud. They need something dry to stick to, and they let go sooner and with less warning.
// Real figures: any dry road gives a road tyre 1.0 to 1.3 (Michelin, The tyre: grip), and a racing compound is at its best with only 2 to 3 % of slip. Smooth ice gives rubber 0.05 to 0.19
// (Virginia Tech, tread rubber on ice), packed snow about 0.2. These are wide ones, 28 cm in front and 37 behind, and a wide tyre presses less hard on every bit of road, which rubber likes: about 15 % more than
// a tyre half to two thirds that width. Nobody seems to have measured slicks on dusty streets, so 1.50 there, 1.33 on pavers and 0.87 on packed gravel are worked out from those. On ice and snow width is no help.
export const SLICK = {
  ice: { mu: 0.106, peak: 0.60, slide: 0.90, side: 1.0 }, snow: { mu: 0.21, peak: 0.90, slide: 0.95, side: 1.0 }, slush: { mu: 0.18, peak: 0.90, slide: 0.92, side: 0.9 }, gravel: { mu: 0.68, peak: 1.20, slide: 1.00, side: 0.95 },
  tarmac: { mu: 1.78, peak: 0.55, slide: 0.90, side: 0.12 }, cobble: { mu: 0.46, peak: 0.70, slide: 0.90, side: 0.5 }, mud: { mu: 0.29, peak: 1.40, slide: 0.95, side: 0.95 }, piste: { mu: 0.14, peak: 0.70, slide: 0.92, side: 0.6 },
  blue: { mu: 0.082, peak: 0.60, slide: 0.90, side: 0.8 }, asphalt: { mu: 1.76, peak: 0.55, slide: 0.90, side: 0.12 }, paver: { mu: 1.56, peak: 0.60, slide: 0.90, side: 0.15 }, sand: { mu: 0.76, peak: 1.15, slide: 1.00, side: 0.7 },
  grit: { mu: 1.02, peak: 0.92, slide: 0.97, side: 0.45 },
};
export const KINDS = ['snow', 'slush', 'gravel', 'tarmac', 'cobble', 'mud', 'piste', 'blue', 'asphalt', 'paver', 'sand', 'grit']; // everything that is not one of these is ice; the first four are also the order of the shader's weights
export const WADE = 19;         // drag of a wheel in water: N per metre of depth per (m/s)^2
const LOOSE = { snow: 0.7, slush: 1, gravel: 1, tarmac: 0, cobble: 0.3, mud: 0.8, piste: 0.2, blue: 0, asphalt: 0.6, paver: 0.5, sand: 1, grit: 0.5 }; // how much cleaner the driven line is than the rest
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// def.ground: [from, to, kind] in layout points (2.5 = halfway between points 2 and 3); def.water: { at, len, depth, r?, lift?, crest?, sag?, join? }
export function layGround(t, def, sAt) {
  const n = t.n, ds = t.ds, L = t.length, W = {}; t.mix = !!def.ground; t.water = []; t.wl = null;
  if (def.ground) {
    for (const k of KINDS) W[k] = new Float32Array(n);
    for (const [a, b, kind] of def.ground) { const s0 = sAt(a); let s1 = sAt(b); if (s1 <= s0) s1 += L; for (let i = 0; i < n; i++) { let s = i * ds; if (s < s0 - 8) s += L; const w = smooth((s - s0 + 4) / 8) * smooth((s1 + 4 - s) / 8); W[kind][i] = Math.max(W[kind][i], w); } }
    for (let i = 0; i < n; i++) { let q = 0; for (const k of KINDS) q += W[k][i]; if (q > 1) for (const k of KINDS) W[k][i] /= q; }
    t.weight = W; t.soft = new Float32Array(n); t.side = new Float32Array(n); t.rough = new Float32Array(n); for (const k of ['mu', 'peak', 'slide', 'drag']) t['g_' + k] = new Float32Array(n); for (const k of ['mu', 'peak', 'slide', 'side']) t['s_' + k] = new Float32Array(n); // g_: on studs, s_: on slicks
    for (let i = 0; i < n; i++) { let ice = 1; for (const k of KINDS) ice -= W[k][i]; const all = (p) => KINDS.reduce((s, k) => s + W[k][i] * GROUND[k][p], ice * GROUND.ice[p]); for (const p of ['mu', 'peak', 'slide', 'drag']) t['g_' + p][i] = all(p); for (const p of ['mu', 'peak', 'slide', 'side']) t['s_' + p][i] = KINDS.reduce((s, k) => s + W[k][i] * SLICK[k][p], ice * SLICK.ice[p]); t.side[i] = all('side'); t.rough[i] = all('rough'); t.soft[i] = KINDS.reduce((s, k) => s + W[k][i] * LOOSE[k], 0); t.hard = null; }
    t.dry = new Float32Array(n); for (let i = 0; i < n; i++) { let q = 0; for (const k of KINDS) q += W[k][i]; t.dry[i] = q; } // how much of the road is not ice
  }
  // In a town the plough leaves only a low ridge along the pavement. low: 0 in the country, 1 between the houses.
  t.low = new Float32Array(n); if (def.street) t.low.fill(1); if (def.town) { const s0 = sAt(def.town.from); let s1 = sAt(def.town.to); if (s1 <= s0) s1 += L; for (let i = 0; i < n; i++) { let s = i * ds; if (s < s0 - 20) s += L; t.low[i] = smooth((s - s0) / 14) * smooth((s1 - s) / 14); } t.townAt = [s0, s1]; }
  // Height of the snow banks against the usual 1.1 m: def.banks lists [from, to, share]; cut into a lawn they are lower still.
  t.wall = new Float32Array(n).fill(1); for (const [a, b, v] of def.banks || []) { const s0 = sAt(a); let s1 = sAt(b); if (s1 <= s0) s1 += L; for (let i = 0; i < n; i++) { let s = i * ds; if (s < s0 - 20) s += L; t.wall[i] = Math.min(t.wall[i], 1 - (1 - v) * smooth((s - s0) / 14 + 0.5) * smooth((s1 - s) / 14 + 0.5)); } }
  if (t.weight) for (let i = 0; i < n; i++) t.wall[i] *= 1 - 0.5 * t.weight.mud[i];
  if (t.weight?.mud.some((v) => v > 0.5)) { const M = t.mudRun = new Float32Array(n + 1); for (let i = 0; i < n; i++) M[i + 1] = M[i] + t.weight.mud[i] * t.ds; } // metres of mud from the line up to here
  // Water: the road runs through one long shallow hollow. A crest takes v*v*curve off the weight on the wheels, so `crest` (1/m) keeps the lip from
  // throwing the cars and `sag` keeps the bottom from slamming them. `lift` is how far the lips stand above the water; `join` is where the old road is met again.
  if (def.water) { t.wl = new Float32Array(n).fill(-1e4); const old = Float64Array.from(t.py);
    for (const w of def.water) {
      const i0 = Math.round(sAt(w.at) / ds) % n, y0 = old[i0], lift = w.lift ?? 0.2, H = w.depth + lift, k1 = w.sag ?? 0.0105, k2 = w.crest ?? 0.005, at = (q) => ((i0 + q) % n + n) % n;
      const R = Math.sqrt(2 * H * (k1 + k2) / (k1 * k2)), a = R * k2 / (k1 + k2), shore = R - Math.sqrt(2 * lift / k2), flat = Math.max(0, w.len / 2 - shore), half = shore + flat, end = flat + R;
      const below = (s) => { s -= flat; return s <= 0 ? H : s < a ? H - k1 * s * s / 2 : s < R ? k2 * (R - s) ** 2 / 2 : 0; };
      for (const sd of [-1, 1]) { const J = (w.join ?? [34, 34])[sd < 0 ? 0 : 1], j = Math.round((end + J) / ds), yj = old[at(sd * j)], mj = (old[at(sd * (j + 2))] - old[at(sd * (j - 2))]) / (4 * ds) * J; // height and slope of the old road where the two meet
        for (let q = sd < 0 ? 1 : 0; q < j; q++) { const i = at(sd * q), s = q * ds, u = clamp((s - end) / J, 0, 1), u2 = u * u, u3 = u2 * u; t.py[i] = s < end ? y0 + lift - below(s) : (y0 + lift) * (2 * u3 - 3 * u2 + 1) + yj * (3 * u2 - 2 * u3) + mj * (u3 - u2); t.bank[i] *= 1 - smooth((end + 14 - s) / 12); if (s < half + 3) t.wl[i] = y0; } }
      t.water.push({ ...w, i: i0, level: y0, half, x: t.px[i0], z: t.pz[i0], tx: t.tx[i0], tz: t.tz[i0] }); } }
}

// Adds the surface side of a track: used by the tyres four times per step, so it allocates nothing.
export const Ground = {
  // 0 on the driven line, 1 where nobody has cleared the loose stuff away
  loose(i, d) { return this.open ? smooth((Math.abs(d - this.line[i]) - 3) / 8) : smooth((Math.abs(d - this.line[i]) - 0.5) / 1.9); },
  feel(i, d, o, slick) { const l = this.loose(i, d), s = this.soft[i]; o.mu = (slick ? this.s_mu : this.g_mu)[i] * (1 + 0.08 * s * (1 - l)); o.peak = (slick ? this.s_peak : this.g_peak)[i]; o.slide = (slick ? this.s_slide : this.g_slide)[i]; o.drag = this.g_drag[i] * (0.45 + 0.75 * l); return o; },
  // the grip here against studs on ice, and how far the tyre can slip, for whoever plans ahead
  hold(i, slick) { return this.mix ? (slick ? this.s_mu : this.g_mu)[i] : slick ? SLICK.ice.mu : 1; },
  give(i, slick) { return this.mix ? (slick ? this.s_peak : this.g_peak)[i] : slick ? SLICK.ice.peak : 1; },
  depth(p) { const L = this.wl[p.i]; return L < -1e3 ? 0 : Math.max(0, L - this.baseHeight(p.i, p.f, p.d)); },
  mainGround(i) { let k = 'ice', b = 1 - this.dry[i]; for (const q of KINDS) if (this.weight[q][i] > b) { b = this.weight[q][i]; k = q; } return k; },
};
