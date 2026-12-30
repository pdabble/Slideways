// Every texture in the game is painted here at load time. No image files.
import * as THREE from 'three';

export const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; let t = s ^ (s >>> 13); t = Math.imul(t, 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;

// Tileable fractal noise, 0..1
export function noiseTile(size, cells, oct, seed) {
  const out = new Float32Array(size * size); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const c = cells << o, r = rng(seed + o * 101), g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = r();
    const xi = new Int32Array(size), xf = new Float32Array(size);
    for (let x = 0; x < size; x++) { const f = x / size * c; xi[x] = Math.floor(f); const t = f - xi[x]; xf[x] = t * t * (3 - 2 * t); }
    for (let y = 0; y < size; y++) {
      const y0 = xi[y] * c, y1 = ((xi[y] + 1) % c) * c, v = xf[y];
      for (let x = 0; x < size; x++) { const a = xi[x], b = (a + 1) % c, u = xf[x]; out[y * size + x] += amp * lerp(lerp(g[y0 + a], g[y0 + b], u), lerp(g[y1 + a], g[y1 + b], u), v); }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(c, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
function pixels(size, fn) {
  const c = canvas(size), g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data, o = [0, 0, 0];
  for (let i = 0; i < size * size; i++) { fn(i, o); d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
export function normalMap(h, size, k) {
  return tex(pixels(size, (i, o) => {
    const x = i % size, y = (i / size) | 0, l = h[y * size + (x + size - 1) % size], r = h[y * size + (x + 1) % size], u = h[((y + size - 1) % size) * size + x], d = h[((y + 1) % size) * size + x];
    const nx = (l - r) * k, ny = (d - u) * k, q = 1 / Math.hypot(nx, ny, 1);
    o[0] = (nx * q * 0.5 + 0.5) * 255; o[1] = (ny * q * 0.5 + 0.5) * 255; o[2] = (q * 0.5 + 0.5) * 255;
  }), { srgb: false, repeat: true });
}

// Ice: cloudy blue base, frost, stud scratches mostly along the track, a few cracks. Tile is 8 m.
export function iceTextures(size = 1024) {
  const r = rng(5), base = noiseTile(size, 4, 6, 3), frost = noiseTile(size, 7, 5, 21);
  const sc = canvas(size), g = sc.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const stroke = (x, y, a, len, bend, w, al) => {
    g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = w;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const x0 = x + ox, y0 = y + oy; if (x0 < -len || x0 > size + len || y0 < -len || y0 > size + len) continue;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a) * len / 2, y0 + Math.sin(a) * len / 2 + bend, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.stroke();
    }
  };
  for (let i = 0; i < 230; i++) { // bundles: a tyre leaves several parallel grooves
    const x = r() * size, y = r() * size, a = (r() - 0.5) * (r() < 0.3 ? 1.3 : 0.45), len = 90 + r() * 420, bend = (r() - 0.5) * 60, n = 3 + (r() * 7 | 0), al = 0.10 + r() * 0.34;
    for (let k = 0; k < n; k++) stroke(x + r() * 20, y + k * (2.2 + r() * 1.6), a, len * (0.6 + r() * 0.4), bend, 0.7 + r() * 0.9, al * (0.5 + r() * 0.5));
  }
  const s = g.getImageData(0, 0, size, size).data;
  const ck = canvas(size), q = ck.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, size, size);
  for (let i = 0; i < 9; i++) { let x = r() * size, y = r() * size, a = r() * 6.28; q.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.4})`; q.lineWidth = 0.8 + r(); q.beginPath(); q.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; q.lineTo(x, y); } q.stroke(); }
  const cr = q.getImageData(0, 0, size, size).data, h = new Float32Array(size * size), rough = new Float32Array(size * size);
  const map = pixels(size, (i, o) => {
    const b = base[i], f = Math.max(0, (frost[i] - 0.50) * 3.4), fr = Math.min(1, f), sv = s[i * 4] / 255, cv = cr[i * 4] / 255;
    const w = Math.min(1, fr * 0.55 + sv * 0.75 + cv * 0.4);
    o[0] = lerp(96 + b * 54, 226, w); o[1] = lerp(128 + b * 56, 236, w); o[2] = lerp(152 + b * 56, 244, w);
    h[i] = base[i] * 0.55 + frost[i] * 0.3 - sv * 0.26 - cv * 0.18; rough[i] = Math.min(1, 0.10 + b * 0.16 + fr * 0.46 + sv * 0.38);
  });
  return {
    map: tex(map, { repeat: true, aniso: 16 }), normalMap: normalMap(h, size, 5),
    roughnessMap: tex(pixels(size, (i, o) => { o[0] = Math.max(0, 1 - s[i * 4] / 255 * 0.85 - cr[i * 4] / 255 * 0.6 - (1 - base[i]) * 0.12) * 255; o[1] = rough[i] * 255; o[2] = 0; }), { srgb: false, repeat: true }),
  };
}
// Normal map from a drawn texture: bright is high. Works for any width and height. `flat` keeps very bright marks (studs) from turning into craters.
export function bumpFrom(c, k, { repeat = true, blur = 0 } = {}) {
  const w = c.width, h = c.height; let src = c; if (blur) { src = canvas(w, h); const q = src.getContext('2d'); q.filter = `blur(${blur}px)`; q.drawImage(c, 0, 0); }
  const s = src.getContext('2d').getImageData(0, 0, w, h).data, L = new Float32Array(w * h); for (let i = 0; i < L.length; i++) L[i] = (s[i * 4] * 0.3 + s[i * 4 + 1] * 0.59 + s[i * 4 + 2] * 0.11) / 255;
  const o = canvas(w, h), g = o.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, nx = (L[y * w + (x + w - 1) % w] - L[y * w + (x + 1) % w]) * k, ny = (L[((y + 1) % h) * w + x] - L[((y + h - 1) % h) * w + x]) * k, q = 1 / Math.hypot(nx, ny, 1); d[i * 4] = (nx * q * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; d[i * 4 + 2] = (q * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return tex(o, { srgb: false, repeat });
}
// Fine surface detail, shared by every track. Red and green tilt the normal, blue is height (drives roughness).
const fine = {};
export function detailMap(kind) {
  if (fine[kind]) return fine[kind]; const N = 256, h = new Float32Array(N * N), a = noiseTile(N, 24, 3, 41), b = noiseTile(N, 64, 1, 52), c = noiseTile(N, 6, 4, 63); let k = 3;
  if (kind === 'grain') { for (let i = 0; i < h.length; i++) h[i] = Math.min(1, Math.abs(a[i] - 0.5) * 5) * 0.75 + b[i] * 0.25; k = 1.6; } // moulded plastic, rubber, leather
  if (kind === 'fuzz') { for (let i = 0; i < h.length; i++) h[i] = b[i] * 0.55 + a[i] * 0.45; k = 3.4; } // flocked dash, suede rim
  if (kind === 'weave') { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / 8, v = y / 8, o = (Math.floor(u) + Math.floor(v)) & 1, p = o ? Math.sin((u % 1) * Math.PI) : Math.sin((v % 1) * Math.PI); h[y * N + x] = p * 0.75 + b[y * N + x] * 0.25; } k = 1.7; } // overalls, gloves, belts
  if (kind === 'crease') { const e = noiseTile(N, 3, 4, 74); for (let i = 0; i < h.length; i++) h[i] = (1 - Math.min(1, Math.abs(e[i] - 0.5) * 7)) * 0.4 + c[i] * 0.6; k = 5; } // stretched vinyl, sheet metal
  if (kind === 'crust') { for (let i = 0; i < h.length; i++) h[i] = c[i] * 0.6 + a[i] * 0.28 + b[i] * 0.12; k = 6; } // snow
  const t = tex(pixels(N, (i, o) => { const x = i % N, y = (i / N) | 0, nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * k, ny = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k, q = 1 / Math.hypot(nx, ny, 1); o[0] = (nx * q * 0.5 + 0.5) * 255; o[1] = (ny * q * 0.5 + 0.5) * 255; o[2] = h[i] * 255; }), { srgb: false, repeat: true });
  return (fine[kind] = t);
}
// Light focused by the wavy top of the ice: a net of bright threads. Two copies are crossed in the shader.
export function causticTile() {
  if (fine.caustic) return fine.caustic; const N = 256, G = 7, r = rng(91), P = []; for (let i = 0; i < G * G; i++) P.push([(i % G) + r(), Math.floor(i / G) + r()]); const wob = noiseTile(N, 5, 3, 17), wob2 = noiseTile(N, 5, 3, 29);
  return (fine.caustic = tex(pixels(N, (i, o) => { const x = ((i % N) / N * G + (wob[i] - 0.5) * 1.5 + G) % G, y = (Math.floor(i / N) / N * G + (wob2[i] - 0.5) * 1.5 + G) % G; let a = 9, b = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) { const cx = Math.floor(x) + j, cy = Math.floor(y) + k, p = P[((cy + G) % G) * G + (cx + G) % G], ox = cx < 0 ? -G : cx >= G ? G : 0, oy = cy < 0 ? -G : cy >= G ? G : 0, d = Math.hypot(p[0] + ox - x, p[1] + oy - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } o[0] = o[1] = o[2] = Math.min(1, Math.exp(-(b - a) * 5.5) * 0.85 + a * 0.12) * 255; }), { srgb: false, repeat: true }));
}
// Loose stones, tileable. Red, green: slope. Blue: height. Alpha: how light each stone is. Gravel at one scale, the grain of tarmac at another.
export function stoneTile(N = 512, G = 34) {
  if (fine.stone) return fine.stone; const r = rng(133), P = []; for (let i = 0; i < G * G; i++) P.push([(i % G) + r(), Math.floor(i / G) + r(), 0.45 + r() * 0.75, r()]); const w = noiseTile(N, 40, 3, 19), h = new Float32Array(N * N), D = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { const x = (i % N) / N * G, y = Math.floor(i / N) / N * G, cx = Math.floor(x), cy = Math.floor(y); let b = 9, bi = 0, c = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) { const gx = cx + j, gy = cy + k, id = ((gy + G) % G) * G + (gx + G) % G, p = P[id], ox = gx < 0 ? -G : gx >= G ? G : 0, oy = gy < 0 ? -G : gy >= G ? G : 0, d = Math.hypot(p[0] + ox - x, p[1] + oy - y) / p[2]; if (d < b) { c = b; b = d; bi = id; } else if (d < c) c = d; }
    const gap = Math.min(1, (c - b) * 2.2); h[i] = gap * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - b * b * 0.8))) * (0.55 + 0.45 * P[bi][2]) * (0.8 + 0.4 * w[i]); D[i * 4 + 3] = (P[bi][3] * 0.75 + w[i] * 0.25) * 255; }
  for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0, nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * 3, ny = (h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]) * 3, q = 1 / Math.hypot(nx, ny, 1); D[i * 4] = (nx * q * 0.5 + 0.5) * 255; D[i * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; D[i * 4 + 2] = Math.min(1, h[i]) * 255; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData.keep = true; return (fine.stone = t); // raw data: a canvas would lose colour where alpha is low
}
// Granite setts laid in shallow arcs, tileable over 2.5 m. Red, green: slope (across, along). Blue: height. Alpha: tone of each stone.
export function settTile(N = 1024) {
  if (fine.sett) return fine.sett; const r = rng(77), R = 24, A = 2, S = 11, T = Array.from({ length: R * A * (S + 1) }, () => [r(), r(), r(), r()]), w = noiseTile(N, 48, 3, 23), w2 = noiseTile(N, 7, 3, 29), h = new Float32Array(N * N), D = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, ro = Math.floor(y / N * R + 0.5) & 1, u0 = x / N * A + (ro ? 0.045 : -0.045) + (w2[i] - 0.5) * 0.10, a0 = Math.floor(u0), a = ((a0 % A) + A) % A, q = u0 - a0, v = y / N * R + 1.9 * (1 - (2 * q - 1) ** 2) + (w2[i] - 0.5) * 0.5, row = Math.floor(v), rr = ((row % R) + R) % R, fv = v - row, su = q * S + (rr & 1 ? 0.5 : 0) + (w2[(i + N * 31) % (N * N)] - 0.5) * 0.4, k = clampI(Math.floor(su), 0, S), fs = su - Math.floor(su), P = T[(rr * A + a) * (S + 1) + k];
    const gx = 0.045 + P[0] * 0.05, gy = 0.05 + P[1] * 0.05, dx = Math.min(fs - gx, 1 - gx - fs, (Math.min(q, 1 - q) * S - 0.05)) * 11.4, dy = Math.min(fv - gy, 1 - gy - fv) * 10.4, c = 1.7, ex = Math.max(0, c - dx), ey = Math.max(0, c - dy), d = Math.min(dx, dy) < 0 ? 0 : Math.max(0, 1 - Math.hypot(ex, ey) / c); // rounded corners, in centimetres
    h[i] = Math.pow(d, 0.55) * (0.70 + 0.22 * P[2] + 0.10 * Math.min(1, Math.min(dx, dy) / 4)) + (w[i] - 0.5) * (d > 0 ? 0.13 : 0.10) + 0.04; D[i * 4 + 3] = Math.min(255, (P[3] * 0.72 + w[i] * 0.28) * 255); }
  const K = 2.6 * N / 1024; for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0, nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * K, ny = (h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]) * K, q = 1 / Math.hypot(nx, ny, 1); D[i * 4] = (nx * q * 0.5 + 0.5) * 255; D[i * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; D[i * 4 + 2] = Math.max(0, Math.min(1, h[i])) * 255; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true; t.userData.keep = true; return (fine.sett = t);
}
const clampI = (v, a, b) => (v < a ? a : v > b ? b : v);
export function snowNormal(size = 512) { const a = noiseTile(size, 6, 6, 9), b = noiseTile(size, 48, 2, 14); for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.8 + b[i] * 0.2; return normalMap(a, size, 7); }
export function noiseTexture(size = 256) { const a = noiseTile(size, 4, 6, 31), b = noiseTile(size, 5, 5, 77), c = noiseTile(size, 64, 1, 7); return tex(pixels(size, (i, o) => { o[0] = a[i] * 255; o[1] = b[i] * 255; o[2] = c[i] * 255; }), { srgb: false, repeat: true }); }

// Rock ribs, folded and gullied: red height, green and blue its slope across and up (0.5 = level, 64 per unit). Mipmaps average slopes properly, so it can also be lit from far away.
export function ridgeTile(size = 1024) {
  const h = new Float32Array(size * size), w = new Float32Array(size * size).fill(1); let am = 0.5, tot = 0; for (let o = 0, c = 5; o < 7 && c * 2 < size; o++, c *= 2) { const n = noiseTile(size, c, 1, 311 + o * 17); tot += am; for (let i = 0; i < h.length; i++) { let q = 1 - Math.abs(n[i] * 2 - 1); q *= q; h[i] += am * q * w[i]; w[i] = Math.min(1, q * 1.7 + 0.12); } am *= 0.52; }
  for (let i = 0; i < h.length; i++) h[i] /= tot; const e = (v) => Math.max(0, Math.min(255, (v / 64 + 0.5) * 255)); return tex(pixels(size, (i, o) => { const x = i % size, y = (i / size) | 0; o[0] = h[i] * 255; o[1] = e((h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * size / 2); o[2] = e((h[((y + size - 1) % size) * size + x] - h[((y + 1) % size) * size + x]) * size / 2); }), { srgb: false, repeat: true });
}
export function softDot(size = 64, pow = 1.6) { const c = canvas(size), g = c.getContext('2d'), im = g.createImageData(size, size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2), a = Math.max(0, 1 - d) ** pow, i = (y * size + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; } g.putImageData(im, 0, 0); return tex(c, { aniso: 1 }); }
export function puff(size = 128) { // ragged snow puff
  const n = noiseTile(size, 4, 5, 55), c = canvas(size), g = c.getContext('2d'), im = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, d = Math.hypot(x - size / 2, y - size / 2) / (size / 2), a = Math.max(0, 1 - d * (0.75 + n[i] * 0.75)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = Math.min(1, a * a * 2.2 * (0.35 + n[i])) * 255; }
  g.putImageData(im, 0, 0); return tex(c, { aniso: 1 });
}
export function puffVolume(size = 128) { // red, green: which way the puff's surface faces; blue: fine churn; alpha: thickness
  const n = noiseTile(size, 4, 5, 55), m = noiseTile(size, 9, 4, 71), H = new Float32Array(size * size), D = new Uint8Array(size * size * 4), at = (x, y) => H[clampi(y, size) * size + clampi(x, size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2), ball = Math.sqrt(Math.max(0, 1 - d * d)), e = Math.max(0, 1 - d * (0.72 + n[i] * 0.8)); H[i] = Math.min(1, e * 1.7) * (0.45 + 0.55 * ball) * (0.55 + 0.9 * m[i]); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, nx = (at(x - 2, y) - at(x + 2, y)) * 3.2, ny = (at(x, y - 2) - at(x, y + 2)) * 3.2, q = 1 / Math.hypot(nx, ny, 1); D[i * 4] = (nx * q * 0.5 + 0.5) * 255; D[i * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; D[i * 4 + 2] = m[i] * 255; D[i * 4 + 3] = Math.min(1, H[i]) * 255; }
  const t = new THREE.DataTexture(D, size, size); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; // raw data: a canvas would lose the colour where alpha is low
}
const clampi = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
export function treadTexture() { // studded tyre, wraps round the tread
  const c = canvas(1024, 128), g = c.getContext('2d'), r = rng(8); g.fillStyle = '#17181a'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#0b0c0d'; for (let i = 0; i < 48; i++) { const x = i * 1024 / 48; g.save(); g.translate(x, 0); g.transform(1, 0, 0.25, 1, 0, 0); g.fillRect(0, 0, 5, 60); g.restore(); g.save(); g.translate(x + 10, 68); g.transform(1, 0, -0.25, 1, 0, 0); g.fillRect(0, 0, 5, 60); g.restore(); }
  g.fillRect(0, 40, 1024, 4); g.fillRect(0, 84, 1024, 4);
  for (let i = 0; i < 250; i++) { const x = (i / 250) * 1024, y = 12 + ((i * 37) % 104) + r() * 5; g.fillStyle = '#c9ced4'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 0.6, y - 0.6, 1.1, 0, 7); g.fill(); }
  g.fillStyle = '#141517'; g.fillRect(0, 0, 1024, 7);
  return tex(c, { repeat: true });
}
export function carbon() { const c = canvas(64), g = c.getContext('2d'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = (x + y) % 4 < 2; const l = g.createLinearGradient(x * 8, y * 8, k ? x * 8 + 8 : x * 8, k ? y * 8 : y * 8 + 8); l.addColorStop(0, k ? '#26282b' : '#141517'); l.addColorStop(0.5, k ? '#34373b' : '#1d1f22'); l.addColorStop(1, k ? '#1d1f22' : '#101113'); g.fillStyle = l; g.fillRect(x * 8, y * 8, 8, 8); } return tex(c, { repeat: true }); }

// Fictional trackside advertisers
const ADS = [
  ['SLIDEWAYS', '#e4321b', '#fff'], ['Mont-Clair', '#0b3f8f', '#fff', 'eau de source'], ['CAIRN', '#f4f4ef', '#14161a', 'outdoor'], ['Névé Cola', '#b3121f', '#fff'],
  ['ARVINE', '#14161a', '#f4f4ef', 'compétition'], ['Radio Altitude', '#f7c300', '#14161a', '98.2'], ['GENTIANE', '#1a5b3a', '#f2ecd6', 'depuis 1863'], ['TÉLÉSKI', '#f4f4ef', '#d1281a'],
  ['Cimes', '#1f56d8', '#fff', 'électrique'], ['Fondue Royale', '#f2e6c8', '#7a1f14'], ['BERGERON', '#f2b705', '#14161a', 'pneus & jantes'], ['Piste Noire', '#101216', '#fff', 'cafés'],
];
export function bannerTexture() { // 2 x 6 atlas, one ad per cell, cells 4:0.86 like the boards
  const W = 1024, H = 220, c = canvas(2048, H * 6), g = c.getContext('2d');
  ADS.forEach(([t, bg, fg, sub], i) => { const x = (i % 2) * W, y = (i / 2 | 0) * H; g.fillStyle = bg; g.fillRect(x, y, W, H); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 190; g.font = `italic 800 ${s}px ${FONT}`; let w = g.measureText(t).width; const room = sub ? 620 : 900; if (w > room) { s *= room / w; w = room; } g.font = `italic 800 ${s}px ${FONT}`; if (sub) { g.font = `600 62px ${FONT}`; const w2 = g.measureText(sub).width, L = x + (W - w - w2 - 46) / 2; g.textAlign = 'left'; g.fillText(sub, L + w + 46, y + H / 2 + 14); g.font = `italic 800 ${s}px ${FONT}`; g.fillText(t, L, y + H / 2 + 8); } else g.fillText(t, x + W / 2, y + H / 2 + 8); });
  return tex(c, { aniso: 16 });
}
export function sprayTexture() { // left half: a bar; right half: an arrow pointing down the road. Hand-sprayed dye.
  const c = canvas(512, 256), g = c.getContext('2d'), r = rng(12); g.clearRect(0, 0, 512, 256); g.strokeStyle = '#ff5410'; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = '#ff5410';
  const line = (...p) => { for (const [w, b, a] of [[24, 16, 0.55], [15, 5, 0.9]]) { g.lineWidth = w; g.shadowBlur = b; g.globalAlpha = a; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x + (r() - 0.5) * 6, y + (r() - 0.5) * 6) : g.moveTo(x, y))); g.stroke(); } };
  line([92, 44], [88, 130], [95, 216]); line([132, 52], [134, 206]); line([286, 132], [380, 126], [470, 130]); line([410, 70], [470, 130], [408, 190]);
  g.shadowBlur = 0; g.fillStyle = '#ff5410'; for (let i = 0; i < 260; i++) { const left = r() < 0.4, x = left ? 112 + (r() - 0.5) * 120 : 380 + (r() - 0.5) * 220, y = left ? 128 + (r() - 0.5) * 220 : 130 + (r() - 0.5) * 130; g.globalAlpha = r() * 0.6; g.beginPath(); g.arc(x, y, 0.8 + r() * 2.2, 0, 7); g.fill(); }
  return tex(c, { aniso: 8 });
}
export function archTexture(name, bg, fg) { // with a name: wraps the inflatable arch, once per side. Without: the footbridge banner.
  if (!name) { const c = canvas(2048, 150), g = c.getContext('2d'), L = ADS.slice(0, 4); g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach(([t, b, f], i) => { g.fillStyle = b; g.fillRect(i * 512, 0, 512, 150); g.fillStyle = f; let s = 110; g.font = `italic 800 ${s}px ${FONT}`; const w = g.measureText(t).width; if (w > 440) s *= 440 / w; g.font = `italic 800 ${s}px ${FONT}`; g.fillText(t, i * 512 + 256, 80); }); return tex(c, { aniso: 16 }); }
  const c = canvas(2048, 512), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 2048, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
  for (const s of [0, 1]) { g.save(); g.translate(1024, s ? 384 : 128); if (s) g.rotate(Math.PI); g.font = `italic 800 124px ${FONT}`; g.fillText(name, 0, 6); g.font = `700 64px ${FONT}`; for (const x of [-560, 560]) g.fillText('Glace vive', x, 4); g.restore(); }
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3; for (let x = 0; x < 2048; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } // seams
  return tex(c, { aniso: 16 });
}
export function gantryTexture(name) { const c = canvas(2048, 256), g = c.getContext('2d'); g.fillStyle = '#e4321b'; g.fillRect(0, 0, 2048, 256); g.fillStyle = '#fff'; for (let i = 0; i < 2; i++) for (let k = 0; k < 16; k++) { g.fillStyle = (k + i) % 2 ? '#14161a' : '#fff'; for (const x0 of [0, 2048 - 128]) g.fillRect(x0 + (k % 4) * 32, (k / 4 | 0) * 64 + (i ? 0 : 0), 32, 64); } g.fillStyle = '#fff'; g.font = `italic 800 164px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SLIDEWAYS', 700, 138); g.font = `700 120px ${FONT}`; g.fillText(name, 1440, 138); return tex(c, { aniso: 16 }); }
export function windowTexture() { const c = canvas(128), g = c.getContext('2d'); g.fillStyle = '#2b1a0e'; g.fillRect(0, 0, 128, 128); const l = g.createRadialGradient(64, 60, 6, 64, 64, 80); l.addColorStop(0, '#ffe2a0'); l.addColorStop(1, '#e08a2c'); g.fillStyle = l; for (const [x, y] of [[10, 10], [68, 10], [10, 68], [68, 68]]) g.fillRect(x, y, 50, 50); return tex(c); }
export function logTexture() { const c = canvas(256), g = c.getContext('2d'), r = rng(12); for (let y = 0; y < 256; y += 16) { const k = 58 + r() * 24; const l = g.createLinearGradient(0, y, 0, y + 16); l.addColorStop(0, `rgb(${k * 1.5},${k},${k * 0.6})`); l.addColorStop(0.7, `rgb(${k},${k * 0.66},${k * 0.38})`); l.addColorStop(1, '#1d120a'); g.fillStyle = l; g.fillRect(0, y, 256, 16); } return tex(c, { repeat: true }); }
export function frostTexture(size = 512) { // windscreen: clear centre, crystals at the rim
  const n = noiseTile(size, 6, 6, 91), f = noiseTile(size, 32, 3, 17), c = canvas(size), g = c.getContext('2d'), im = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, u = Math.abs(x / size * 2 - 1), v = Math.abs(y / size * 2 - 1), e = Math.max(u ** 5, v ** 4 * 0.9) + (n[i] - 0.5) * 0.7; const a = Math.min(1, Math.max(0, (e - 0.42) * 1.8)) * (0.4 + f[i] * 0.8); im.data[i * 4] = 226; im.data[i * 4 + 1] = 238; im.data[i * 4 + 2] = 248; im.data[i * 4 + 3] = a * 190; }
  g.putImageData(im, 0, 0); return tex(c);
}

// Car livery: three 512 px strips - left side, top, right side. x runs tail to nose.
export function liveryTexture(paint, number, shape, name, LEN = 4) {
  const W = 2048, H = 512, c = canvas(W, H * 3), g = c.getContext('2d'), M = W / LEN;
  const X = (z) => (z + LEN / 2) * M, Y = (y) => H - y / 1.15 * H;
  const poly = (col, pts) => { g.fillStyle = col; g.beginPath(); pts.forEach(([z, y], i) => (i ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y)))); g.closePath(); g.fill(); };
  const side = (flip) => {
    g.fillStyle = paint.base; g.fillRect(0, 0, W, H);
    if (shape === 'hatch') {
      poly(paint.second, [[-2, 0.42], [-0.7, 0.42], [0.7, 0.72], [2, 0.80], [2, 0.66], [0.8, 0.56], [-0.5, 0.26], [-2, 0.26]]);
      poly(paint.third, [[-2, 0.24], [-0.45, 0.24], [0.85, 0.53], [2, 0.63], [2, 0.58], [0.95, 0.47], [-0.35, 0.18], [-2, 0.18]]);
      poly(paint.third, [[-2, 1.15], [-1.35, 1.15], [-1.75, 0.5], [-2, 0.5]]);
    } else if (shape === 'coupe') {
      poly(paint.second, [[-2, 1.15], [-0.6, 1.15], [-1.25, 0.1], [-2, 0.1]]); poly(paint.third, [[-0.6, 1.15], [-0.42, 1.15], [-1.07, 0.1], [-1.25, 0.1]]);
      poly(paint.second, [[-0.34, 1.15], [-0.28, 1.15], [-0.93, 0.1], [-0.99, 0.1]]); poly(paint.third, [[1.2, 0.1], [2, 0.1], [2, 0.52], [1.55, 0.36]]);
    } else {
      for (let i = 0; i < 4; i++) poly([paint.second, '#e4571b', '#b3121f', paint.third][i], [[-2, 0.86 - i * 0.075], [0.2, 0.86 - i * 0.075], [0.85, 0.60 - i * 0.075], [2, 0.60 - i * 0.075], [2, 0.545 - i * 0.075], [0.88, 0.545 - i * 0.075], [0.23, 0.805 - i * 0.075], [-2, 0.805 - i * 0.075]]);
    }
    const put = (s, z, y, h, col, wt = 'italic 800') => { g.save(); g.translate(X(z), Y(y)); if (flip) g.scale(-1, 1); g.fillStyle = col; g.font = `${wt} ${h}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
    // number roundel on the door
    g.fillStyle = '#fbfbf8'; g.beginPath(); g.roundRect(X(-0.32), Y(0.80), 0.60 * M, 0.42 / 1.15 * H, 26); g.fill();
    put(String(number), -0.02, 0.575, 205, '#14161a');
    put(name.toUpperCase(), 0.66 , 0.86, 44, paint.third); put('SLIDEWAYS', -1.62, 0.90, 42, '#ffffff'); put('MONT-CLAIR', -0.02, 0.27, 44, '#ffffff');
    put('BERGERON', 1.63, 0.70, 30, paint.third); put('CAIRN', -1.72, 0.32, 44, '#ffffff');
  };
  g.save(); side(true); g.restore();
  g.save(); g.translate(0, H * 2); side(false); g.restore();
  // top strip: x along the car, y across (left at the top)
  g.save(); g.translate(0, H); g.fillStyle = paint.base; g.fillRect(0, 0, W, H);
  if (shape === 'hatch') { g.fillStyle = paint.second; g.fillRect(0, H * 0.36, W, H * 0.28); g.fillStyle = paint.third; g.fillRect(0, H * 0.33, W, 9); g.fillRect(0, H * 0.655, W, 9); }
  else if (shape === 'coupe') { g.fillStyle = paint.second; g.fillRect(0, 0, W * 0.32, H); g.fillStyle = paint.third; g.fillRect(W * 0.32, 0, 60, H); g.fillRect(0, H * 0.47, W, H * 0.06); }
  else { ['#b3121f', '#e4571b', paint.second].forEach((k, i) => { g.fillStyle = k; g.fillRect(0, H * (0.3 + i * 0.06), W, H * 0.06); g.fillRect(0, H * (0.70 - (i + 1) * 0.06), W, H * 0.06); }); }
  g.save(); g.translate(X(1.28), H / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#fbfbf8'; g.beginPath(); g.roundRect(-92, -70, 184, 140, 18); g.fill(); g.fillStyle = '#14161a'; g.font = `italic 800 150px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(number, 0, 6); g.restore();
  g.restore();
  return tex(c, { aniso: 16 });
}
// Greenhouse: u along the car, v round the section (0 left belt .. 0.5 roof .. 1 right belt)
export function glassTexture(paint, spec, number) {
  const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d'); const X = (z) => (z - spec.z0) / (spec.z1 - spec.z0) * W;
  g.fillStyle = spec.roofColor === 'second' ? paint.second : paint.base; g.fillRect(0, 0, W, H);
  const gl = '#0c1116'; g.fillStyle = gl;
  const quad = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  quad([[X(spec.zw) + 6, H * 0.375], [X(spec.z1) , H * 0.375], [X(spec.z1), H * 0.625], [X(spec.zw) + 6, H * 0.625]]);
  quad([[X(spec.z0), H * 0.385], [X(spec.zr) - 6, H * 0.385], [X(spec.zr) - 6, H * 0.615], [X(spec.z0), H * 0.615]]);
  for (const m of [0, 1]) { const V = (v) => (m ? 1 - v : v) * H; for (const [a, b] of spec.sides) quad([[X(a), V(0.03)], [X(b + 0.10), V(0.03)], [X(b), V(0.325)], [X(a + 0.06), V(0.325)]]); }
  g.fillStyle = paint.third; g.fillRect(X(spec.zw) + 6, H * 0.375, 34, H * 0.25);
  g.save(); g.translate(X(spec.zw) + 24, H * 0.5); g.rotate(-Math.PI / 2); g.fillStyle = '#fff'; g.font = `italic 800 34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SLIDEWAYS', 0, 0); g.restore();
  return tex(c, { aniso: 8 });
}

// Instrument face. o: {max, step, minor, red, label, unit, warn, start, sweep, big}
export function dialTexture(o) {
  const S = 512, c = canvas(S), g = c.getContext('2d'); g.translate(S / 2, S / 2);
  const dark = o.face !== 'white', fg = dark ? '#f4f4ee' : '#14161a';
  const l = g.createRadialGradient(0, 0, 20, 0, 0, S / 2); if (dark) { l.addColorStop(0, '#1a1c20'); l.addColorStop(1, '#08090b'); } else { l.addColorStop(0, '#fdfcf6'); l.addColorStop(1, '#e8e5d8'); }
  g.fillStyle = l; g.beginPath(); g.arc(0, 0, S / 2, 0, 7); g.fill();
  const A = (v) => o.start + (v / o.max) * o.sweep, R = S / 2 - 14;
  if (o.red != null) { g.strokeStyle = '#e4321b'; g.lineWidth = 22; g.beginPath(); g.arc(0, 0, R - 12, A(o.red), A(o.max)); g.stroke(); }
  g.strokeStyle = fg;
  for (let v = 0; v <= o.max + 1e-6; v += o.minor) { const M = Math.abs(v / o.step - Math.round(v / o.step)) < 1e-4, a = A(v); g.lineWidth = M ? 9 : 4; g.beginPath(); g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a) * (R - (M ? 40 : 22)), Math.sin(a) * (R - (M ? 40 : 22))); g.stroke(); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${o.big ?? 62}px ${FONT}`;
  for (let v = 0; v <= o.max + 1e-6; v += o.step) { const a = A(v), q = R - 76; g.fillStyle = o.red != null && v >= o.red ? '#ff4a30' : fg; g.fillText(String(+(v * (o.scale ?? 1)).toFixed(1)), Math.cos(a) * q, Math.sin(a) * q + 4); }
  g.fillStyle = fg; g.font = `600 40px ${FONT}`; g.fillText(o.label, 0, o.labelY ?? 92); if (o.unit) { g.globalAlpha = 0.65; g.font = `500 30px ${FONT}`; g.fillText(o.unit, 0, (o.labelY ?? 92) + 38); }
  return tex(c, { aniso: 8 });
}
