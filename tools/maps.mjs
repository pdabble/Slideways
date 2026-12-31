// Checks layouts: length, tightest radius, lane clearance. Writes an SVG overview if you name a file for it.
import { TRACKS } from '../js/tracks-data.js'; import { Track } from '../js/track.js'; import fs from 'fs';
let svg = '', oy = 0;
for (const d of TRACKS) {
  const t = new Track(d); let kmax = 0, lk = 0, clear = 1e9, at = '';
  if (t.open) { // a run from top to bottom: no lap, so no lanes to keep apart; drawn small
    let steep = 0; for (let i = t.s0; i < t.s1; i++) { kmax = Math.max(kmax, Math.abs(t.k[i])); lk = Math.max(lk, Math.abs(t.lk[i])); steep = Math.min(steep, (t.py[i + 1] - t.py[i]) / t.ds); }
    console.log(d.id, 'len', t.runLength.toFixed(0), 'drop', (t.py[t.s0] - t.py[t.s1]).toFixed(0), 'steepest', (steep * 100).toFixed(0) + '%', 'minR', (1 / kmax).toFixed(0), 'line minR', (1 / lk).toFixed(0));
    const xs = Array.from(t.px), zs = Array.from(t.pz), x1 = Math.max(...xs), z1 = Math.max(...zs), k = 0.08; svg += `<polyline points="${xs.map((x, i) => ((x1 - x) * k + 60).toFixed(1) + ',' + ((z1 - zs[i]) * k + oy + 20).toFixed(1)).join(' ')}" fill="none" stroke="#89a" stroke-width="3"/>` + t.sections.map((q) => `<text x="${((x1 - xs[q.i]) * k + 70).toFixed(0)}" y="${((z1 - zs[q.i]) * k + oy + 24).toFixed(0)}" font-size="13">${q.name}</text>`).join('');
    oy += (z1 - Math.min(...zs)) * k + 60; continue; }
  for (let i = 0; i < t.n; i++) { kmax = Math.max(kmax, Math.abs(t.k[i])); lk = Math.max(lk, Math.abs(t.lk[i]));
    for (let j = i + 40; j < t.n; j++) { if (t.n - (j - i) < 40) continue; const q = Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]) - 2 * d.halfWidth; if (q < clear) { clear = q; at = `${t.px[i].toFixed(0)},${t.pz[i].toFixed(0)}`; } } }
  console.log(d.id, 'len', t.length.toFixed(0), 'minR', (1 / kmax).toFixed(1), 'line minR', (1 / lk).toFixed(1), 'gap between lanes', clear.toFixed(1), 'at', at);
  const b = t.bounds, X = (x) => (b.maxX - x + 20) * 3, Y = (z) => (b.maxZ - z + 20) * 3 + oy;
  const P = (ox, oz) => Array.from({ length: t.n }, (_, i) => X(t.px[i] + t.tz[i] * ox[i]) + ',' + Y(t.pz[i] - t.tx[i] * ox[i])).join(' ');
  const z = new Float64Array(t.n);
  svg += `<polygon points="${P(z)}" fill="none" stroke="#89a" stroke-width="${d.halfWidth * 6}"/><polygon points="${P(t.line)}" fill="none" stroke="red" stroke-width="2"/><circle cx="${X(t.px[0])}" cy="${Y(t.pz[0])}" r="8" fill="#000"/><circle cx="${X(t.px[25])}" cy="${Y(t.pz[25])}" r="5" fill="#0a0"/>`;
  for (let i = 0; i < t.n; i += 50) svg += `<text x="${X(t.px[i])}" y="${Y(t.pz[i])}" font-size="13">${i}</text>`;
  oy += (b.maxZ - b.minZ + 40) * 3;
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${oy}" style="background:#fff">${svg}</svg>`);
