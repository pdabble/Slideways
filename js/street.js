// The world of the street circuit: Jabalia refugee camp as it stood in 2022. A clear afternoon in early summer, narrow streets, houses wall to wall.
// It answers the same questions as World in world.js (where is the ground, what is in the way, where is the crowd). This file holds the light, the ground, the road
// and the concrete walls along it; camp.js builds the houses, camp-life.js whatever moves or grows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vnoise } from './track.js';
import * as TX from './textures.js';
import { FOG, RIM, LAMP, OPEN } from './render.js';
import { Shade } from './shade.js';
import { LOOKS } from './world.js';
import { SnowBank } from './snowbank.js';
import { GRID, STREETS, POND, YARDS, line } from './jabalia-map.js';
import { groundSet, GROUND_SIZE, dropSurfaces } from './surfaces.js';
import { Camp } from './camp.js';
import { fonts, dropSheets } from './camp-tex.js';
import { dropLeaves } from './camp-life.js';
import { rubberMap, SPAN } from './rubber.js';
import { LAPS } from './jabalia-rubber.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
LOOKS.levant = { ...LOOKS.day, zenith: '#3f78b8', mid: '#86b4d8', horizon: '#e2e4dc', ground: '#b59f78', sunCol: '#ffe6bd', sunI: 4.3, hemiSky: '#c7d1dc', hemiGround: '#c4a880', hemiI: 1.42,
  fog: '#d3d9d6', fogD: 0.00115, env: 0.72, exposure: 0.80, clouds: 0.3, stars: 0, snowTint: '#ffffff', spray: '#dcc7a0', sprayDark: '#93805f', bloom: 0.26, bloomAt: 2.8, shaft: 0.42, cone: 0, caustic: 0, rim: 0, lamps: 0, halo: 0.42, mist: 0.0009, fall: 0.1, glow: 0.34, soft: 0.030 };
export const TURN = Math.PI / 4;                     // most streets run at about 45 degrees to north, and so do the pavers
const EDGE = 70, SKIRT = 1.4, FAR = 290;
let MATS = 0, ALIVE = 0; // materials made so far; worlds that still use the shared picture sheets

// The light that reaches a street: how much sky is left between the roofs, and how much sun lies on the ground nearby and bounces back up the walls.
// Every material of this world reads it from one small map (light()), the cars get it through OPEN and LAMP.
const LIT_PARS = `uniform sampler2D lgT;uniform vec4 lgA;uniform vec3 lgB;
  vec4 lgAt(vec3 w,vec3 n){return texture2D(lgT,(w.xz+n.xz*1.5-lgA.xy)*lgA.zw);}`;
const LIT_END = `#include <lights_fragment_end>
  { vec4 lg=lgAt(lgW,lgN);float hh=max(0.,lgW.y-(lg.a*32.-10.)),H=lg.g*32.+1.,op=mix(.14+.86*lg.r,1.,smoothstep(0.,1.,hh/H));reflectedLight.indirectDiffuse*=op*lgO;reflectedLight.indirectSpecular*=mix(.18,1.,op)*lgO;
    reflectedLight.directDiffuse+=lgB*lg.b*(.62-.38*lgN.y)*(1.-.62*smoothstep(0.,1.,hh/(H*1.1)))*lgO*diffuseColor.rgb*.318; }`;

const SKY = `varying vec3 d;uniform vec3 zen,mid,hor,gnd,sunC,sun;uniform float halo,t;uniform sampler2D nT;
  void main(){vec3 v=normalize(d);float h=v.y;vec3 c=mix(hor,mid,smoothstep(0.,.20,h));c=mix(c,zen,smoothstep(.10,.72,h));float s=max(dot(v,sun),0.);
    c=mix(c,hor*mix(vec3(1.),sunC,.35),exp(-max(h,0.)*17.)*.55); // haze over the sea and the fields
    c+=sunC*halo*(pow(s,5.)*.13+pow(s,40.)*.26+pow(s,400.)*.9);
    if(h>.01){vec2 u=mat2(.80,.60,-.60,.80)*v.xz/(h+.16);float w=texture2D(nT,u*.045+t*.0003).r,n=texture2D(nT,u*vec2(.050,.23)+w*.25+t*.0006).g,m=texture2D(nT,u*vec2(.19,.92)+w*.4).r,k=smoothstep(.47,.84,n*.62+m*.40+(w-.5)*.40)*smoothstep(.02,.22,h);c=mix(c,mix(vec3(.95,.97,1.02),sunC*1.12,.30+.5*s*s*s),k*.46);} // a few thin clouds
    c+=sunC*smoothstep(.99930,.99968,s)*16.;c=mix(c,gnd,smoothstep(.0,-.05,h));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class Street {
  constructor(track, renderer, Q) {
    ALIVE++; this.track = track; this.Q = Q; this.look = track.def.look; this.L = LOOKS[this.look.sky]; this.land = { dirt: 0.55, arch: ['#c23a22', '#ffffff'] }; this.renderer = renderer; this.rand = TX.rng(track.def.seed);
    this.group = new THREE.Group(); this.anim = []; this.lamps = []; this.ponds = []; this.keep = []; this.fans = []; this.solid = []; this.cells = new Map(); this.sun = new V3(...this.look.sun).normalize(); this.noise = TX.noiseTexture();
    const b = track.bounds; this.x0 = Math.floor(b.minX - EDGE); this.z0 = Math.floor(b.minZ - EDGE); this.nx = Math.ceil(b.maxX + EDGE) - this.x0; this.nz = Math.ceil(b.maxZ + EDGE) - this.z0; this.tops = new Float32Array(this.nx * this.nz).fill(-1e3); // roofs, metre by metre
    this.C = 24; this.idx = new Map(); for (let i = 0; i < track.n; i += 2) { const k = this.#key(track.px[i], track.pz[i]); if (!this.idx.has(k)) this.idx.set(k, []); this.idx.get(k).push(i); }
    this.pond = line(POND); this.pondY = Math.min(...this.pond.map(([x, z]) => this.lie(x, z))) - 1.0; this.lgT = { value: null }; this.lgA = { value: new THREE.Vector4() }; this.lgB = { value: new THREE.Color() }; this.lit = { x: 1, r: 0, g: 0, b: 0 };
  }
  #key(x, z) { return Math.floor(x / this.C) * 4096 + Math.floor(z / this.C); }
  load() { return fonts(); } // the shop signs need Arabic letters
  *build() {
    const camp = this.camp = new Camp(this); camp.plan(); yield 'Sky'; this.#sky(); yield 'Light in the streets'; this.#shade(); this.#light(); yield 'Road'; this.#ground(); yield 'Houses'; yield* camp.build(); yield 'Start line'; this.#start(); this.#banks(); this.group.updateMatrixWorld(true);
  }
  add(...o) { this.group.add(...o); return o[0]; }

  // ---------- questions from the cameras, the crowd and the effects
  // e: metres past the edge of the road; d: to the left of its middle; h: how high the road lies there
  near(x, z) {
    const t = this.track, a = Math.floor(x / this.C), c = Math.floor(z / this.C); let b = 1e18, q = -1;
    for (let r = 0; r < 12; r++) { if (q >= 0 && (r - 1) * this.C > Math.sqrt(b)) break; for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const l = this.idx.get((a + u) * 4096 + c + v); if (l) for (const i of l) { const d = (x - t.px[i]) ** 2 + (z - t.pz[i]) ** 2; if (d < b) { b = d; q = i; } } } }
    if (q < 0) { q = 0; b = 1e18; for (let i = 0; i < t.n; i += 24) { const d = (x - t.px[i]) ** 2 + (z - t.pz[i]) ** 2; if (d < b) { b = d; q = i; } } }
    const d = (x - t.px[q]) * t.tz[q] - (z - t.pz[q]) * t.tx[q], w = t.w[q]; return { e: Math.sqrt(b) - w, i: q, d, h: t.py[q] + t.bank[q] * clamp(d, -w - 2, w + 2) };
  }
  lie(x, z) { // the height map, smoothed
    const G = GRID, u = clamp((x - G.x0) / G.step, 1, G.nx - 2.001), v = clamp((z - G.z0) / G.step, 1, G.nz - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, w = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(f), b = w(g); let y = 0;
    for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) y += G.y[clamp(j + q - 1, 0, G.nz - 1) * G.nx + clamp(i + p - 1, 0, G.nx - 1)] * a[p] * b[q]; return y;
  }
  outside(x, z, q) {
    q = q && q.h !== undefined ? q : this.near(x, z); let y = q.e < 24 ? lerp(q.h, this.lie(x, z), smooth(3.5, 22, q.e)) : this.lie(x, z);
    const s = x > this.px0 && x < this.px1 && z > this.pz0 && z < this.pz1 ? this.shore(x, z) : 99; if (s < 7) y = s < 0 ? this.pondY - 1.5 * smooth(0, -6, s) - 0.1 : lerp(this.pondY - 0.1, y, smooth(0, 7, s)); return y;
  }
  natural(x, z) { return this.outside(x, z); }
  stand(x, z, q) { return this.outside(x, z, q); }
  shore(x, z) { const P = this.pond; let b = 1e9, c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const u = P[j], v = P[i], L = (v[0] - u[0]) ** 2 + (v[1] - u[1]) ** 2, f = clamp(((x - u[0]) * (v[0] - u[0]) + (z - u[1]) * (v[1] - u[1])) / L, 0, 1); b = Math.min(b, Math.hypot(x - u[0] - f * (v[0] - u[0]), z - u[1] - f * (v[1] - u[1]))); if ((v[1] > z) !== (u[1] > z) && x < (u[0] - v[0]) * (z - v[1]) / (u[1] - v[1]) + v[0]) c = !c; } return c ? -b : b; } // metres to the water's edge
  get px0() { return this.pb0 ??= Math.min(...this.pond.map((p) => p[0])) - 8; } get px1() { return this.pb1 ??= Math.max(...this.pond.map((p) => p[0])) + 8; } get pz0() { return this.pb2 ??= Math.min(...this.pond.map((p) => p[1])) - 8; } get pz1() { return this.pb3 ??= Math.max(...this.pond.map((p) => p[1])) + 8; }
  dry(x, z, m = 0) { return this.shore(x, z) > m; }
  lampAt(x, y, z, o) { o[0] = o[1] = o[2] = 0; return o; }
  roof(x, z) { const i = Math.floor(x) - this.x0, j = Math.floor(z) - this.z0; return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1e3 : this.tops[j * this.nx + i]; }
  block(x, z, r, top, low) { const s = [x, z, r, top]; if (low !== undefined) s.push(low); this.solid.push(s); const k = Math.floor(x / 16) * 4096 + Math.floor(z / 16); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(s); }
  *#round(x, z) { const a = Math.floor(x / 16), b = Math.floor(z / 16); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = this.cells.get((a + i) * 4096 + b + j); if (l) yield* l; } }
  // can a camera at c see a car at p?
  sees(c, p, th = 0.75) {
    const dx = p.x - c[0], dy = p.y + th - c[1], dz = p.z - c[2], L = Math.hypot(dx, dz); if (L < 1) return true;
    for (let k = 1, n = Math.ceil(L); k < n; k++) { const u = k / n; if (c[1] + dy * u < this.roof(c[0] + dx * u, c[2] + dz * u)) return false; }
    const near = new Set(); for (let u = 0; u <= L; u += 14) for (const s of this.#round(c[0] + dx * u / L, c[2] + dz * u / L)) near.add(s);
    for (const [x, z, r, top, low = -1e9] of near) { const u = ((x - c[0]) * dx + (z - c[2]) * dz) / (L * L); if (u < -0.02 || u > 1) continue; const y = c[1] + dy * u; if (y < top && y > low && Math.hypot(c[0] + dx * u - x, c[2] + dz * u - z) < r) return false; }
    for (let k = 1, n = Math.ceil(L / 1.2); k < n; k++) { const u = k / n, y = c[1] + dy * u, x = c[0] + dx * u, z = c[2] + dz * u; if (y > c[1] + 3) continue; const q = this.near(x, z); if (q.e > 0.3 && q.e < 1.1 && y < q.h + 0.95) return false; }
    return true;
  }
  over(x, z, p) { const dx = x - p.x, dz = z - p.z, L = Math.hypot(dx, dz) || 1; let k = 0; for (let d = 2; d <= L; d += 1.5) k = Math.max(k, (this.roof(p.x + dx * d / L, p.z + dz * d / L) + 1 - p.y - 0.8) / d); return Math.min(p.y + 0.8 + k * L, p.y + 46); }
  room(c, m) { const r = Math.min(m, 2.4); for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) if (this.roof(c[0] + a * r, c[2] + b * r) > c[1] - 0.6) return false; for (const [x, z, q, top, low] of this.#round(c[0], c[2])) { const d = Math.hypot(x - c[0], z - c[2]); if (low === undefined ? d < q + 0.4 : d < q + 0.3 && c[1] > low - 0.4 && c[1] < top + 0.3) return false; } return true; }
  // a place for the fixed television camera of one stretch: over the wall, on whichever side sees the street best
  spot(j) {
    const t = this.track, S = (this.spots ||= new Map()); if (S.has(j)) return S.get(j); let best = null, m = -1e9;
    for (const o of [0, 5, -5, 11, -11, 18, -18, -26, -34]) for (const sd of [1, -1]) for (const [e, h] of [[1.25, 3.0], [1.25, 5.2], [2.4, 3.6], [2.4, 6.0], [4.2, 4.4]]) { const i = t.ix(j + o), d = sd * (t.w[i] + e), P = [t.px[i] + t.tz[i] * d, t.py[i] + h, t.pz[i] - t.tx[i] * d]; if (!this.room(P, 0.45)) continue; let s = -Math.abs(o) * 0.03 - Math.abs(h - 4) * 0.12 - (t.k[i] * sd > 0.004 ? 0 : 0.35); for (const q of this.#round(P[0], P[2])) { const x = q[0] - P[0], z = q[1] - P[2], D = Math.hypot(x, z); if (D < 9 && q[3] > P[1] - 0.9 && (q[4] ?? -1e9) < P[1] + 0.9 && (x * t.tz[i] - z * t.tx[i]) * sd < 0.3 * D) s -= 3.2 * Math.min(1, (q[2] + 0.22) / Math.max(D, 0.3) * 2.2); } if (s < m - 8) continue; for (const u of [-69, -61, -53, -45, -36, -27, -18, -9, 9, 18]) { const a = t.ix(j + u); /* from where the last camera hands over to where the next one takes it */ if (this.sees(P, { x: t.px[a], y: t.py[a], z: t.pz[a] })) s += 0.8; } if (s > m) { m = s; best = P; } }
    const i = t.ix(j); best ||= [t.px[i], t.py[i] + 9, t.pz[i]]; S.set(j, best); return best;
  }
  grime(t) { return Math.min(0.80, 0.10 + t * 0.0022); }
  get mud() { return [0.60, 0.485, 0.335]; }
  icePlane(i, out) { const s = i * this.track.ds; out.off = s < 1290 || s > 1700; out.n.set(0, 1, 0); out.p.set(this.pond[0][0], this.pondY, this.pond[0][1]); } // the only mirror here is the pond
  get pondMesh() { return this.camp.life.water; }
  // how much of a car's noise comes back from the walls
  echo(p) { return 0.25 * clamp(1.15 - 1.25 * this.open(p.x, p.z), 0, 1) * smooth(26, 8, p.y - (this.gy ?? 0)); }
  open(x, z) { const G = this.og; if (!G) return 1; const i = clamp((x - this.x0) / 2 | 0, 0, G.w - 1), j = clamp((z - this.z0) / 2 | 0, 0, G.h - 1); return G.d[(j * G.w + i) * 4] / 255; }

  // ---------- sky and sun
  #dome() { const L = this.L, c = (v) => ({ value: new THREE.Color(v) }), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { zen: c(L.zenith), mid: c(L.mid), hor: c(L.horizon), gnd: c(L.ground), sunC: c(L.sunCol), sun: { value: this.sun.clone() }, halo: { value: L.halo }, t: { value: 0 }, nT: { value: this.noise } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY }), o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.frustumCulled = false; o.renderOrder = -10; o.scale.setScalar(100); return o; }
  #sky() {
    const L = this.L, S = this.sun, Q = this.Q; this.sky = this.add(this.#dome()); this.anim.push((t) => { this.sky.material.uniforms.t.value = t; }); this.fog = new THREE.FogExp2(L.fog, L.fogD); const sc = new THREE.Color(L.sunCol);
    Object.assign(FOG.A, { x: 0, y: L.mist, z: 0.10, w: 0 }); Object.assign(FOG.B, { x: S.x, y: S.y, z: S.z, w: L.glow }); Object.assign(FOG.C, { x: sc.r, y: sc.g, z: sc.b }); FOG.E.x = 0; Object.assign(RIM, { x: 0, y: 0, z: 0 }); Object.assign(LAMP, { x: 0, y: 0, z: 0 });
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene(), s = this.#dome(); es.add(s); this.envRT = pm.fromScene(es, 0.012, 0.1, 200); this.env = this.carEnv = this.envRT.texture; pm.dispose(); s.geometry.dispose(); s.material.dispose();
    this.hemi = this.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI)); const d = this.sunLight = new THREE.DirectionalLight(L.sunCol, L.sunI); d.castShadow = Q.shadow > 0; d.position.copy(S).multiplyScalar(150);
    if (d.castShadow) { d.shadow.mapSize.set(Q.shadow, Q.shadow); const p = Q.shadowSpan, c = d.shadow.camera; c.left = c.bottom = -p; c.right = c.top = p; c.near = 1; c.far = 300; d.shadow.bias = -0.00022; d.shadow.normalBias = 0.032; d.shadow.radius = Q.soft ? (c.far - c.near) * L.soft / (2 * p) : 2.2; } this.add(d, d.target);
    const u = sc.clone().multiplyScalar(L.sunI * S.y); this.lgB.value.copy(u.multiply(new THREE.Color(0.40, 0.31, 0.215))).multiplyScalar(1.55); // sunlight, thrown back by sand and concrete
  }
  probe(scene) { // what the cars reflect: the street around the start
    const p = this.track.pointAt(22, 0), y = p.y + 0.9, g = this.group, pm = new THREE.PMREMGenerator(this.renderer); this.sky.position.set(p.x, y, p.z); this.focus(p.x, p.y, p.z); const cam = { position: new V3(p.x, y, p.z), fov: 90 }; for (const f of this.anim) f(0, cam, 256); FOG.A.x = 0.9; FOG.D.x = p.x; FOG.D.y = p.z; g.position.set(-p.x, -y, -p.z); scene.updateMatrixWorld(true);
    const rt = pm.fromScene(scene, 0.008, 0.1, 5200); g.position.set(0, 0, 0); g.updateMatrixWorld(true); pm.dispose(); this.carRT?.dispose(); this.carRT = rt; this.carEnv = rt.texture;
  }
  focus(x, y, z, fx = 0, fz = 0) {
    this.gy = y; this.at = [x, y, z]; const s = this.Q.shadowSpan, c = this.sunLight, tx = x + fx * s * 0.5, tz = z + fz * s * 0.5, g = (2 * s) / Math.max(this.Q.shadow, 512) * 4; c.target.position.set(Math.round(tx / g) * g, Math.round(y * 2) / 2, Math.round(tz / g) * g); c.position.copy(c.target.position).addScaledVector(this.sun, 150);
  }

  // ---------- shadows of the houses, and the light between them
  #shade() {
    const S = this.shade = new Shade(this.sun, { x0: this.x0, x1: this.x0 + this.nx, z0: this.z0, z1: this.z0 + this.nz }, this.Q.fine ? 1536 : 768, 0.35, [0.05, 0.006, 1.4]); S.ground((x, z) => this.outside(x, z)); this.camp.shadows(S); S.finish();
  }
  #light() {
    const st = 2, w = Math.ceil(this.nx / st), h = Math.ceil(this.nz / st), N = w * h, d = new Uint8Array(N * 4), G = new Float32Array(N), op = new Float32Array(N), hi = new Float32Array(N), su = new Float32Array(N), inn = new Uint8Array(N), R = [2, 4, 6.5, 9.5, 13.5, 19, 27, 38], D = Array.from({ length: 12 }, (_, k) => [Math.cos(k * 0.5236 + 0.2), Math.sin(k * 0.5236 + 0.2)]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i, x = this.x0 + (i + 0.5) * st, z = this.z0 + (j + 0.5) * st, y = G[o] = this.outside(x, z); if (this.roof(x, z) > y + 1.5) { inn[o] = 1; continue; } let a = 0, H = 0, n = 0; for (const [cx, cz] of D) { let m = 0; for (const r of R) { const q = this.roof(x + cx * r, z + cz * r) - y; if (q > 0) { m = Math.max(m, q / Math.hypot(q, r)); if (r < 14) { H += q; n++; } } } a += 1 - m * m; } op[o] = a / 12; hi[o] = n ? H / n : 0; su[o] = this.shade.at(x, y + 0.15, z); }
    for (let k = 0; k < 4; k++) { const A = inn.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const o = j * w + i; if (!A[o]) continue; let n = 0, a = 0, b = 0, c = 0; for (const q of [o - 1, o + 1, o - w, o + w]) if (!A[q]) { n++; a += op[q]; b += hi[q]; c += su[q]; } if (n) { op[o] = a / n; hi[o] = b / n; su[o] = c / n; inn[o] = 0; } } } // under the houses: what the street next to them has
    const blur = (f, r, it) => { const g = new Float32Array(N); for (let k = 0; k < it; k++) for (const [s, m] of [[1, w], [w, h]]) { for (let j = 0; j < (s === 1 ? h : w); j++) { const b = s === 1 ? j * w : j; for (let i = 0; i < m; i++) { let v = 0, n = 0; for (let q = -r; q <= r; q++) { const p = i + q; if (p < 0 || p >= m) continue; const u = b + p * s; if (inn[u]) continue; v += f[u]; n++; } g[b + i * s] = n ? v / n : f[b + i * s]; } } f.set(g); } }; blur(op, 1, 1); blur(hi, 2, 1); blur(su, 3, 3);
    for (let o = 0; o < N; o++) { d[o * 4] = clamp(inn[o] ? 0.5 : op[o], 0.12, 1) * 255; d[o * 4 + 1] = clamp(hi[o] / 32, 0, 1) * 255; d[o * 4 + 2] = clamp(su[o], 0, 1) * 255; d[o * 4 + 3] = clamp((G[o] + 10) / 32, 0, 1) * 255; }
    const T = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true; this.og = { d, w, h }; this.lgT.value = T; this.lgA.value.set(this.x0, this.z0, 1 / (w * st), 1 / (h * st));
  }
  // give a material the light of the street. more(shader): whatever else it wants to change
  lightUp(m, more) {
    const id = `street${++MATS}`; m.customProgramCacheKey = () => id; // three.js tells programs apart by the text of the function below, which is the same for all of them
    m.onBeforeCompile = (s) => {
      s.uniforms.lgT = this.lgT; s.uniforms.lgA = this.lgA; s.uniforms.lgB = this.lgB; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 lgW,lgM;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);vec3 n=objectNormal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;n=mat3(instanceMatrix)*n;\n#endif\nlgW=(modelMatrix*q).xyz;lgM=mat3(modelMatrix)*n; }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 lgW,lgM;' + LIT_PARS).replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lgN=normalize(lgM+vec3(0.,1e-5,0.));float lgO=1.;\n#ifdef DOUBLE_SIDED\nif(!gl_FrontFacing)lgN=-lgN;\n#endif').replace('#include <lights_fragment_end>', LIT_END); more?.(s);
    }; return m;
  }

  // ---------- the ground and the road, one material
  // R: how far inside a paved street (metres / 8 + 0.5), G: what it is paved with (asphalt, pavers, nothing), B: pavement slabs
  #plan() {
    const st = 0.5, w = Math.ceil(this.nx / st), h = Math.ceil(this.nz / st), d = new Uint8Array(w * h * 4), t = this.track, K = t.weight, F = new Float32Array(w * h).fill(-4), k = new Uint8Array(w * h).fill(128), slab = new Uint8Array(w * h);
    const lay = (ax, az, bx, bz, r0, r1, kd, sl) => { const m = Math.max(r0, r1) + 4.5, L = (bx - ax) ** 2 + (bz - az) ** 2 || 1e-6; for (let j = Math.max(0, (Math.min(az, bz) - m - this.z0) / st | 0); j <= Math.min(h - 1, (Math.max(az, bz) + m - this.z0) / st); j++) for (let i = Math.max(0, (Math.min(ax, bx) - m - this.x0) / st | 0); i <= Math.min(w - 1, (Math.max(ax, bx) + m - this.x0) / st); i++) { const x = this.x0 + (i + 0.5) * st, z = this.z0 + (j + 0.5) * st, f = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, 0, 1), q = lerp(r0, r1, f) - Math.hypot(x - ax - f * (bx - ax), z - az - f * (bz - az)), o = j * w + i; if (sl !== undefined) { if (q > 0) slab[o] = Math.max(slab[o], sl); } else if (q > F[o]) { F[o] = q; if (q > -1.2) k[o] = kd; } } };
    for (const a of STREETS) { const P = line(a, 2), W = a[0] / 20; for (let i = 1; i < P.length; i++) lay(...P[i - 1], ...P[i], W, W, a[1] * 127); }
    for (let i = 0; i < t.n; i += 4) { const j = t.ix(i + 4), kd = K.grit[i] > 0.5 ? 254 : K.paver[i] > 0.5 ? 127 : 0; lay(t.px[i], t.pz[i], t.px[j], t.pz[j], t.w[i] + 1.6, t.w[j] + 1.6, kd); if (kd === 0) lay(t.px[i], t.pz[i], t.px[j], t.pz[j], t.w[i] + 9, t.w[j] + 9, 0, 255); }
    for (const y of YARDS) { const P = line(y); for (let j = 0; j < h; j += 1) { const z = this.z0 + (j + 0.5) * st, X = []; P.forEach((p, q) => { const e = P[(q + 1) % P.length]; if ((p[1] > z) !== (e[1] > z)) X.push(p[0] + (z - p[1]) / (e[1] - p[1]) * (e[0] - p[0])); }); X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) for (let i = Math.max(0, (X[q] - this.x0) / st | 0); i < Math.min(w, (X[q + 1] - this.x0) / st); i++) slab[j * w + i] = Math.max(slab[j * w + i], 150); } } // school yards
    for (let o = 0; o < w * h; o++) { d[o * 4] = clamp(F[o] / 8 + 0.5, 0, 1) * 255; d[o * 4 + 1] = k[o]; d[o * 4 + 2] = slab[o]; d[o * 4 + 3] = 255; }
    const T = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.needsUpdate = true; return { T, A: new THREE.Vector4(this.x0, this.z0, 1 / (w * st), 1 / (h * st)) };
  }
  #ground() {
    const t = this.track, n = t.n, Q = this.Q, [gC, gN] = groundSet(Q.fine ? 1024 : 512), sp = this.#plan(), K = t.weight, m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: this.L.env * 0.6 }); m.defines = { ...m.defines }; if (Q.fine) m.defines.FINE = ''; if (Q.pom) m.defines.POM = ''; this.plans = sp.T;
    const gaps = Array.from({ length: 6 }, (_, i) => [-(4.2 + (i >> 1) * 6.6 + (i & 1) * 2.4), i & 1 ? -1.9 : 1.9]); this.rubber = rubberMap(LAPS, t.length, gaps, Q.fine ? 4096 : 2048); // where a race lines up
    const cs = Math.cos(TURN).toFixed(5), sn = Math.sin(TURN).toFixed(5), zebra = [1024, 1132, 1566].map((s) => s.toFixed(1));
    this.lightUp(m, (s) => {
      Object.assign(s.uniforms, { gC: { value: gC }, gN: { value: gN }, nT: { value: this.noise }, spT: { value: sp.T }, spA: { value: sp.A }, rbT: { value: this.rubber }, uL: { value: t.length } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;attribute vec3 aK;varying vec4 vR;varying vec3 vK,vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vK=aK;vP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        precision highp sampler2DArray;uniform sampler2DArray gC,gN;uniform sampler2D nT,spT,rbT;uniform vec4 spA;uniform float uL;varying vec4 vR;varying vec3 vK,vP;float rgh;vec2 bmp;
        const vec4 GS=vec4(${GROUND_SIZE.slice(0, 4).map((v) => (1 / v).toFixed(5)).join()});
        float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`)
        .replace('#include <color_fragment>', `{ vec2 p=vP.xz,q=mat2(${cs},${sn},-${sn},${cs})*p,dx=dFdx(q),dy=dFdy(q);float vz=length(vViewPosition);bool lane=vR.x<.9;
          vec3 a1=texture2D(nT,p*.017).rgb,a2=texture2D(nT,p*.093+.37).rgb,a3=texture2D(nT,p*.61).rgb;vec4 W;float hard=1.,e=lane?vR.x:9.;
          if(lane)W=vec4(vK,0.);else{vec4 sp=texture2D(spT,(p-spA.xy)*spA.zw);vec2 uu=(p-spA.xy)*spA.zw;if(uu.x<0.||uu.y<0.||uu.x>1.||uu.y>1.)sp=vec4(0.,.5,0.,1.);float d=(sp.r-.5)*8.+(a2.g-.5)*1.5+(a3.r-.5)*.4;hard=smoothstep(-.25,.35,d);float sl=smoothstep(.3,.7,sp.b+(a2.r-.5)*.8)*(1.-hard);W=vec4(smoothstep(.30,.20,sp.g)*hard,smoothstep(.2,.3,sp.g)*smoothstep(.80,.70,sp.g)*hard,0.,sl);vec3 fn=cross(dFdx(vP),dFdy(vP));W.xyw*=smoothstep(.80,.93,abs(fn.y)/max(length(fn),1e-9));W.z=max(0.,1.-W.x-W.y-W.w);} // nobody paves a bank
          // sand blown over it: thin where cars run, thick along the walls and in the corners
          vec3 rb=texture2D(rbT,vec2(vR.z/uL,vR.y*${(1 / SPAN).toFixed(6)}+.5)).rgb*(lane?1.:0.);float grain=texture2D(nT,vec2(vR.z*.019,vR.y*1.9)).r,run=max(rb.b,lane?.45*smoothstep(2.6,.4,abs(vR.w+(a1.g-.5)*1.6)):0.),drift=lane?smoothstep(1.25,-.05,-vR.x+(a2.r-.5)*1.7+(a3.g-.5)*.5):0.,film=smoothstep(.50,.78,a1.r*.42+a2.g*.40+a3.b*.22)*(1.-run*.75);
          W.xyw*=1.-clamp(drift*.90,0.,1.);W.z=max(0.,1.-W.x-W.y-W.w);
          vec2 qq=q;
          #ifdef POM
          { vec3 V=normalize(cameraPosition-vP);vec2 v2=mat2(${cs},${sn},-${sn},${cs})*V.xz/max(V.y,.16)*.011;float pf=smoothstep(12.,4.,vz)*step(.5,W.y);if(pf>0.){float lay=0.;for(int i=0;i<6;i++){float h=textureGrad(gC,vec3(qq*GS.y,1.),dx*GS.y,dy*GS.y).a;if(1.-h<=lay)break;qq-=v2*pf/6.;lay+=.1667;}} } // the joints between the pavers have depth
          #endif
          vec3 c=vec3(0.);vec4 N=vec4(0.);float tot=0.;vec4 hh=vec4(0.);vec3 cc[4];vec4 nn[4];
          for(int i=0;i<4;i++){float w=W[i];cc[i]=vec3(0.);nn[i]=vec4(.5,.5,.9,.5);if(w<.01)continue;float g=GS[i],l=float(i);if(i==2&&lane&&vK.z>.04){g=${(1 / GROUND_SIZE[4]).toFixed(5)};l=4.;}vec4 u=textureGrad(gC,vec3(qq*g,l),dx*g,dy*g);cc[i]=u.rgb*u.rgb;if(i==0)cc[i]=mix(vec3(.050,.048,.045),cc[i],.62)*vec3(1.78,1.72,1.62);nn[i]=textureGrad(gN,vec3(qq*g,l),dx*g,dy*g);hh[i]=w+(u.a-.5)*.55*min(1.,w*4.);}
          float top=max(max(hh.x,hh.y),max(hh.z,hh.w))-.16;for(int i=0;i<4;i++){float w=W[i]<.01?0.:max(0.,hh[i]-top);c+=cc[i]*w;N+=nn[i]*w;tot+=w;}c/=tot;N/=tot;vec4 S=max(hh-top,0.)*step(.01,W)/tot;
          bmp=(N.xy*2.-1.)*smoothstep(55.,9.,vz);rgh=N.z;float cav=mix(1.,.55+N.w*.9,smoothstep(30.,5.,vz));c*=min(cav,1.25);
          c*=.84+.32*a1.b;c=mix(c,c*vec3(1.05,1.,.92),.5);
          if(lane){ vec2 g=vec2(vR.z/7.,(vR.y+20.)/2.7),id=floor(g),f=fract(g);float h=hs(id),h2=hs(id+7.7);vec2 b=abs(f-.5)-vec2(.22+.24*h2,.18+.28*fract(h*9.1));float bd=max(b.x*7.,b.y*2.7),on=step(.80,h)*S.x;float pw=fwidth(bd);c=mix(c,c*(h2>.45?vec3(.62):vec3(1.32,1.30,1.25)),on*smoothstep(pw,-pw,bd)*.85);c*=1.-on*.55*smoothstep(.05+pw,.0,abs(bd))*smoothstep(26.,7.,vz); // patched where pipes were laid
            float k=floor(vR.z/23.)*23.+11.5,kh=hs(vec2(k,3.)),r=length(vec2(vR.z-k,vR.y-(kh-.5)*3.));if(kh>.42&&S.z<.5){float rw=fwidth(r),lid=smoothstep(.33+rw,.33-rw,r),rim=smoothstep(.055,.03,abs(r-.36));vec2 l=vec2(vR.z-k,vR.y-(kh-.5)*3.);float pat=.7+.6*smoothstep(.3,.5,abs(fract(l.x*9.)-.5))*smoothstep(.3,.5,abs(fract(l.y*9.)-.5));c=mix(c,vec3(.105,.098,.088)*pat,lid);c=mix(c,vec3(.20,.19,.17),rim*.8);rgh=mix(rgh,.45,lid*.8);bmp*=1.-lid;} // manholes
            for(int i=0;i<3;i++){float z0=i==0?${zebra[0]}:i==1?${zebra[1]}:${zebra[2]},u=abs(vR.z-z0);if(u<1.7){float st=smoothstep(.02,.0,abs(fract(vR.y*.95)-.5)-.25),wr=smoothstep(.34,.60,a3.r*.6+a2.b*.5);c=mix(c,vec3(.60,.585,.54),st*smoothstep(1.62,1.54,u)*wr*(1.-S.z)*.9);}} // crossings by the schools
            float top2=mix(.92,.48+N.w*.95,smoothstep(24.,5.,vz)),ru=clamp(rb.r*(.62+.80*grain)*mix(top2,1.,rb.r*.7),0.,1.)*(1.-S.z),sk=clamp(rb.g*(.55+1.*grain)*mix(top2,1.,.4),0.,1.)*(1.-S.z);c*=1.-.18*rb.b*(1.-S.z);c=mix(c,vec3(.0165,.0160,.0168),clamp(.88*ru+.80*sk*(1.-ru),0.,.95));rgh=mix(rgh,1.,.9*max(ru,sk));bmp*=1.-.45*ru; // rubber: on the high stones first, and streaky along the lap
            float oil=smoothstep(.70,.80,a2.b*.6+a3.g*.42);c*=1.-.30*oil*(1.-S.z)*(1.-run*.5); }
          c=mix(c,vec3(.52,.405,.262)*(.72+.5*a3.r),film*.42*(1.-S.z)*(.55+.6*N.w));rgh=mix(rgh,.95,film*.5);
          if(lane&&vK.z>.04){float gz=S.z*smoothstep(.04,.5,vK.z);c=mix(c,(c*1.18+.035)*vec3(1.10,1.,.84),gz);float sw=smoothstep(.45,.75,a2.g*.6+a3.r*.4)*(1.-run*.7);c=mix(c,c*vec3(1.16,1.10,.98),sw*gz);}if(S.z>.02){c*=mix(vec3(1.),mix(vec3(.80,.80,.80),vec3(1.06,1.02,.96),a1.g),S.z);if(lane){float rt=clamp(rb.b*(.6+.7*grain),0.,1.),dig=clamp(rb.r*(.6+.7*grain)+rb.g*.5,0.,1.);c*=1.-(.18*rt+.36*dig)*S.z; /* packed by the tyres, and dug where they scrabble */}else{float gr=smoothstep(.62,.80,a1.g*.55+a2.r*.5);c=mix(c,vec3(.105,.115,.045)*(.6+.8*a3.g),gr*.55*S.z);}}
          diffuseColor.rgb=c; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(rgh,.3,1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n#ifdef FINE\n{ vec2 b=mat2(${cs},-${sn},${sn},${cs})*bmp;normal=normalize(normal+(viewMatrix*vec4(b.x,0.,b.y,0.)).xyz*.95); }\n#endif`);
    });
    // the road itself, out to behind the walls; past those it dips under the ground
    const E = [-2.0, -1.0, -0.7, -0.35, 0, 0.6, 0.95, 1.6, 2.3, 2.9], F = (a, k) => new THREE.Float32BufferAttribute(a, k), SEG = 120, U = 9, col = []; for (let i = E.length - 1; i >= 0; i--) col.push([-1, E[i]]); for (let j = 1; j < U; j++) col.push([0, j / U]); for (const e of E) col.push([1, e]);
    this.road = []; for (let c = 0; c < Math.ceil(n / SEG); c++) { const P = [], R = [], KK = [], I = [], a = c * SEG, b = Math.min(n, a + SEG), row = col.length; let rows = 0;
      for (let i = a; i <= b; i++) { const k = i % n, w = t.w[k], inner = w - 2; for (const [s, v] of col) { const d = s === 0 ? lerp(-inner, inner, v) : s * (w + v), e = Math.abs(d) - w, x = t.px[k] + t.tz[k] * d, z = t.pz[k] - t.tx[k] * d, dip = 0.5 * smooth(2.25, 2.9, e); P.push(x, t.baseHeight(k, 0, clamp(d, -w - 1.2, w + 1.2)) + t.bumps(x, z, k) * smooth(0.6, 0, e) - dip, z); R.push(e, d, i * t.ds, d - t.line[k]); KK.push(K.asphalt[k], K.paver[k], K.grit[k]); } if (rows) { const o = (rows - 1) * row; for (let j = 0; j < row - 1; j++) I.push(o + j, o + j + 1, o + row + j, o + j + 1, o + row + j + 1, o + row + j); } rows++; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', F(P, 3)); g.setAttribute('aR', F(R, 4)); g.setAttribute('aK', F(KK, 3)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(row >> 1) < 0) { for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } g.setIndex(I); g.computeVertexNormals(); } g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.matrixAutoUpdate = false; this.road.push(this.add(o)); }
    // the ground around it: fine squares along the lap, coarser ones further away
    const b = t.bounds, S = 40, gx0 = Math.floor((b.minX - FAR) / S), gx1 = Math.ceil((b.maxX + FAR) / S), gz0 = Math.floor((b.minZ - FAR) / S), gz1 = Math.ceil((b.maxZ + FAR) / S); this.land2 = [];
    const y = (x, z) => { const q = this.near(x, z); return q.e < 2.6 ? q.h - 0.35 * smooth(2.6, 1.6, q.e) - 0.25 * smooth(1.0, -1, q.e) : this.outside(x, z, q) + (vnoise(x * 0.5, z * 0.5) - 0.5) * 0.05 * smooth(3, 7, q.e); }, bins = new Map();
    for (let gz = gz0; gz < gz1; gz++) for (let gx = gx0; gx < gx1; gx++) { const cx = (gx + 0.5) * S, cz = (gz + 0.5) * S, D = this.near(cx, cz).e, N = D < 42 ? (Q.fine ? 16 : 13) : D < 90 ? 7 : 3, key = D < 42 ? `${gx >> 1},${gz >> 1}` : D < 90 ? `m${gx >> 2},${gz >> 2}` : `f${gx >> 3},${gz >> 3}`; if (!bins.has(key)) bins.set(key, { P: [], I: [] }); const B = bins.get(key), o = B.P.length / 3, W = N + 3, st = S / N;
      for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) { const u = clamp(i, 0, N), v = clamp(j, 0, N), x = gx * S + u * st, z = gz * S + v * st; B.P.push(x, y(x, z) - (u !== i || v !== j ? SKIRT : 0), z); if (i <= N && j <= N) { const a = o + (j + 1) * W + i + 1; B.I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } } }
    for (const B of bins.values()) { const N = B.P.length / 3, g = new THREE.BufferGeometry(), nor = new Float32Array(N * 3); g.setAttribute('position', F(B.P, 3)); g.setIndex(B.I); for (let i = 0; i < N; i++) { const x = B.P[i * 3], z = B.P[i * 3 + 2], a = this.fallX(x, z), l = Math.hypot(a[0], 1, a[1]); nor[i * 3] = -a[0] / l; nor[i * 3 + 1] = 1 / l; nor[i * 3 + 2] = -a[1] / l; } g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); const R = new Float32Array(N * 4); for (let i = 0; i < N; i++) R[i * 4] = 99; g.setAttribute('aR', new THREE.BufferAttribute(R, 4)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.matrixAutoUpdate = false; this.land2.push(this.add(o)); }
    this.#horizon();
  }
  fallX(x, z) { const q = this.near(x, z), h = 1.5; if (q.e > 70) return [(this.lie(x + 6, z) - this.lie(x - 6, z)) / 12, (this.lie(x, z + 6) - this.lie(x, z - 6)) / 12]; if (q.e < 2) return [0, 0]; return [(this.outside(x + h, z) - this.outside(x - h, z)) / (2 * h), (this.outside(x, z + h) - this.outside(x, z - h)) / (2 * h)]; }
  // fields and orchards to the north and east, more houses to the south and west, the sea three kilometres to the west
  #horizon() {
    const R = 5000, m = this.lightUp(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.3 }), (s) => { s.uniforms.nT = { value: this.noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;uniform sampler2D nT;float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p=vP.xz,q=mat2(.79,.61,-.61,.79)*p;vec3 a=texture2D(nT,p*.0011).rgb,b=texture2D(nT,p*.012).rgb;vec2 id=floor(q/vec2(74.,118.));float h=hs(id);vec3 c=mix(vec3(.36,.29,.19),vec3(.42,.35,.24),b.r);c=mix(c,vec3(.115,.135,.055)*(.7+.7*b.g),step(.42,h)*.85);c=mix(c,vec3(.55,.56,.54),step(.90,h)*.7);
        float sea=smoothstep(-3050.,-3150.,p.x+(a.r-.5)*260.);c=mix(c,vec3(.62,.54,.40),smoothstep(-2900.,-3050.,p.x+(a.r-.5)*260.));c=mix(c,vec3(.035,.12,.17),sea);diffuseColor.rgb=c; }`); });
    const P = [], I = [], A = 72, B = [400, 520, 760, 1200, 2200, 3600, R], b = this.track.bounds; B.forEach((r, j) => { for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2, x = b.cx + Math.cos(a) * r * 1.32, z = b.cz + Math.sin(a) * r * 1.2; P.push(x, this.lie(x, z) - (j ? 0.6 + 2.5 * smooth(400, 3000, r) : 1.5), z); if (j) { const k = (i + 1) % A, u = (j - 1) * A, v = j * A; I.push(u + i, u + k, v + i, u + k, v + k, v + i); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; this.add(o);
  }

  // ---------- start line, its gantry and lamps
  #start() {
    const t = this.track, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), alu = this.lightUp(new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.42, metalness: 0.7, envMapIntensity: this.L.env })), dark = this.lightUp(new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.7 }));
    const p = t.pointAt(2.5, 0), g = new THREE.Group(), W = t.w[0] + 1.55, parts = []; for (const s of [-1, 1]) { for (const [a, b] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) parts.push(box(0.07, 6.6, 0.07, s * W + a, 3.3, b)); for (let y = 0.4; y < 6.4; y += 0.6) parts.push(box(0.6, 0.045, 0.045, s * W, y, -0.3), box(0.6, 0.045, 0.045, s * W, y, 0.3), box(0.045, 0.045, 0.6, s * W - .3, y + .3, 0), box(0.045, 0.045, 0.6, s * W + .3, y + .3, 0)); } parts.push(box(W * 2, 0.09, 0.09, 0, 6.5, -0.3), box(W * 2, 0.09, 0.09, 0, 6.5, 0.3), box(W * 2, 0.09, 0.09, 0, 5.1, 0.3), box(W * 2, 0.09, 0.09, 0, 5.1, -0.3));
    const f = new THREE.Mesh(mergeGeometries(parts), alu); f.castShadow = true; g.add(f); const gt = TX.gantryTexture(t.def.name), gm = this.lightUp(new THREE.MeshStandardMaterial({ map: gt, roughness: 0.6 })); for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 0.8, 1.36), gm); q.position.set(0, 5.8, s * 0.36); if (s < 0) q.rotation.y = Math.PI; q.castShadow = true; g.add(q); }
    this.startLamps = []; const hs = new THREE.Mesh(box(2.9, 0.62, 0.2, 0, 4.62, -0.35), dark); g.add(hs); for (let i = 0; i < 5; i++) { const m = new THREE.MeshStandardMaterial({ color: '#1a0504', emissive: '#ff2a10', emissiveIntensity: 0, roughness: 0.4 }), l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20).rotateX(Math.PI / 2), m); l.position.set(-1.12 + i * 0.56, 4.62, -0.47); g.add(l); this.startLamps.push(m); }
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.add(g); for (const s of [-1, 1]) { const q = t.pointAt(2.5, s * W); this.block(q.x, q.z, 0.45, q.y + 6.6); }
    const ck = TX.canvas(256, 64), q = ck.getContext('2d'), r = TX.rng(3); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { q.fillStyle = (i + j) % 2 ? '#1b1b1c' : '#ece9e0'; q.fillRect(i * 8, j * 16, 8, 16); } for (let i = 0; i < 900; i++) { q.globalCompositeOperation = 'destination-out'; q.globalAlpha = r() * 0.6; q.fillRect(r() * 256, r() * 64, 1 + r() * 2.4, 1 + r() * 2.4); }
    const mat = this.lightUp(new THREE.MeshStandardMaterial({ map: TX.tex(ck), roughness: 0.75, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), lay = (s0, d0, w, l) => { const a = new THREE.PlaneGeometry(w, l, Math.max(2, Math.round(w * 2)), 2).rotateX(-Math.PI / 2), v = a.attributes.position, b = t.pointAt(s0, d0), sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); for (let i = 0; i < v.count; i++) { const lx = v.getX(i), lz = v.getZ(i), x = b.x + sy * lz + cy * lx, z = b.z + cy * lz - sy * lx; v.setXYZ(i, x, t.height(x, z, -1) + 0.010, z); } return a; };
    const lp = new THREE.Mesh(lay(0, 0, t.w[0] * 2, 1.3), mat); lp.receiveShadow = true; this.add(lp);
  }
  lights(n, green) { this.startLamps?.forEach((m, i) => { m.emissive.set(green ? '#12e05a' : '#ff2a10'); m.emissiveIntensity = green || i < n ? 6 : 0; }); }
  // the walls are concrete, so there is nothing to redraw when a car hits one; the game still asks
  wallShape() { return (this.bank0 ||= new SnowBank(this.track)).shape; }
  #banks() { const f = this.bank0 ||= new SnowBank(this.track), g = new THREE.Group(); this.banks = { group: g, b: f, show: (b) => { this.banks.b = b || f; }, update: () => { this.camp.walls?.(this.banks.b); }, setPaint() {} }; this.add(g); }

  update(t, cam, hpx) {
    if (this.at) { const [x, y, z] = this.at, o = this.open(x, z), G = this.og, i = clamp((x - this.x0) / 2 | 0, 0, G.w - 1), j = clamp((z - this.z0) / 2 | 0, 0, G.h - 1), b = G.d[(j * G.w + i) * 4 + 2] / 255, B = this.lgB.value, k = 0.35 * b, L = this.lit; for (const [n, v] of [['x', o], ['r', B.r * k], ['g', B.g * k], ['b', B.b * k]]) L[n] += (v - L[n]) * 0.12; OPEN.x = lerp(0.25, 1, L.x); Object.assign(LAMP, { x: L.r, y: L.g, z: L.b }); void y; }
    this.sky.position.copy(cam.position); FOG.A.x = cam.position.y - (this.gy ?? 0); FOG.A.w = t; FOG.D.x = cam.position.x; FOG.D.y = cam.position.z; for (const f of this.anim) f(t, cam, hpx);
  }
  dispose() {
    if (this.gone) return; this.gone = true; OPEN.x = 1; this.shade?.dispose(); this.camp?.dispose?.(); this.lgT.value?.dispose(); this.plans?.dispose(); this.rubber?.dispose(); this.group.traverse((o) => { o.geometry?.dispose(); const m = o.material; for (const q of Array.isArray(m) ? m : m ? [m] : []) { for (const k in q) if (q[k]?.isTexture && !q[k].userData.keep) q[k].dispose(); q.dispose(); } if (o.isInstancedMesh) o.dispose(); }); this.noise?.dispose(); this.envRT?.dispose(); this.carRT?.dispose(); this.sunLight?.shadow?.map?.dispose(); if (--ALIVE === 0) { dropSurfaces(); dropSheets(); dropLeaves(); } // some 150 MB that no other track needs
  }
}
