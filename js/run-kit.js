// Bits for building along the open run: triangles by material, beams from point to point, boards with writing.
import * as THREE from 'three';
import * as TX from './textures.js';
import { Part } from './town.js';
import { settle } from './run-nature.js';

const V3 = THREE.Vector3;
export const ONE = new THREE.Matrix4(), hex = (h) => new THREE.Color(h).toArray(), shift = (T, x, y, z) => T.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), at = (T, x, y, z) => new V3(x, y, z).applyMatrix4(T).toArray();
export const RED = hex('#c8241a'), BLUE = hex('#1546b0'), WHITE = hex('#f2f4f6'), DARK = hex('#1b1e23'), STEEL = hex('#8d959e'), PINE = hex('#a87345'), OAK = hex('#7a5233'), SNOW = [0.93, 0.955, 0.99];

export class Kit extends Part {
  beam(a, b, w, h, col, o = {}) { const z = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = z.length(); z.divideScalar(L); const x = Math.abs(z.y) > 0.99 ? new V3(1, 0, 0) : new V3(0, 1, 0).cross(z).normalize(), y = new V3().crossVectors(z, x); this.box(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...a), -w / 2, -h / 2, 0, w / 2, h / 2, L, col, o.skip || '', o); }
  geo() { const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, 3)); g.setIndex(this.i); return g; }
  lay(W, mat, a, b, o) { return this.i.length ? settle(W, this.geo(), mat, a, b, o) : null; }
}

export function planks(N = 512, n = 12) {
  const c = TX.canvas(N), g = c.getContext('2d'), r = TX.rng(41), H = N / n; for (let k = 0; k < n; k++) { const y = k * H, v = 200 + r() * 48, m = r() * 12; g.fillStyle = `rgb(${v + m},${v},${v - m})`; g.fillRect(0, y, N, H + 1); for (let q = 0; q < 24; q++) { g.strokeStyle = `rgba(${r() < 0.6 ? '60,40,25' : '255,245,230'},${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 1.6; const a = y + 2 + r() * (H - 4), b = (r() - 0.5) * 5; g.beginPath(); g.moveTo(0, a); g.bezierCurveTo(N * 0.3, a + b, N * 0.7, a - b, N, a); g.stroke(); } g.fillStyle = 'rgba(24,14,8,.72)'; g.fillRect(0, y + H - 3, N, 3); g.fillStyle = 'rgba(255,250,240,.25)'; g.fillRect(0, y, N, 1.5); g.fillStyle = 'rgba(24,14,8,.55)'; g.fillRect(r() * N, y, 2, H); } return TX.tex(c, { repeat: true, aniso: 8 });
}

export function sign(text, { w = 1024, h = 160, bg = '#c8241a', fg = '#ffffff', sub = '', font = 0.72, edge = '' } = {}) {
  const c = TX.canvas(w, h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); if (edge) { g.fillStyle = edge; g.fillRect(0, 0, w, h * 0.06); g.fillRect(0, h * 0.94, w, h * 0.06); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * font; const room = w * 0.92, y = sub ? h * 0.42 : h * 0.54; g.font = `italic 800 ${s}px ${TX.FONT}`; const q = g.measureText(text).width; if (q > room) s *= room / q; g.font = `italic 800 ${s}px ${TX.FONT}`; g.fillText(text, w / 2, y); if (sub) { g.font = `600 ${h * 0.19}px ${TX.FONT}`; g.fillText(sub, w / 2, h * 0.83); } return TX.tex(c, { aniso: 16 });
}
