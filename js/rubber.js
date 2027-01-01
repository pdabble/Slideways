// The line that a day of racing leaves on a road: rubber where tyres brake, corner and pull away, and a strip swept clean of sand.
// It lays down many laps, each a little beside the last, from a few that were really driven (tools/rubber.mjs).
import * as THREE from 'three';
import { rng } from './textures.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;
export const SPAN = 12.8; // metres across the picture, the middle of the road in the middle of it
const H = 256, PX = H / SPAN, PASSES = 84, WIDTH = [0.27, 0.27, 0.36, 0.36]; // how wide each tyre prints

// red: rubber, green: single black marks, blue: how often a tyre runs here. Along the lap to the right, from the right-hand side of the road to the left upwards.
export function paint(LAPS, length, slots = [], W = 4096) {
  const { n: N, wheels } = LAPS, raw = atob(LAPS.data), L = wheels.length, st = length / W, R = new Float32Array(W * H), G = new Float32Array(W * H), B = new Float32Array(W * H), r = rng(17);
  const at = (k, o, c) => raw.charCodeAt((k * N + o) * 6 + c);
  const print = (F, x, d, w, a) => { const c = (d + SPAN / 2) * PX - 0.5, h = w * PX / 2, i0 = Math.max(0, Math.ceil(c - h - 0.5)), i1 = Math.min(H - 1, Math.floor(c + h + 0.5)); for (let i = i0; i <= i1; i++) F[i * W + x] += a * clamp(h + 0.5 - Math.abs(i - c), 0, 1); };
  for (let p = 0; p < PASSES; p++) { const k = p % L, loose = r() ** 2 * 0.62 + 0.2, T = [1, 2, 3, 5, 8, 13, 21, 34].map((f) => [f * TAU / W, r() * TAU, (r() * 0.6 + 0.4) / Math.sqrt(1 + f * 0.12)]), late = (r() - 0.5) * 9, press = 0.55 + r() * 0.9, shy = r(), mark = new Float32Array(4);
    for (let x = 0; x < W; x++) { let j = 0; for (const [f, a, g] of T) j += Math.sin(x * f + a) * g; j *= loose * 0.75; const u = ((x * st + late) / length * N % N + N) % N, o = Math.floor(u), q = (o + 1) % N, f = u - o, mix = (c) => at(k, o, c) * (1 - f) + at(k, q, c) * f, d = (mix(0) - 128) / 20 + j, yaw = (mix(1) - 128) / 114.59, s = Math.sin(yaw);
      for (let w = 0; w < 4; w++) { const J = (mix(2 + w) / 6) ** 2, [a, b] = wheels[k][w], e = d + a * s + b, X = ((x + Math.round(a / st)) % W + W) % W, h = clamp((J - 40) / 380, 0, 1);
        const a0 = (0.05 + 1.6 * h ** 0.6) * press / PASSES; print(R, X, e, WIDTH[w], a0); print(R, X, e, 1.15, a0 * 0.16); /* the crumbs smear out into a band */ print(B, X, e, WIDTH[w] + 0.12, 1 / PASSES);
        const hot = J > 330 + 900 * shy ? 1 : 0; mark[w] += (hot - mark[w]) * (hot ? 0.45 : 0.22); if (mark[w] > 0.03) print(G, X, e, WIDTH[w] * 0.9, mark[w] * 0.16); } } } // the few who overdo it
  for (const [s, d] of slots) for (const [a, b] of [[1.2, 0.8], [1.2, -0.8], [-1.3, 0.8], [-1.3, -0.8]]) for (let k = 0; k < 5; k++) { const len = 5 + r() * 15, o = d + b + (r() - 0.5) * 0.5, g = (r() - 0.5) * 0.03, m = 0.16 + r() * 0.34; for (let y = 0; y < len; y += st) { const X = ((Math.round((s + a + y) / st)) % W + W) % W; print(G, X, o + g * y, 0.3, m * (1 - y / len) ** 0.7 * Math.min(1, y * 2)); } } // wheelspin off the grid
  const out = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { out[i * 4] = (1 - Math.exp(-R[i] * 9.5)) * 255; out[i * 4 + 1] = (1 - Math.exp(-G[i] * 1.5)) * 255; out[i * 4 + 2] = (1 - Math.exp(-B[i] * 4.5)) * 255; out[i * 4 + 3] = 255; } return out;
}
export function rubberMap(LAPS, length, slots, W, aniso = 8) {
  const t = new THREE.DataTexture(paint(LAPS, length, slots, W), W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
