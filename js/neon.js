// The world of Canal Néon: a city some decades from now, at night, in steady rain. Streets at one level, a concrete river cut six and a half metres into them, and a lap that drives through both.
// It answers the same questions as Street in street.js and takes over what it can from there. This file holds the light, the wet ground, the river and the walls along the lap;
// neon-city.js builds the houses and signs, neon-life.js the rain, the crowd and whatever else moves, neon-tex.js paints the signs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { FOG, RIM, LAMP, OPEN } from './render.js';
import { LOOKS } from './world.js';
import { Street } from './street.js';
import { SnowBank, FACE } from './snowbank.js';
import { groundSet, GROUND_SIZE } from './surfaces.js';
import { river, lie, RIVER, BED, TOP, FLOOR, stream } from './neon-map.js';
import { City } from './neon-city.js';
import { letters, dropNeon } from './neon-tex.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
LOOKS.neon = { ...LOOKS.night, zenith: '#0a0d1c', mid: '#231a3a', horizon: '#6a3550', ground: '#15121c', sunCol: '#a9b8ff', sunI: 0.42, hemiSky: '#4a4f86', hemiGround: '#5a3350', hemiI: 0.42,
  fog: '#282040', fogD: 0.0044, env: 0.62, exposure: 1.10, stars: 1, spray: '#aab4cc', sprayDark: '#4a4c66', bloom: 0.52, bloomAt: 1.15, shaft: 0.25, cone: 2.4, rim: 0.10, lamps: 1, halo: 0, mist: 0.0052, fall: 0.12, glow: 0.02, soft: 0.055 };
export const PAVE = 4.95; // from the edge of the road to the houses
const CUT = 1.52, CELL = 2;   // where the side of a cutting stands; size of the glow map's cells
let MATS = 0, ALIVE = 0;

// The light of all the signs, lamps and shop windows, added up once on a map of the town: colour, and in alpha the height of the ground. Everything that stands near the ground reads it.
export const GLOW = `uniform sampler2D gwT;uniform vec4 gwA;uniform float gwK;vec4 glowAt(vec2 p){return texture2D(gwT,(p-gwA.xy)*gwA.zw);}
  vec3 glowOn(vec3 w,vec3 n){vec4 g=glowAt(w.xz+n.xz*2.4);float h=max(w.y-g.a-2.,0.);return g.rgb*gwK*exp(-h*.075)*(.78+.22*n.y);}`;

const SKY = `varying vec3 d;uniform vec3 zen,mid,hor,gnd,haze;uniform float t;uniform sampler2D nT;
  void main(){vec3 v=normalize(d);float h=v.y;vec3 c=mix(hor,mid,smoothstep(-.02,.24,h));c=mix(c,zen,smoothstep(.18,.8,h));
    float az=atan(v.x,v.z);c*=.78+.34*sin(az*2.+.7)+.16*sin(az*5.+2.);c+=vec3(.0,.055,.07)*smoothstep(.1,.9,sin(az-1.2))*smoothstep(.5,.0,h);
    if(h>.015){vec2 u=v.xz/(h+.20);float a=texture2D(nT,u*.040+t*.0011).r,b=texture2D(nT,u*.13+a*.20-t*.0016).g,e=texture2D(nT,u*.37+b*.1).r,k=smoothstep(.30,.80,a*.55+b*.38+e*.14);c=mix(c*.72,c*1.45+hor*.10,k*smoothstep(.015,.2,h));} // low cloud, lit from below
    c=mix(c,haze*(1.12+.25*smoothstep(.0,.3,h))+hor*.10,smoothstep(.62,.16,h)*.86); // never darker than the towers that fade into it
    c=mix(c,gnd,smoothstep(.0,-.10,h));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class Neon extends Street {
  constructor(track, renderer, Q) {
    super(track, renderer, Q); ALIVE++; const b = track.bounds, E = 96; this.x0 = Math.floor(b.minX - E); this.z0 = Math.floor(b.minZ - E); this.nx = Math.ceil(b.maxX + E) - this.x0; this.nz = Math.ceil(b.maxZ + E) - this.z0;
    this.far = 2600; this.raining = 1; this.wash = new THREE.Color(0.5, 0.5, 0.6); this.lights3 = []; this.small = []; this.unseen = []; this.gwT = { value: null }; this.gwA = { value: new THREE.Vector4() }; this.gwK = { value: 1 }; this.uT = { value: 0 }; this.bridge = new Uint8Array(track.n); const o = {};
    for (let i = 0; i < track.n; i++) this.bridge[i] = track.py[i] > -0.3 && Math.abs(river(track.px[i], track.pz[i], o).v) < TOP + 1.5 ? 1 : 0;
    this.tops = new Float32Array(this.nx * this.nz).fill(-1e3); const q = {}; for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5, y = lie(river(x, z, q).v); if (y > FLOOR + 0.2) this.tops[j * this.nx + i] = y - 0.3; } // the ground hides things as well, seen from down in the river
    for (let i = 0; i < track.n; i++) if (!this.bridge[i]) for (let d = -track.w[i] - 1; d <= track.w[i] + 1; d += 0.5) { const x = Math.floor(track.px[i] + track.tz[i] * d) - this.x0, z = Math.floor(track.pz[i] - track.tx[i] * d) - this.z0; if (x >= 0 && z >= 0 && x < this.nx && z < this.nz) this.tops[z * this.nx + x] = -1e3; }
  }
  load() { return letters(); }
  *build() {
    const c = this.camp = new City(this); this.city = c; yield 'Sky'; this.#sky(); yield 'Streets'; c.plan(); yield 'Light of the signs'; this.#bake(); yield 'Wet ground'; this.#ground(); this.#walls(); yield* c.build(); yield 'Start line'; this.#start(); this.#banks(); this.group.updateMatrixWorld(true);
  }
  // ---------- questions
  lie(x, z) { return lie(river(x, z, this.rv ||= {}).v); }
  shore() { return 99; } dry() { return true; }
  outside(x, z, q) { q = q && q.h !== undefined ? q : this.near(x, z); return q.e < CUT || (this.bridge?.[q.i] && q.e < 3.4) ? q.h : this.lie(x, z); }
  // what is in the way of a building or a lamp post: the lap, the river
  grime() { return 0.02; }
  get mud() { return [0.05, 0.05, 0.06]; }
  icePlane(i, out) { const t = this.track, h = t.py[i], a = t.py[t.ix(i + 26)]; out.off = Math.abs(h - a) > 0.5 && Math.abs(h) > 0.4 && Math.abs(h - FLOOR) > 0.4; out.n.set(0, 1, 0); out.p.set(t.px[i], Math.abs(a - h) > 0.5 ? h : a, t.pz[i]); } // streets and river bed are level: one mirror does for all that is in sight
  get pondMesh() { return this.rainPts; }
  echo(p) { const h = this.gy ?? 0; return 0.34 * clamp((-h - 1) / 4, 0, 1) + 0.10; } // the river throws the sound back
  open() { return 1; }

  // ---------- light
  // a light at x y z: colour, strength (candela, roughly), and the way it faces if it does not shine all round
  shine(x, y, z, col, k, nx = 0, nz = 0) { this.lights3.push([x, y, z, typeof col === 'string' ? new THREE.Color(col) : col, k, nx, nz]); }
  #bake() {
    const w = Math.ceil(this.nx / CELL), h = Math.ceil(this.nz / CELL), F = new Float32Array(w * h * 4), q = {}; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = this.x0 + (i + 0.5) * CELL, z = this.z0 + (j + 0.5) * CELL, e = this.near(x, z); F[(j * w + i) * 4 + 3] = e.e < CUT ? e.h : lie(river(x, z, q).v); }
    for (const [x, y, z, c, k, nx, nz] of this.lights3) { const R = Math.min(46, 9 + Math.sqrt(k) * 3.4), i0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), i1 = Math.min(w - 1, Math.ceil((x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), j1 = Math.min(h - 1, Math.ceil((z + R - this.z0) / CELL)), way = nx * nx + nz * nz > 0.1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = (j * w + i) * 4, dx = this.x0 + (i + 0.5) * CELL - x, dz = this.z0 + (j + 0.5) * CELL - z, dy = Math.max(0.6, y - F[o + 3]), d2 = dx * dx + dz * dz + dy * dy, r = Math.sqrt(dx * dx + dz * dz); if (r > R) continue; const f = way ? clamp(0.30 + 0.85 * (dx * nx + dz * nz) / Math.max(r, 1), 0.02, 1) : 1, E = k * f / (d2 + 3) * (0.35 + 0.65 * dy / Math.sqrt(d2)) * smooth(R, R * 0.6, r); F[o] += c.r * E; F[o + 1] += c.g * E; F[o + 2] += c.b * E; } }
    const H = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) H[i] = THREE.DataUtils.toHalfFloat(clamp(F[i], -100, 100)); const T = new THREE.DataTexture(H, w, h, THREE.RGBAFormat, THREE.HalfFloatType); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true; this.gwT.value = T; this.gwA.value.set(this.x0, this.z0, 1 / (w * CELL), 1 / (h * CELL)); this.gw = { F, w, h };
  }
  glowAt(x, z, o = [0, 0, 0]) { const G = this.gw; o[0] = o[1] = o[2] = 0; if (!G) return o; const u = clamp((x - this.x0) / CELL - 0.5, 0, G.w - 1.01), v = clamp((z - this.z0) / CELL - 0.5, 0, G.h - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j; for (let k = 0; k < 3; k++) { const a = (j * G.w + i) * 4 + k, b = a + G.w * 4; o[k] = lerp(lerp(G.F[a], G.F[a + 4], f), lerp(G.F[b], G.F[b + 4], f), g); } return o; }
  lampAt(x, y, z, o) { this.glowAt(x, z, o); return o; }
  // give a material the light of the signs; more(shader): whatever else it wants to change
  lightUp(m, more) {
    const id = `neon${++MATS}`; m.customProgramCacheKey = () => id;
    m.onBeforeCompile = (s) => {
      s.uniforms.gwT = this.gwT; s.uniforms.gwA = this.gwA; s.uniforms.gwK = this.gwK; s.uniforms.uT = this.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gW,gM;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);vec3 n=objectNormal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;n=mat3(instanceMatrix)*n;\n#endif\ngW=(modelMatrix*q).xyz;gM=mat3(modelMatrix)*n; }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gW,gM;uniform float uT;' + GLOW).replace('#include <map_fragment>', '#include <map_fragment>\nvec3 gN=normalize(gM+vec3(0.,1e-5,0.));\n#ifdef DOUBLE_SIDED\nif(!gl_FrontFacing)gN=-gN;\n#endif').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#ifndef OWNGLOW\nreflectedLight.directDiffuse+=glowOn(gW,gN)*diffuseColor.rgb*.318;\n#endif'); more?.(s);
    }; return m;
  }
  #dome() { const L = this.L, c = (v) => ({ value: new THREE.Color(v) }), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { zen: c(L.zenith), mid: c(L.mid), hor: c(L.horizon), gnd: c(L.ground), haze: c(L.fog), t: { value: 0 }, nT: { value: this.noise } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY }), o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.frustumCulled = false; o.renderOrder = -10; o.scale.setScalar(100); return o; }
  #sky() {
    const L = this.L, S = this.sun, Q = this.Q; this.sky = this.add(this.#dome()); this.anim.push((t) => { this.sky.material.uniforms.t.value = t; this.uT.value = t; }); this.fog = new THREE.FogExp2(L.fog, L.fogD); const sc = new THREE.Color(L.sunCol);
    Object.assign(FOG.A, { x: 0, y: L.mist, z: 0.05, w: 0 }); Object.assign(FOG.B, { x: S.x, y: S.y, z: S.z, w: L.glow }); Object.assign(FOG.C, { x: sc.r, y: sc.g, z: sc.b }); FOG.E.x = 0; Object.assign(RIM, { x: 0.10, y: 0.12, z: 0.2 }); Object.assign(LAMP, { x: 0, y: 0, z: 0 }); OPEN.x = 1;
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene(), s = this.#dome(); es.add(s); this.envRT = pm.fromScene(es, 0.012, 0.1, 200); this.env = this.carEnv = this.envRT.texture; pm.dispose(); s.geometry.dispose(); s.material.dispose();
    this.hemi = this.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI)); const d = this.sunLight = new THREE.DirectionalLight(L.sunCol, L.sunI); d.castShadow = Q.shadow > 0; d.position.copy(S).multiplyScalar(150);
    if (d.castShadow) { d.shadow.mapSize.set(Q.shadow, Q.shadow); const p = Q.shadowSpan * 0.7, c = d.shadow.camera; c.left = c.bottom = -p; c.right = c.top = p; c.near = 60; c.far = 260; d.shadow.bias = -0.0003; d.shadow.normalBias = 0.04; d.shadow.radius = Q.soft ? (c.far - c.near) * L.soft / (2 * p) : 3; } this.add(d, d.target);
  }

  // ---------- the ground: streets, pavements, the sides of the cuttings and the river, one wet material
  // aR: metres past the edge of the lap, across it, along it, and from the driven line. aK: what it is made of (asphalt of the lap, flags, concrete, other streets), and how deep the water stands
  #ground() {
    const t = this.track, n = t.n, Q = this.Q, q = {}, o = {}, F = (a, k) => new THREE.Float32BufferAttribute(a, k), m = this.mGround = this.#wet();
    const make = (P, R, K, I) => { if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', F(P, 3)); g.setAttribute('aR', F(R, 4)); g.setAttribute('aK', F(K, 2)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); const a = new THREE.Mesh(g, m); a.receiveShadow = true; a.matrixAutoUpdate = false; this.add(a); return a; };
    // the lap
    const SEG = 120, U = 12, EV = [CUT, 1.0, 0.5, 0.15, -0.5], col = []; for (const e of EV) col.push([-1, e]); for (let j = 1; j < U; j++) col.push([0, j / U]); for (const e of [...EV].reverse()) col.push([1, e]);
    for (let c = 0; c < Math.ceil(n / SEG); c++) { const P = [], R = [], K = [], I = [], a = c * SEG, b = Math.min(n, a + SEG), row = col.length; let rows = 0;
      for (let i = a; i <= b; i++) { const k = i % n, w = t.w[k]; for (const [s, v] of col) { const d = s === 0 ? lerp(-w + 0.5, w - 0.5, v) : s * (w + v), e = Math.abs(d) - w, x = t.px[k] + t.tz[k] * d, z = t.pz[k] - t.tx[k] * d; P.push(x, t.baseHeight(k, 0, clamp(d, -w - 1.2, w + 1.2)), z); R.push(e, d, i * t.ds, d - t.line[k]); K.push(t.weight.basin[k] > 0.5 ? 2 : 0, t.film(x, z, { i: k }) * smooth(1.2, 0.2, e)); } if (rows) { const u = (rows - 1) * row; for (let j = 0; j < row - 1; j++) I.push(u + j, u + row + j, u + j + 1, u + j + 1, u + row + j, u + row + j + 1); } rows++; } make(P, R, K, this.#up(P, I)); }
    // both sides of it: the side of the cutting, up to the town or down to the bed, then a strip of paving laid over the edge
    for (const s of [-1, 1]) for (let c = 0; c < Math.ceil(n / SEG); c++) { const P = [], R = [], K = [], I = [], W = { P: [], R: [], K: [], I: [] }, a = c * SEG, b = Math.min(n, a + SEG); let rows = 0;
      for (let i = a; i <= b; i++) { const k = i % n, w = t.w[k], deck = this.bridge[k], at = (e) => [t.px[k] + t.tz[k] * s * (w + e), t.pz[k] - t.tx[k] * s * (w + e)], h = (x, z) => (deck ? 0 : lie(river(x, z, o).v)), E = deck ? [CUT, 2, 2.5, 3, 3.4] : [CUT, 2.4, 3.3, 4.2, PAVE + 0.35], yr = t.baseHeight(k, 0, s * (w + 1.2)); E.forEach((e, j) => { const [x, z] = at(e), y = h(x, z) + 0.035 + (j === 0 && Math.abs(yr) < 0.3 ? -0.03 : 0); P.push(x, y, z); R.push(9, 0, i * t.ds, 0); K.push(!deck && y < -0.2 ? 2 : 1, 0); }); const [x, z] = at(CUT), y1 = h(x, z) + 0.035; W.P.push(x, Math.min(yr, y1) - 0.06, z, x, Math.max(yr, y1), z); W.R.push(9, 0, i * t.ds, 0, 9, 0, i * t.ds, 0); W.K.push(2, 0, 2, 0);
        if (rows) { const u = (rows - 1) * 5; for (let j = 0; j < 4; j++) I.push(u + j, u + 5 + j, u + j + 1, u + j + 1, u + 5 + j, u + 6 + j); const v = (rows - 1) * 2, over = y1 > yr ? 1 : -1; if (over * s > 0) W.I.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); else W.I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } rows++; }
      make(P, R, K, this.#up(P, I)); make(W.P, W.R, W.K, W.I); }
    // the river, from one end of the map to the other
    const rows = [-TOP - 3.2, -TOP, -23, -19.5, -BED]; for (let v = -BED + 2; v < BED; v += 2) rows.push(v); rows.push(BED, 19.5, 23, TOP, TOP + 3.2); const A = RIVER.length, LONG = 60; const cut = (x, z) => { const e = this.near(x, z); return e.e < CUT + 0.1 && !this.bridge[e.i]; };
    for (let c = 0; c < Math.ceil((A - 1) / LONG); c++) { const P = [], R = [], K = [], I = [], C = [], a = c * LONG, b = Math.min(A - 1, a + LONG), row = rows.length; for (let i = a; i <= b; i++) { const p = RIVER[i]; for (const v of rows) { const x = p[0] + p[3] * v, z = p[1] - p[2] * v; P.push(x, lie(v) + (Math.abs(v) > TOP + 1 ? 0.02 : Math.abs(v) === TOP ? 0.02 : 0), z); R.push(9, v, i * 2, 0); K.push(Math.abs(v) >= TOP ? 1 : 2, stream(x, z)); C.push(cut(x, z)); } }
      for (let i = 0; i < b - a; i++) for (let j = 0; j < row - 1; j++) { const u = i * row + j; if (C[u] || C[u + 1] || C[u + row] || C[u + row + 1]) continue; I.push(u, u + row, u + 1, u + 1, u + row, u + row + 1); } make(P, R, K, this.#up(P, I)); }
    // the rest of the town: level ground in long strips, left out where the river and the cuttings are
    { const P = [], R = [], K = [], I = [], st = 2, X0 = this.x0 - 500, X1 = this.x0 + this.nx + 500, hole = (x, z) => { if (Math.abs(river(x, z, o).v) < TOP + 0.6) return true; if (x < this.x0 || x > this.x0 + this.nx || z < this.z0 || z > this.z0 + this.nz) return false; const e = this.near(x, z); return e.e < CUT + 0.2 && Math.abs(t.py[e.i]) > 0.02; }, strip = (x0, x1, z0, z1) => { const u = P.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { P.push(x, -0.012, z); R.push(99, 0, 0, 0); K.push(3, 0); } I.push(u, u + 2, u + 1, u, u + 3, u + 2); };
      for (let z = this.z0; z < this.z0 + this.nz; z += st) { let from = X0, was = null; const H = []; for (let x = this.x0; x <= this.x0 + this.nx; x += st) H.push(hole(x, z) || hole(x, z + st)); for (let i = 0; i < H.length - 1; i++) { const x = this.x0 + i * st, h = H[i] || H[i + 1]; if (h && was !== true) { if (x > from) strip(from, x, z, z + st); was = true; } else if (!h && was === true) { from = x; was = false; } } if (was !== true) strip(from, X1, z, z + st); }
      for (const [z0, z1] of [[this.z0 - 500, this.z0], [this.z0 + this.nz, this.z0 + this.nz + 500]]) for (let z = z0; z < z1; z += 10) { let from = X0; for (let x = X0; x < X1; x += 5) { const h = hole(x, z) || hole(x + 5, z) || hole(x, z + 10) || hole(x + 5, z + 10); if (h) { if (from !== null && x > from) strip(from, x, z, z + 10); from = null; } else if (from === null) from = x; } if (from !== null) strip(from, X1, z, z + 10); } make(P, R, K, I); }
  }
  #up(P, I) { let s = 0; for (let k = 0; k < Math.min(I.length, 60); k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3; s += (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]); } if (s < 0) for (let k = 0; k < I.length; k += 3) { const q = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = q; } return I; } // faces upwards
  #wet() {
    const [gC, gN] = groundSet(this.Q.fine ? 1024 : 512), m = new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: this.L.env * (this.Q.post ? 0.34 : 0.14) }); m.defines = { ...m.defines, OWNGLOW: '' }; if (this.Q.post) m.defines.SMOOTHOUT = ''; if (this.Q.fine) m.defines.FINE = ''; if (!this.Q.post) m.defines.PLAIN = '';
    return this.lightUp(m, (s) => {
      Object.assign(s.uniforms, { gdC: { value: gC }, gdN: { value: gN }, nT: { value: this.noise } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;attribute vec2 aK;varying vec4 vR;varying vec2 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vK=aK;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        precision highp sampler2DArray;uniform sampler2DArray gdC,gdN;uniform sampler2D nT;varying vec4 vR;varying vec2 vK;float rgh,pool;vec2 bmp;vec3 lit;
        float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float hi(vec2 i){ivec2 q=ivec2(i);uint h=uint(q.x)*374761393u+uint(q.y)*668265263u;h=(h^(h>>13))*1274126177u;return float(h^(h>>16))/4294967296.;} // the same noise as vnoise() in track.js, so the water stands where the tyres find it
        float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hi(i),hi(i+vec2(1,0)),f.x),mix(hi(i+vec2(0,1)),hi(i+vec2(1,1)),f.x),f.y);}
        vec2 rings(vec2 p,float t){vec2 i=floor(p),o=vec2(0.);for(int k=0;k<4;k++){vec2 c=i+vec2(float(k&1),float(k>>1))-step(fract(p),vec2(.5));float h=hs(c),u=t*(1.1+h*.5)+h*7.,e=fract(u);vec2 g=c+.5+.36*(vec2(hs(c+floor(u)+3.1),hs(c.yx+floor(u)+5.7))*2.-1.)-p;float d=length(g),r=e*.62;o+=g/max(d,.02)*sin((d-r)*44.)*smoothstep(.13,.0,abs(d-r))*(1.-e)*(1.-e);}return o;} // where drops land`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p=gW.xz;float vz=length(vViewPosition),kind=vK.x;bool lane=vR.x<8.;vec3 a1=texture2D(nT,p*.017).rgb,a2=texture2D(nT,p*.093+.37).rgb,a3=texture2D(nT,p*.61).rgb;float up=smoothstep(.55,.9,gN.y),conc=smoothstep(1.4,1.6,kind)*smoothstep(2.6,2.4,kind),flag=smoothstep(.6,.9,kind)*(1.-smoothstep(1.2,1.4,kind));
          vec2 q=up>.5?p:vec2(vR.z,gW.y);float L=flag>.5?1.:0.,g=conc>.5?${(0.61 / GROUND_SIZE[0]).toFixed(4)}:flag>.5?${(1 / GROUND_SIZE[1]).toFixed(4)}:${(1 / GROUND_SIZE[0]).toFixed(4)};vec4 u=texture(gdC,vec3(q*g,L)),N=texture(gdN,vec3(q*g,L));vec3 c=u.rgb*u.rgb;
          c=conc>.5?vec3(.105,.108,.115)*(.62+.9*dot(u.rgb,vec3(.33))):flag>.5?mix(vec3(dot(c,vec3(.33))),c,.25)*vec3(.44,.45,.50):mix(vec3(.030),c,.55)*vec3(.72,.75,.82);c*=.70+.5*a1.b;c*=.55+.45*u.a;bmp=(N.xy*2.-1.)*smoothstep(46.,7.,vz)*(conc>.5?.55:1.);
          // water: a film everywhere, and pools in the hollows
          pool=vK.y;if(kind>.5&&kind<1.5||kind>2.5){float f=vn(p*.10)*.62+vn(p*.29+vec2(7.,0.))*.38;pool=.03*smoothstep(.60,.72,f+(a3.r-.5)*.06);}
          float deep=smoothstep(.0015,.011,pool+(a3.g-.5)*.004)*up,film=(.52+.34*a2.g)*mix(.75,1.,up);
          if(conc>.5){float seam=min(abs(fract(vR.z/6.)-.5),1.);float sw=fwidth(vR.z/6.);seam=smoothstep(.4975-sw,.4975+sw*.5,seam);float s2=abs(fract(vR.y/5.3+.5)-.5),w2=fwidth(vR.y/5.3);seam=max(seam,smoothstep(.005+w2,.004,s2)*step(vR.x,8.5)+smoothstep(.005+w2,.004,s2)*step(8.5,vR.x)*up);c*=1.-.45*seam*smoothstep(90.,40.,vz);c*=.86+.28*hs(floor(vec2(vR.z/6.,vR.y/5.3+.5)));float drip=smoothstep(.42,.75,texture2D(nT,vec2(vR.z*.11,gW.y*.012)).g);c*=mix(1.,.55+.35*(1.-drip),(1.-up)*.9+.12);float tide=smoothstep(.05,.0,abs(gW.y+5.2+(a2.r-.5)*.5)-.25);c=mix(c,c*vec3(.55,.62,.50),tide*(1.-up));}
          if(lane&&kind<1.5){ // paint on the lap: a dashed middle, stop bars, crossings
            float s=vR.z,d=vR.y,fw=fwidth(d)+.002,wr=smoothstep(.25,.55,a3.r*.6+a2.b*.5);float mid=smoothstep(.08+fw,.08-fw,abs(d))*step(fract(s/9.),.45);float zb=mod(s+30.,214.),z=smoothstep(1.8,1.7,abs(zb-20.))*smoothstep(.02,.0,abs(fract(d*.8)-.5)-.26);c=mix(c,vec3(.42,.43,.45),max(mid,z)*wr*.8*step(.5,1.-kind));
            float k=floor(s/27.)*27.+13.,kh=hs(vec2(k,3.)),r=length(vec2(s-k,d-(kh-.5)*4.));if(kh>.45){float rw=fwidth(r),lid=smoothstep(.34+rw,.34-rw,r);c=mix(c,vec3(.05,.052,.058),lid);bmp*=1.-lid;}
            float rub=smoothstep(1.7,.2,abs(vR.w));c*=1.-.16*rub;film*=1.-.10*rub; }
          c*=mix(1.,.62,film);c=mix(c,c*.45+vec3(.004,.006,.008),deep);
          rgh=mix(mix(.52,.22,film),.045,deep);bmp*=mix(.62,.0,deep);
          #ifdef FINE
          if(vz<26.&&up>.5){vec2 r1=rings(p*2.3,uT)+rings(p*3.7+11.,uT*1.1)*.7;bmp+=r1*mix(.05,.24,deep)*smoothstep(26.,9.,vz);}
          #endif
          if(conc>.5&&pool>.004){vec2 fl=vec2(0.);float w1=texture2D(nT,vec2(vR.z*.05-uT*.09,vR.y*.23)).r,w2=texture2D(nT,vec2(vR.z*.13-uT*.17,vR.y*.41+.3)).g;fl=vec2(w1-.5,w2-.5)*.32;bmp+=fl*deep;}
          diffuseColor.rgb=c;
          // the colours of the street: what falls on it, and the long smears of every light ahead that a wet road mirrors
          vec3 V=normalize(cameraPosition-gW),gn=normalize(gN+vec3(bmp.x,0.,bmp.y)*.55);float nv=max(dot(gN,V),.02),fr=.035+.965*pow(clamp(1.-nv,0.,1.),4.5);lit=glowOn(gW,gN)*c*.318;
          vec3 r=reflect(-V,gn);vec2 dir=normalize(r.xz+vec2(1e-4)),j=vec2(-dir.y,dir.x)*(a3.r-.5+bmp.x)*mix(1.,.25,deep);float el=max(r.y,.015)/max(length(r.xz),.05);vec3 sm=vec3(0.);
          for(int i=0;i<5;i++){float d=i==0?3.:i==1?7.:i==2?14.:i==3?26.:44.,h=d*el;sm+=glowAt(gW.xz+dir*d+j*d*.16).rgb*smoothstep(11.,3.,h)*(i==0?.30:.22);}
          sm=max(mix(vec3(dot(sm,vec3(.30,.55,.15))),sm,1.55),0.);sm*=.45+.9*smoothstep(.35,.65,a2.r*.6+a3.g*.4);
          #ifdef PLAIN
          lit=min(lit,vec3(.16))+min(sm*fr*mix(.055,.13,deep)*up,vec3(.15));
          #else
          lit+=sm*fr*mix(.085,.05,deep)*up;
          #endif
          // studs of light along both edges of the lap, set into the road
          if(lane&&kind<2.5){float e=abs(vR.x+.42),w=fwidth(vR.x)+.004,on=step(fract(vR.z/1.6),.5),a=smoothstep(.05+w,.05-w*.2,e)*on;float sg=fract(vR.z/420.);vec3 lc=sg<.33?vec3(.05,.85,1.):sg<.66?vec3(1.,.10,.50):vec3(1.,.55,.08);lit+=lc*(a*1.9*smoothstep(170.,60.,vz)+smoothstep(.7,.0,e)*.018);}
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(rgh,.04,1.);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(gN.y>.5)normal=normalize(normal+(viewMatrix*vec4(bmp.x,0.,bmp.y,0.)).xyz*.8);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lit;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef SMOOTHOUT\ngl_FragColor.a=1.-smoothstep(.5,.9,gN.y)*clamp(1.04-roughnessFactor*1.55,0.,1.); // smoothness, read by the reflection pass\n#endif');
    });
  }

  // ---------- concrete blocks along the lap with a line of light on top, and stacks of tyres where somebody will miss a bend
  #walls() {
    const t = this.track, B = this.wallShape(), R = B.R, nb = Math.floor(R / 4), C = this.city, r = TX.rng(99), o = {}; const SEC = [['#19e3ff', '#ff2f8e'], ['#ff2f8e', '#ffa21f'], ['#ffa21f', '#19e3ff'], ['#9a4dff', '#19e3ff']];
    for (let s = 0; s < 2; s++) for (let m = 0; m < nb; m++) {
      const r0 = m * 4, r1 = m === nb - 1 ? R : r0 + 4, at = (q, e, y) => { const k = s * R + (q % R), i = (q % R) >> 1, w = t.w[i]; return [B.ex[k] + B.nx[k] * e, t.baseHeight(i, q & 1 ? 0.5 : 0, (s ? -1 : 1) * (w + Math.min(e, 1.2))) + y, B.ez[k] + B.nz[k] * e]; }; let core = 9, st = 0; for (let q = r0; q < r1; q++) { core = Math.min(core, B.core[s * R + q]); st = Math.max(st, B.stack[s * R + q]); }
      const S = r0 * t.length / R, col = SEC[Math.floor(S / t.length * 5) % 4][s], v = 0.10 + r() * 0.05, a = (e, y) => { const A = at(r0, e, y), Z = at(r1, e, y); return s ? [Z, A] : [A, Z]; }, e = core, mid = at((r0 + r1) >> 1, e, 0), M = C.kit(mid[0], mid[2], 'prop'), G = C.kit(mid[0], mid[2], 'sign'), p = [a(e, -0.1), a(e, 0.12), a(e + 0.04, 0.84), a(e + 0.10, 0.88), a(e + 0.46, 0.88), a(e + 0.52, -0.1)];
      const stripe = st > 0 || Math.abs(t.k[t.ix(r0 >> 1)]) > 0.018; M.ink(stripe && m & 1 ? [0.42, 0.05, 0.10] : stripe ? [0.40, 0.42, 0.46] : [v, v * 1.03, v * 1.12], 0.42, 0.0); for (let k = 0; k < 5; k++) M.quad(p[k][0], p[k][1], p[k + 1][1], p[k + 1][0]);
      G.ink(col, 3, 2.6, r()); const g = [a(e + 0.035, 0.70), a(e + 0.042, 0.765)].map((q) => q.map((c, j) => { const k = s * R + ((j ^ s ? r1 : r0) % R); return [c[0] - B.nx[k] * 0.012, c[1], c[2] - B.nz[k] * 0.012]; })); G.quad(g[0][0], g[0][1], g[1][1], g[1][0]);
      if (!stripe && m % 9 < 2 && m % 9 >= 0 && r() < 0.9) { G.ink('#ffffff', 5, 0.55, r()); const c = [a(e - 0.006, 0.16), a(e + 0.030, 0.66)], w = (m % 9) / 2; void o; G.quad(c[0][0], c[0][1], c[1][1], c[1][0], this.slab(Math.floor(m / 9) + s * 5, s ? !w : w)); }
      if (st > 0 && core > FACE + 0.1) for (let q = r0; q < r1; q++) { const c = at(q, core - 0.30, 0), k = q % 2; if (k) continue; for (let y = 0; y < 4; y++) C.tyre(c[0] + (r() - 0.5) * 0.03, c[1] + 0.02 + y * 0.205, c[2] + (r() - 0.5) * 0.03, y === 1 ? col : y === 3 ? '#e8ecf2' : '#141417'); }
    }
  }
  slab(i, half) { const c = this.city.long(i % 24), w = (c[2] - c[0]) / 2; return [c[0] + w * (half ? 1 : 0), c[1], c[0] + w * (half ? 2 : 1), c[3]]; } // half of a long sign on each of two blocks
  wallShape() { return (this.bank0 ||= new SnowBank(this.track)).shape; }
  #banks() { const f = this.bank0 ||= new SnowBank(this.track), g = new THREE.Group(); this.banks = { group: g, b: f, show: (b) => { this.banks.b = b || f; }, update: () => {}, setPaint() {} }; this.add(g); }
  // ---------- the start: a gate of light across the boulevard
  #start() {
    const t = this.track, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), p = t.pointAt(2.5, 0), g = new THREE.Group(), W = t.w[0] + 1.9, dark = this.lightUp(new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.35, metalness: 0.4, envMapIntensity: this.L.env }));
    const f = new THREE.Mesh(mergeGeometries([box(0.5, 7.4, 0.7, -W, 3.7, 0), box(0.5, 7.4, 0.7, W, 3.7, 0), box(W * 2 + 0.5, 0.35, 0.7, 0, 7.4, 0), box(W * 2 - 0.4, 0.18, 0.5, 0, 5.1, 0), box(2.9, 0.62, 0.2, 0, 4.62, -0.35)]), dark); f.castShadow = true; g.add(f);
    const c = TX.canvas(1024, 160), q = c.getContext('2d'); q.fillStyle = '#05060a'; q.fillRect(0, 0, 1024, 160); q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `italic 800 128px ${TX.FONT}`; q.fillStyle = '#19e3ff'; q.shadowColor = '#19e3ff'; q.shadowBlur = 26; q.fillText('CANAL NÉON', 400, 84); q.font = '88px "Dela Gothic One", sans-serif'; q.fillStyle = q.shadowColor = '#ff2f8e'; q.fillText('運河', 880, 84); q.shadowBlur = 0; q.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < 160; y += 4) q.fillRect(0, y, 1024, 1.5);
    const gm = new THREE.MeshBasicMaterial({ map: TX.tex(c), color: new THREE.Color(2.3, 2.3, 2.3) }); for (const s of [1, -1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 0.6, 2.05), gm); o.position.set(0, 6.22, s * 0.3); if (s < 0) o.rotation.y = Math.PI; g.add(o); } const tube = new THREE.MeshBasicMaterial({ color: new THREE.Color('#19e3ff').multiplyScalar(3) }); g.add(new THREE.Mesh(mergeGeometries([box(0.07, 7.0, 0.05, -W + 0.28, 3.6, -0.33), box(0.07, 7.0, 0.05, W - 0.28, 3.6, -0.33), box(0.07, 7.0, 0.05, -W + 0.28, 3.6, 0.33), box(0.07, 7.0, 0.05, W - 0.28, 3.6, 0.33)]), tube));
    this.startLamps = []; for (let i = 0; i < 5; i++) { const m = new THREE.MeshStandardMaterial({ color: '#1a0504', emissive: '#ff2a10', emissiveIntensity: 0, roughness: 0.4 }), l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20).rotateX(Math.PI / 2), m); l.position.set(-1.12 + i * 0.56, 4.62, -0.47); g.add(l); this.startLamps.push(m); }
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.add(g); for (const s of [-1, 1]) { const a = t.pointAt(2.5, s * W); this.block(a.x, a.z, 0.5, a.y + 7.5); }
    const ck = TX.canvas(256, 64), k = ck.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { k.fillStyle = (i + j) % 2 ? '#0c0c0e' : '#9fa4ad'; k.fillRect(i * 8, j * 16, 8, 16); } const mat = this.lightUp(new THREE.MeshStandardMaterial({ map: TX.tex(ck), roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), a = new THREE.PlaneGeometry(t.w[0] * 2, 1.3, 12, 1).rotateX(-Math.PI / 2), o = new THREE.Mesh(a, mat), b = t.pointAt(0, 0); o.position.set(b.x, b.y + 0.006, b.z); o.rotation.y = b.yaw; o.receiveShadow = true; this.add(o);
  }

  update(t, cam, hpx) {
    if (this.at) { const o = this.glowAt(this.at[0], this.at[2], this.gl ||= [0, 0, 0]), L = this.lit, k = 0.62; for (const [n, v] of [['r', o[0]], ['g', o[1]], ['b', o[2]]]) L[n] += (v * k - L[n]) * 0.2; Object.assign(LAMP, { x: L.r, y: L.g, z: L.b }); OPEN.x = 0.9; this.wash.setRGB(0.10 + L.r * 0.42, 0.11 + L.g * 0.42, 0.15 + L.b * 0.42); }
    this.sky.position.copy(cam.position); FOG.A.x = cam.position.y - (this.gy ?? 0); FOG.A.w = t; FOG.D.x = cam.position.x; FOG.D.y = cam.position.z; for (const f of this.anim) f(t, cam, hpx); const c = cam.position; for (const o of this.small) { const b = o.geometry.boundingSphere; o.visible = Math.hypot(b.center.x - c.x, b.center.z - c.z) - b.radius < 210; }
  }
  dispose() { if (this.gone) return; super.dispose(); this.gwT.value?.dispose(); Object.assign(RIM, { x: 0, y: 0, z: 0 }); if (--ALIVE === 0) dropNeon(); }
}
