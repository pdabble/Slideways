// The world of an open run: a mountain fourteen kilometres long. Sun and a sea of clouds at the top, a white-out half way, then snowfall, forest, a viaduct and a village.
// It answers the same questions as World in world.js (where is the ground, what is in the way, where is the crowd), so the rest of the game does not need to know which of the two it is in.
import * as THREE from 'three';
import { vnoise, fbm } from './track.js';
import * as TX from './textures.js';
import { FOG, RIM, LAMP } from './render.js';
import { Shade } from './shade.js';
import { LOOKS, snowMat } from './world.js';
import { Slope, smooth, RIM as FOLD } from './slope.js';
import { BankRun } from './bank-run.js';
import { E0, DE, C as BC } from './snowbank.js';
import { Scenery } from './run-scene.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
export const CLOUD = { y: 1338, h: 24, d: 0.011 };  // the layer: height of its middle, half its thickness, density in the middle
// Two kinds of light. The mountain above the clouds, and the valley under them.
const ABOVE = { zenith: '#0f4ea8', mid: '#3f88d8', horizon: '#c6dcf2', sunCol: '#fff0d6', sunI: 4.1, hemiSky: '#bccde6', hemiGround: '#e6edf6', hemiI: 1.45, fogD: 0.000034, env: 0.75, exposure: 0.80, halo: 0.55, glow: 0.30, cloud: [1.00, 1.03, 1.10], cir: 0.55, over: 0 };
const BELOW = { zenith: '#929eab', mid: '#a4afba', horizon: '#b7c0c9', sunCol: '#e9eef6', sunI: 0.85, hemiSky: '#bccad9', hemiGround: '#8b95a1', hemiI: 1.75, fogD: 0.00044, env: 0.75, exposure: 0.74, halo: 0.05, glow: 0.04, cloud: [0.44, 0.49, 0.55], cir: 0, over: 1 };
for (const L of [ABOVE, BELOW]) L.fog = L.horizon;
LOOKS.summit = { ...LOOKS.day, ...ABOVE, clouds: 0, stars: 0, snowTint: '#ffffff', spray: '#ffffff', sprayDark: '#b3cdec', mark: 0.84, bloom: 0.30, bloomAt: 2.6, shaft: 0.5, cone: 0, caustic: 0.34, rim: 0, lamps: 0, mist: 0, soft: 0.030 };

const CHUNK = 160;                             // samples per piece of land: 320 m
const COL = [-0.6, -0.1, 0.25, 0.62, 1.05, 1.7, 3.2, 5.2, 8, 11.5, 16, 22, 30, 40, 53, 70, 92, 120, 155, 200, 260, 335, 430, 540, 660, 790, 930, 1120, 1400];

const SKY = `varying vec3 d;uniform vec3 zen,mid,hor,sunC,sun,ck;uniform vec4 lay;uniform float halo,cir,over,t;uniform sampler2D nT;
  void main(){vec3 v=normalize(d);float h=v.y;vec3 c=mix(hor,mid,smoothstep(0.,.17,h));c=mix(c,zen,smoothstep(.07,.62,h));
    float s=max(dot(v,sun),0.);c+=sunC*halo*(pow(s,5.)*.12+pow(s,40.)*.30+pow(s,420.)*.9);
    if(cir>.01&&h>.01){vec2 u=mat2(.86,.5,-.5,.86)*v.xz/(h+.14);float w=texture2D(nT,u*.05+t*.0004).r,n=texture2D(nT,u*vec2(.055,.26)+w*.22+t*.0008).g,m=texture2D(nT,u*vec2(.21,1.05)+w*.4).r;float k=smoothstep(.44,.80,n*.62+m*.40+(w-.5)*.35)*smoothstep(.015,.20,h)*cir;c=mix(c,mix(vec3(.96,.98,1.04),sunC*1.15,.35+.5*s*s*s),k*.62);} // thin ice clouds, combed by the wind
    if(over>.01&&h>.005){vec2 u=v.xz/(h+.10);float n=texture2D(nT,u*.031+t*.0011).r*.6+texture2D(nT,u*.083-t*.0016).g*.4;c*=1.+over*(n-.48)*.62*smoothstep(.01,.24,h);} // the underside of the clouds
    c+=sunC*smoothstep(.99930,.99968,s)*16.*(1.-over);c=mix(c,hor,smoothstep(.03,-.004,h));
    float a=tanh(clamp(lay.x,-12.,12.)),k=(h>0.?1.-a:1.+a)*lay.y/max(abs(h),.010);c=mix(c,ck,(1.-exp(-k))*lay.z); // inside the layer it takes over
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function skyDome(L, sun, noise) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { zen: { value: col(L.zenith) }, mid: { value: col(L.mid) }, hor: { value: col(L.horizon) }, sunC: { value: col(L.sunCol) }, sun: { value: sun.clone() }, ck: { value: new THREE.Color(...L.cloud) }, lay: { value: new THREE.Vector4(9, 0, 0, 0) }, halo: { value: L.halo }, cir: { value: L.cir }, over: { value: L.over }, t: { value: 0 }, nT: { value: noise } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.scale.setScalar(100); return mesh;
}

export class Descent {
  constructor(track, renderer, Q) {
    this.track = track; this.Q = Q; this.look = track.def.look; this.L = { ...LOOKS[this.look.sky] }; this.land = { dirt: 0.12 }; this.renderer = renderer; this.rand = TX.rng(track.def.seed); this.far = 62000;
    this.group = new THREE.Group(); this.anim = []; this.lamps = []; this.ponds = []; this.keep = []; this.parts = []; this.solid = []; this.near2 = new Map(); this.sun = new V3(...this.look.sun).normalize(); this.slope = new Slope(track); this.noise = TX.noiseTexture(); this.q = {}; this.w = -1;
  }
  *build() {
    this.scenery = new Scenery(this); this.scenery.plan(); yield 'Sky'; this.#sky(); yield 'Peaks'; this.#peaks(); yield 'Clouds'; this.#clouds(); this.banks = new BankRun(this, snowMat(this, true)); this.bankMat.defines.MOVED = ''; this.add(this.banks.group);
    yield 'Piste'; yield* this.#piste(); yield 'Mountain'; yield* this.#land(); yield* this.scenery.build(); yield 'Weather'; this.#snowfall(); this.group.updateMatrixWorld(true);
  }
  add(...o) { this.group.add(...o); return o[0]; }
  // something that belongs to one stretch of the run (samples a to b); it is only drawn when that stretch can be seen. reach: metres
  // lod(metres to it): called while it is near enough to be drawn, so it can change to something simpler
  part(o, a, b, reach = 1e9, lod = null) { this.parts.push({ o, a, b, reach, lod }); this.group.add(o); return o; }

  // ---------- questions from the cameras, the crowd and the effects
  near(x, z) { const o = this.slope.find(x, z, {}); o.h = this.track.py[o.i]; if (Math.abs(o.off) > 3) o.e = Math.max(o.e, Math.abs(o.off)); return o; }
  outside(x, z, q) { return this.slope.at(x, z, q && q.off !== undefined ? q : null); }
  natural(x, z) { return this.slope.at(x, z); }
  stand(x, z) { return this.slope.at(x, z); }
  dry() { return true; }
  lampAt(x, y, z, out) { out[0] = out[1] = out[2] = 0; return out; }
  block(x, z, r, top, low) { const s = [x, z, r, top]; if (low !== undefined) s.push(low); this.solid.push(s); const k = Math.floor(z / 64); if (!this.near2.has(k)) this.near2.set(k, []); this.near2.get(k).push(s); }
  *#around(z0, z1) { for (let k = Math.floor((Math.min(z0, z1) - 40) / 64); k <= Math.floor((Math.max(z0, z1) + 40) / 64); k++) { const l = this.near2.get(k); if (l) yield* l; } }
  room(c, m) { for (const [x, z, r, top, low] of this.#around(c[2], c[2])) { const d = Math.hypot(x - c[0], z - c[2]); if (low === undefined ? d < r + (r < 0.6 ? Math.min(m, 1.4) : m) : d < r + 0.4 && c[1] > low - 0.5 && c[1] < top + 0.4) return false; } return true; }
  sees(c, p, th = 0.75) {
    const dx = p.x - c[0], dy = p.y + th - c[1], dz = p.z - c[2], L = Math.hypot(dx, dz); if (L < 1) return true;
    for (const [x, z, r, top, low = -1e9] of this.#around(c[2], p.z)) { const u = ((x - c[0]) * dx + (z - c[2]) * dz) / (L * L); if (u < -0.02 || u > 1) continue; const y = c[1] + dy * u; if (y < top && y > low && Math.hypot(c[0] + dx * u - x, c[2] + dz * u - z) < r) return false; }
    for (let k = 1, n = Math.min(60, Math.ceil(L / 3)); k < n; k++) { const u = k / n, x = c[0] + dx * u, z = c[2] + dz * u, y = c[1] + dy * u, q = this.near(x, z); if (q.e > 0.3 && y < this.slope.at(x, z, q) + (q.e > 0.9 && q.e < 1.6 ? 0.5 : 0.05)) return false; }
    return true;
  }
  roofed(p) { const C = this.tunnel; if (!C) return 0; const i = this.slope.level(p.z); return clamp(Math.min(i - C.a, C.b - i) * 2 / 24 + 1, 0, 1); } // how far into the tunnel, for the echo
  grime(t) { return Math.min(0.95, 0.20 + t * 0.004); }
  get mud() { return [0.90, 0.94, 0.99]; }
  icePlane(i, out) {
    const t = this.track, k = 4, a = t.ix(i - k), b = t.ix(i + k), gs = (t.py[b] - t.py[a]) / ((b - a) * t.ds), gd = t.bank[i], N = (this.pn ||= new V3()).set(-(gs * t.tx[i] + gd * t.tz[i]), 1, -(gs * t.tz[i] - gd * t.tx[i])).normalize(), P = (this.pp ||= new V3()).set(t.px[i], t.py[i], t.pz[i]); out.off = t.weight.blue[i] < 0.05 && !(t.weight.blue[t.ix(i + 120)] > 0.05); // a mirror image is only worth drawing on blue ice
    if (!out.set) { out.set = true; out.n.copy(N); out.p.copy(P); return; } const gap = out.n.dot(out.p) - out.n.dot(P); out.n.lerp(N, 0.35).normalize(); out.p.copy(P).addScaledVector(out.n, Math.abs(gap) > 1.5 ? 0 : gap * 0.5);
  }

  // ---------- sky, light, and how they change on the way down
  #sky() {
    this.sky = this.add(skyDome(ABOVE, this.sun, this.noise)); this.fog = new THREE.FogExp2(ABOVE.fog, ABOVE.fogD); Object.assign(LAMP, { x: 0, y: 0, z: 0 }); Object.assign(RIM, { x: 0, y: 0, z: 0 }); FOG.A.y = 0; FOG.A.z = 0.1;
    const pm = new THREE.PMREMGenerator(this.renderer), bake = (L, x, y) => { const es = new THREE.Scene(), s = skyDome(L, this.sun, this.noise); s.material.uniforms.lay.value.set(x, y, L === ABOVE ? 1 : 0, 0); if (L === ABOVE) s.material.uniforms.ck.value.multiplyScalar(0.80); es.add(s); const rt = pm.fromScene(es, 0.012, 0.1, 200); s.geometry.dispose(); s.material.dispose(); return rt; };
    this.envA = bake(ABOVE, 9, 9); this.envB = bake(BELOW, -9, 9); pm.dispose(); this.env = this.carEnv = this.envA.texture;
    this.hemi = this.add(new THREE.HemisphereLight(ABOVE.hemiSky, ABOVE.hemiGround, ABOVE.hemiI)); const d = this.sunLight = new THREE.DirectionalLight(ABOVE.sunCol, ABOVE.sunI); d.castShadow = this.Q.shadow > 0;
    if (d.castShadow) { d.shadow.mapSize.set(this.Q.shadow, this.Q.shadow); const s = this.Q.shadowSpan, c = d.shadow.camera; c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 300; d.shadow.bias = -0.00025; d.shadow.normalBias = 0.035; d.shadow.radius = this.Q.soft ? (c.far - c.near) * this.L.soft / (2 * s) : 2.2; } this.add(d, d.target);
    this.shade = new Shade(this.sun, { x0: -1750, x1: 1750, z0: this.track.pz[this.track.n - 1] - 900, z1: this.track.pz[0] + 700 }, this.Q.fine ? 1024 : 512, 5, [1.2, 0.02, 60]); { const SL = this.slope, t = this.track, o = {}; let i = 0; while (i < t.n - 1 && t.py[i] > CLOUD.y - 60) i++; const low = t.pz[i] - 700; /* under the clouds nothing throws a shadow that long */ this.shade.relief((x, z) => SL.at(x, z), (x, z) => z > low && z < t.pz[0] + 700 && Math.abs(x - SL.line(SL.level(z), o).x) < 1300); this.shade.finish(); }
    this.mixes = ['zenith', 'mid', 'horizon', 'sunCol', 'hemiSky', 'hemiGround', 'fog'].map((k) => [k, col(ABOVE[k]), col(BELOW[k])]); this.now = {}; for (const [k, a] of this.mixes) this.now[k] = a.clone(); this.weather(3000);
  }
  // everything that depends on how high the camera is
  weather(y) {
    const a = (y - CLOUD.y) / CLOUD.h, w = smooth(1.5, -1.5, a), N = this.now, L = this.L, U = this.sky.material.uniforms; for (const [k, A, B] of this.mixes) N[k].lerpColors(A, B, w); const v = (k) => lerp(ABOVE[k], BELOW[k], w);
    U.zen.value.copy(N.zenith); U.mid.value.copy(N.mid); U.hor.value.copy(N.horizon); U.sunC.value.copy(N.sunCol); U.halo.value = v('halo'); U.cir.value = v('cir'); U.over.value = v('over'); U.lay.value.set(a, 2.2 + 6 * smooth(4, 0, Math.abs(a)), smooth(7, 2, Math.abs(a)), 0);
    const mid = smooth(2.6, 0.2, Math.abs(a)), K = FOG.K; [K.x, K.y, K.z] = ABOVE.cloud.map((q, i) => lerp(lerp(q, BELOW.cloud[i], w), [0.72, 0.77, 0.84][i], mid)); U.ck.value.setRGB(K.x, K.y, K.z); K.w = 0.0042 * (1 - mid * 0.9); Object.assign(FOG.E, { x: CLOUD.d, y: CLOUD.y, z: 1 / CLOUD.h, w: y });
    this.fog.color.copy(N.fog); this.fog.density = v('fogD'); this.hemi.color.copy(N.hemiSky); this.hemi.groundColor.copy(N.hemiGround); this.hemi.intensity = v('hemiI'); this.sunLight.color.copy(N.sunCol); this.sunLight.intensity = v('sunI') * (1 - 0.6 * mid);
    L.exposure = v('exposure') * (1 - 0.06 * mid); this.renderer.toneMappingExposure = L.exposure; Object.assign(FOG.B, { x: this.sun.x, y: this.sun.y, z: this.sun.z, w: v('glow') * (1 - mid) }); Object.assign(FOG.C, { x: N.sunCol.r, y: N.sunCol.g, z: N.sunCol.b }); L.sunI = v('sunI'); this.w = w; if (this.scene) this.scene.environmentIntensity = lerp(0.70, 1, w); this.inside = mid; this.fallen = Math.max(w, mid * 0.6); this.env = w > 0.5 ? this.envB.texture : this.envA.texture;
  }
  probe(scene) { // what the cars reflect: the mountain around the start up here, and the plain grey sky below
    const p = this.track.pointAt(this.track.s0 * 2 + 12, 0), y = p.y + 0.9, g = this.group, pm = new THREE.PMREMGenerator(this.renderer); this.weather(y); this.sky.position.set(p.x, y, p.z); this.show({ x: p.x, y, z: p.z }); this.focus(p.x, p.y, p.z); g.position.set(-p.x, -y, -p.z); FOG.D.x = p.x; FOG.D.y = p.z; scene.updateMatrixWorld(true); const rt = pm.fromScene(scene, 0.008, 0.1, this.far); g.position.set(0, 0, 0); g.updateMatrixWorld(true); pm.dispose(); this.carA?.dispose(); this.carA = rt; this.carEnv = rt.texture;
  }
  get skies() { return [this.envA?.texture, this.envB?.texture, this.carA?.texture]; }
  get reflect() { return this.w > 0.5 ? this.envB.texture : (this.carA || this.envA).texture; }
  focus(x, y, z, fx = 0, fz = 0) {
    this.gy = y; this.at = [x, y, z]; const s = this.Q.shadowSpan, c = this.sunLight, tx = x + fx * s * 0.5, tz = z + fz * s * 0.5, g = (2 * s) / Math.max(this.Q.shadow, 512) * 4; c.target.position.set(Math.round(tx / g) * g, Math.round(y * 2) / 2, Math.round(tz / g) * g); c.position.copy(c.target.position).addScaledVector(this.sun, 150);
  }

  // ---------- giants on the skyline, seen from above the clouds only
  #peaks() {
    const cx = 300, cz = 2600, A = this.Q.fine ? 936 : 576, R = this.Q.fine ? 104 : 60, K = 9, s = this.slope.seed, G = [[-14, 19000, 5300, 7600], [27, 14500, 4500, 5400], [47, 26000, 4700, 8000], [-52, 12500, 4700, 5600], [-88, 9500, 3900, 4400], [82, 11500, 4500, 5600], [118, 15000, 4300, 6500], [-128, 14000, 4600, 6000], [172, 17000, 5000, 8000]].map(([b, d, h, r]) => [cx + Math.sin(b / 57.3) * d, cz - Math.cos(b / 57.3) * d, h, r]);
    const high = (x, z, r) => { let h = 0, am = 0.55, f = 1, pv = 1; const u = x * 0.00019 + s, v = z * 0.00019, w = fbm(u * 1.7, v * 1.7, 3) * 0.5; for (let o = 0; o < 6; o++) { const n = 1 - Math.abs(vnoise(u * f + w + o * 9, v * f - w) * 2 - 1); h += am * n * n * pv; pv = 0.35 + n * 0.75; am *= 0.5; f *= 2.05; }
      let y = 250 + h * 2350 * (0.55 + 0.6 * vnoise(x * 0.00008 + 4, z * 0.00008 + s)); for (const [gx, gz, gh, gr] of G) { const dx = x - gx, dz = z - gz, d = Math.hypot(dx, dz) / gr; if (d > 1.25) continue; const an = Math.atan2(dz, dx), rib = 1 - Math.abs(vnoise(an * 1.9 + gh, d * 2.2 + 3) * 2 - 1), fine = 1 - Math.abs(fbm(x * 0.0011 + 5, z * 0.0011, 4) * 2 - 1); y = Math.max(y, gh * Math.max(0, 1 - d * (0.84 + 0.42 * (1 - rib))) ** 1.12 + fine * 560 * smooth(0, 0.25, d) * (1 - d * 0.6) - 180); } return y * smooth(3400, 6500, r); };
    const P = new Float32Array((A + 1) * (R + 1) * 3), N = new Float32Array(P.length), W = A + 1; for (let j = 0; j <= R; j++) { const r = 3400 * (44000 / 3400) ** (j / R); for (let i = 0; i <= A; i++) { const a = (i % A) / A * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, k = (j * W + i) * 3; P[k] = x; P[k + 1] = i < A ? high(x, z, r) : P[j * W * 3 + 1]; P[k + 2] = z; } }
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const a = (j * W + (i % A + A - 1) % A) * 3, b = (j * W + (i % A + 1) % A) * 3, c = (Math.max(0, j - 1) * W + i) * 3, d = (Math.min(R, j + 1) * W + i) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) * (y < 0 ? -1 : 1) || 1, k = (j * W + i) * 3; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; }
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95 }), rT = this.ridge = TX.ridgeTile(this.Q.fine ? 1024 : 512); m.onBeforeCompile = (sh) => { sh.uniforms.rT = { value: rT }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP,wN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=position;wN=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP,wN;uniform sampler2D rT;vec3 nM;').replace('#include <color_fragment>', `vec3 N=normalize(wN),p=wP;vec2 ax=abs(N.xz);float fx=smoothstep(.25,.75,ax.x/(ax.x+ax.y+1e-4));
          vec3 t1=mix(texture2D(rT,p.xy*vec2(.00034,.00019)).rgb,texture2D(rT,p.zy*vec2(.00034,.00019)+.37).rgb,fx),t2=mix(texture2D(rT,p.xy*vec2(.00121,.00074)+.21).rgb,texture2D(rT,p.zy*vec2(.00121,.00074)+.63).rgb,fx); // the face seen from the side, twice: big ribs, and what lies between them
          vec2 g=(t1.gb-.5)*vec2(4.6,3.0)+(t2.gb-.5)*vec2(2.9,2.0);vec3 M=normalize(N-mix(vec3(1.,0.,0.),vec3(0.,0.,1.),fx)*g.x-vec3(0.,1.,0.)*g.y*.7);float h=t1.r*.55+t2.r*.45,rock=smoothstep(.42,.60,1.-M.y*.55-N.y*.45+(h-.42)*.75);
          vec3 rc=mix(vec3(.050,.056,.070),vec3(.225,.215,.215),clamp(t2.r*1.25+t1.r*.4-.30,0.,1.));diffuseColor.rgb=mix(vec3(.93,.955,.99)*(.72+.42*smoothstep(.12,.5,h)),rc,rock*.94);nM=normalize(mix(N,M,.85));`)
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(nM,0.)).xyz);'); };
    this.peaks = this.add(new THREE.Group()); const w = A / K; for (let q = 0; q < K; q++) { const pos = new Float32Array((w + 1) * (R + 1) * 3), nor = new Float32Array(pos.length), idx = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= w; i++) { const a = (j * W + q * w + i) * 3, b = (j * (w + 1) + i) * 3; for (let c = 0; c < 3; c++) { pos[b + c] = P[a + c]; nor[b + c] = N[a + c]; } if (j < R && i < w) { const v = j * (w + 1) + i, u = v + w + 1; idx.push(v, v + 1, u, v + 1, u + 1, u); } } // one slice of the panorama, so what lies behind the camera costs nothing
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -8; this.peaks.add(mesh); }
  }

  // ---------- the sea of clouds: a wide disc that travels with the camera, its waves stay where they are
  #clouds() {
    const N = 512, a = TX.noiseTile(N, 5, 6, 61), b = TX.noiseTile(N, 13, 5, 83), h = new Float32Array(N * N), D = new Uint16Array(N * N * 4), F = THREE.DataUtils.toHalfFloat; for (let i = 0; i < h.length; i++) { const p = Math.abs(a[i] * 2 - 1), q = Math.abs(b[i] * 2 - 1); h[i] = Math.min(1, (p * 1.5) ** 0.62 * 0.72 + (q * 1.6) ** 0.7 * 0.30); } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; D[i * 4] = F(h[i]); D[i * 4 + 1] = F((h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 0.5 * N); D[i * 4 + 2] = F((h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 0.5 * N); D[i * 4 + 3] = F(1); } // rounded tops, creases between them; red: height, green and blue: slope
    const cT = new THREE.DataTexture(D, N, N, THREE.RGBAFormat, THREE.HalfFloatType); cT.wrapS = cT.wrapT = THREE.RepeatWrapping; cT.magFilter = THREE.LinearFilter; cT.minFilter = THREE.LinearMipmapLinearFilter; cT.generateMipmaps = true; cT.needsUpdate = true;
    const A = this.Q.fine ? 240 : 150, R = this.Q.fine ? 110 : 70, pos = [], idx = []; for (let j = 0; j <= R; j++) { const r = 24 * (46000 / 24) ** (j / R); for (let i = 0; i < A; i++) { const q = i / A * Math.PI * 2; pos.push(Math.cos(q) * r, r, Math.sin(q) * r); if (j < R) { const n = (i + 1) % A, p = j * A; idx.push(p + i, p + n, p + A + i, p + n, p + A + n, p + A + i); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { cT: { value: cT }, sun: { value: this.sun }, sunC: { value: this.now.sunCol }, hor: { value: this.now.horizon }, top: { value: new THREE.Color(1.16, 1.15, 1.14) }, low: { value: new THREE.Color(0.40, 0.53, 0.76) }, c: { value: new V3() }, y0: { value: CLOUD.y }, t: { value: 0 }, op: { value: 1 } },
      vertexShader: 'uniform sampler2D cT;uniform vec3 c;uniform float y0,t;varying vec3 w;varying float hh;void main(){vec3 p=vec3(position.x+c.x,0.,position.z+c.z);vec2 u=p.xz*.000155+t*.0009;float r=position.y,big=textureLod(cT,u,1.).r,sm=textureLod(cT,mat2(.8,.6,-.6,.8)*p.xz*.00071+t*.002,1.).r*smoothstep(9000.,1500.,r);hh=big*.78+sm*.30;p.y=y0-62.+big*150.+sm*46.;w=p;vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;}',
      fragmentShader: `uniform sampler2D cT;uniform vec3 sun,sunC,hor,top,low;uniform float t,op;varying vec3 w;varying float hh;
        void main(){vec3 V=w-cameraPosition;float d=length(V);V/=d;vec2 p=w.xz,q=mat2(.8,.6,-.6,.8)*p,sd=normalize(sun.xz);vec4 a=texture2D(cT,p*.000155+t*.0009),b=texture2D(cT,q*.00071+t*.002),e=texture2D(cT,p*.0031-t*.003);float nr=smoothstep(9000.,1200.,d);
          vec2 bs=b.gb*mat2(.8,.6,-.6,.8);vec2 s=a.gb*.000155*230.+bs*.00071*70.+e.gb*.0031*11.*nr;vec3 n=normalize(vec3(-s.x,1.,-s.y));float h=a.r*.60+b.r*.28+mix(.06,e.r*.12,nr);
          float o1=texture2D(cT,(p+sd*210.)*.000155+t*.0009).r*.60+texture2D(cT,(q+mat2(.8,.6,-.6,.8)*sd*210.)*.00071+t*.002).r*.28+.06-h,o2=texture2D(cT,(p+sd*620.)*.000155+t*.0009).r*.60+.23-h,oc=1.-smoothstep(.03,.30,max(o1,o2*.75)); // does the next billow stand in the light?
          float lit=smoothstep(-.15,.80,dot(n,sun))*(.25+.75*oc);vec3 wh=mix(sunC,vec3(1.),.62);vec3 c=mix(low,top*wh,lit);c*=.74+.34*smoothstep(.10,.80,h);
          float f=max(dot(V,sun),0.);c+=wh*(pow(f,6.)*.22+pow(f,60.)*.45)*(.35+.65*h); // light coming through from behind
          c=mix(c,hor,1.-exp(-d*d*2.3e-9));gl_FragColor=vec4(c,op*smoothstep(90.,420.,d));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = this.sea = this.add(new THREE.Mesh(g, m)); mesh.frustumCulled = false; mesh.renderOrder = 2; this.seaT = cT;
  }

  // ---------- the racing surface
  *#piste() {
    const t = this.track, n = t.n, C = this.Q.fine ? 22 : 14, st = this.Q.fine ? 1 : 2, mat = this.#pisteMat(), W = C + 1; this.iceMesh = this.add(new THREE.Group()); let made = 0;
    for (let a = 0; a < n - 1; a += CHUNK) {
      const b = Math.min(n - 1, a + CHUNK), rows = Math.ceil((b - a) / st) + 1, mid = (a + b) >> 1, ox = Math.round(t.px[mid]), oy = Math.round(t.py[mid]), oz = Math.round(t.pz[mid]), H = rows + 2, P = new Float64Array(H * W * 3), V = rows * W, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uv = new Float32Array(V * 2), aL = new Float32Array(V * 2), aK = new Uint8Array(V * 4), idx = new Uint16Array((rows - 1) * C * 6); let q = 0;
      for (let h = 0; h < H; h++) { const raw = a + (h - 1) * st, i = clamp(raw, 0, n - 1), i2 = h === H - 2 ? b : i, r = h === H - 1 ? Math.min(n - 1, b + st) : i2, w = t.w[r] + 0.14, over = (raw < 0 ? raw : 0) * t.ds; // one row more at each end, for the slopes
        for (let j = 0; j < W; j++) { const u = j / C * 2 - 1, d = w * (u * 0.82 + u * u * u * 0.18), x = t.px[r] + t.tz[r] * d + t.tx[r] * over, z = t.pz[r] - t.tx[r] * d + t.tz[r] * over, o = (h * W + j) * 3; P[o] = x; P[o + 1] = t.baseHeight(r, 0, d) + t.bumps(x, z, r); P[o + 2] = z;
          if (h && h < H - 1) { const v = (h - 1) * W + j; pos[v * 3] = x - ox; pos[v * 3 + 1] = P[o + 1] - oy; pos[v * 3 + 2] = z - oz; uv[v * 2] = r * t.ds / 8; uv[v * 2 + 1] = d / 8; aL[v * 2] = t.w[r] - Math.abs(d); aL[v * 2 + 1] = d - t.line[r]; aK[v * 4] = t.weight.blue[r] * 255; aK[v * 4 + 1] = clamp(Math.abs(t.k[r]) * 40000, 0, 255); aK[v * 4 + 3] = clamp((t.py[Math.max(0, r - 20)] - t.py[Math.min(n - 1, r + 20)]) / 80 * 500, 0, 255); } } }
      for (let h = 1; h < H - 1; h++) for (let j = 0; j < W; j++) { const A = ((h - 1) * W + j) * 3, B = ((h + 1) * W + j) * 3, E = (h * W + Math.max(0, j - 1)) * 3, F = (h * W + Math.min(C, j + 1)) * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[F] - P[E], vy = P[F + 1] - P[E + 1], vz = P[F + 2] - P[E + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, o = ((h - 1) * W + j) * 3; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; }
      for (let h = 0; h < rows - 1; h++) for (let j = 0; j < C; j++) { const v = h * W + j; idx.set([v, v + W, v + 1, v + 1, v + W, v + W + 1], q); q += 6; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aL', new THREE.BufferAttribute(aL, 2)); g.setAttribute('aK', new THREE.BufferAttribute(aK, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.position.set(ox, oy, oz); m.receiveShadow = true; m.renderOrder = 1; this.iceMesh.add(m); this.parts.push({ o: m, a, b, reach: 1e9 }); if (++made % 12 === 0) yield 'Piste';
    }
  }
  // Groomed race snow: combed by the machines, scraped to hard grey ice where the cars run, blue dye along the edges. In one long bend it gives way to bare glacier ice.
  #pisteMat() {
    const T = this.iceT = TX.iceTextures(this.Q.tex), Q = this.Q, m = new THREE.MeshStandardMaterial({ ...T, roughness: 1, normalScale: new THREE.Vector2(0.5, 0.5) }); m.defines = {}; if (Q.post) m.defines.SMOOTHOUT = ''; if (Q.sss) m.defines.SCATTER = ''; if (Q.fine) m.defines.FINE = '';
    m.onBeforeCompile = (sh) => {
      sh.uniforms.nT = { value: this.noise }; if (Q.fine) sh.uniforms.cT = { value: TX.detailMap('crust') };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aL;attribute vec4 aK;varying vec3 wP;varying vec2 vL;varying vec4 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=aL;vK=aK;wP=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec2 vL;varying vec4 vK;uniform sampler2D nT;float sssThin,kI,rP,gls;vec2 pN;\n#ifdef FINE\nuniform sampler2D cT;\n#endif')
        .replace('#include <color_fragment>', `{ vec2 p=wP.xz;float s=vMapUv.x*8.,d=vMapUv.y*8.,vz=length(vViewPosition),nr=smoothstep(46.,8.,vz),md=smoothstep(420.,60.,vz);vec2 q=vec2(s,d);
            vec3 a1=texture2D(nT,q*vec2(.0061,.021)).rgb,a2=texture2D(nT,q*vec2(.023,.083)+.31).rgb,a3=texture2D(nT,p*.043+.17).rgb,a4=texture2D(nT,q*vec2(.12,.47)).rgb,a5=texture2D(nT,p*.61).rgb;
            float lane=smoothstep(4.6,.9,abs(vL.y+(a1.g-.5)*3.2)),rut=max(smoothstep(.55,.10,abs(vL.y+(a1.r-.5)*1.6-.85)),smoothstep(.55,.10,abs(vL.y+(a1.r-.5)*1.6+.85)))*lane,edge=smoothstep(1.7,.0,vL.x+(a2.r-.5)*1.8);
            // new snow combed by the groomer: fine ribs down the hill, a seam where two passes meet, loose snow blown across
            float u=d/.105,fw=fwidth(u),rib=smoothstep(.55,.16,fw)*(1.-lane*.85)*(1.-edge)*smoothstep(.30,.52,a2.g*.6+a3.g*.4),sm=abs(fract(d/5.3+.5)-.5)*5.3,seam=smoothstep(.17,.03,sm)*(1.-lane*.7)*(1.-edge);
            vec3 c=mix(vec3(.835,.885,.945),vec3(.95,.968,.99),smoothstep(.26,.68,a1.r*.45+a2.g*.35+a3.r*.25));c*=.93+.13*a5.g*nr+.05*a4.r;c*=1.-rib*.10*(.5+.5*cos(u*6.2832));c=mix(c,vec3(.97,.98,1.),seam*.5);
            // scraped: hard and bluish, with grey streaks along the line
            float sc=smoothstep(.40,.72,lane*.56+rut*.18+(a4.g-.5)*.62+(a2.r-.5)*.44+vK.y*.13),str=smoothstep(.35,.75,a4.r*.7+a5.r*.3);c=mix(c,mix(vec3(.50,.625,.745),vec3(.77,.85,.92),str),sc*.74);c=mix(c,vec3(.42,.52,.63),rut*sc*.35);
            float dr=smoothstep(.56,.74,a2.r*.55+a3.g*.5+edge*.24)*(1.-sc*.6);c=mix(c,vec3(.955,.975,1.),max(dr*.75,edge*.8)); // drifts
            rP=mix(mix(.86,.62,smoothstep(.45,.7,a1.g)),mix(.30,.50,str),sc)+edge*.1;gls=sc*(1.-str*.6)*.30;pN=vec2(-sin(u*6.2832)*.34*rib,0.)+(a4.rg-.5)*.35*md+(a5.rg-.5)*.55*nr*(1.-sc*.5);pN.x+=seam*sign(fract(d/5.3+.5)-.5)*.4;
            #ifdef FINE
            { vec3 k1=texture2D(cT,p*.27).xyz,k2=texture2D(cT,p*1.31).xyz;pN+=((k1.xy*2.-1.)*.42*md+(k2.xy*2.-1.)*.40*nr)*(1.-sc*.55);c*=mix(vec3(.90,.94,.99),vec3(1.02),smoothstep(.25,.6,mix(.5,k1.z,md)));rP+=(.5-k2.z)*.2*nr; }
            #endif
            // blue glacier ice: the ice of the lake tracks, deep and clear, with snow blown over it in tongues
            kI=smoothstep(.30,.62,vK.x*1.5-.25+(a2.g-.5)*.7+(a4.g-.5)*.18);if(kI>.001){vec3 ic=diffuseColor.rgb;ic=mix(vec3(dot(ic,vec3(.3,.5,.2)))*vec3(.62,.84,1.),ic*vec3(.50,.74,.92),.6);ic=mix(ic,ic*vec3(.42,.66,.84),smoothstep(.42,.70,a1.r+(a3.r-.5)*.3)*.85);
              #ifdef FINE
              vec3 V=normalize(cameraPosition-wP);vec2 pr=V.xz/max(V.y,.22);float n2=smoothstep(60.,8.,vz);float c1=texture2D(nT,(p-pr*.12)*.071).g,c2=texture2D(nT,(p-pr*.34)*.041+.31).r,bb=texture2D(nT,(p-pr*.07)*.62).b;ic+=n2*(smoothstep(.018,.0,abs(c1-.5))*vec3(.30,.40,.44)+smoothstep(.028,.0,abs(c2-.52))*vec3(.05,.16,.22)+smoothstep(.82,.94,bb)*vec3(.12,.18,.21));
              #endif
              float tng=smoothstep(.47,.66,a2.r*.62+a1.g*.36+(a4.r-.5)*.16)*(1.-lane*.75)+edge;tng=clamp(tng,0.,1.);ic=mix(ic,vec3(.90,.94,.985),tng*.86);float rI=mix(.07+.16*a4.r,.85,tng);c=mix(c,ic,kI);rP=mix(rP,rI,kI);gls=mix(gls,(1.-tng)*clamp(1.12-rI*1.45,0.,1.),kI);pN=mix(pN,(a4.rg-.5)*.45*md*tng,kI); }
            // dye: a line along each edge
            float ln=vL.x-1.25+(a4.g-.5)*.10,lw=fwidth(vL.x),dy=smoothstep(.17+lw,.13-lw*.2,abs(ln))*min(1.,.34/max(lw,.05))*smoothstep(.22,.46,a5.r*.45+a4.r*.55+.12);c=mix(c,c*vec3(.045,.20,.62)+vec3(.0,.012,.05),dy*.88);
            diffuseColor.rgb=c;sssThin=mix(.26,.12,max(sc,kI)); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rP,.05,1.);')
        .replace('#include <normal_fragment_maps>', `{ vec3 flat0=normal;
          #include <normal_fragment_maps>
          normal=normalize(mix(flat0,normal,kI)); }
          { vec3 al=normalize(vec3(dFdx(vMapUv.y),dFdy(vMapUv.y),0.)+1e-6);vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition);float D=dFdx(vMapUv.x)*dFdy(vMapUv.y)-dFdy(vMapUv.x)*dFdx(vMapUv.y);if(abs(D)>1e-12){vec3 S=(X*dFdy(vMapUv.y)-Y*dFdx(vMapUv.y))*sign(D),T=(Y*dFdx(vMapUv.x)-X*dFdy(vMapUv.x))*sign(D);S/=max(length(S),1e-12);T/=max(length(T),1e-12);normal=normalize(normal+T*pN.x+S*pN.y);} }`)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef SMOOTHOUT\ngl_FragColor.a=1.-clamp(gls,0.,1.); // smoothness, read by the reflection pass\n#endif');
    };
    return m;
  }

  // ---------- the land
  *#land() {
    const t = this.track, n = t.n, mat = this.landMat = this.#landMat(), SL = this.slope, sh = this.banks.fresh.shape, step = this.Q.fine ? 2 : 4, M = COL.length, W = M * 2, O = {}, first = -400, last = n + 760; let made = 0;
    // which way a column leads: straight off the piste at first, then bending round until it runs along the hill, so rows never cross
    const place = (i, g, row) => { const on = i >= 0 && i <= n - 1, p = SL.line(i, O), a = clamp(i, 0, n - 1), nx = t.tz[a] * g, nz = -t.tx[a] * g, w = t.w[a]; let x = p.x + nx * w, z = p.z + nz * w, e0 = 0; const k = on ? 1 : 0; for (let j = 0; j < M; j++) { const e = COL[j]; if (e <= 5.2) { row[j * 3] = p.x + nx * (w + e); row[j * 3 + 2] = p.z + nz * (w + e); x = row[j * 3]; z = row[j * 3 + 2]; e0 = e; } else { const m = Math.max(1, Math.ceil((e - e0) / 24)), d = (e - e0) / m; for (let q = 0; q < m; q++) { const u = smooth(10, 150, e0 + d * (q + 0.5)), dx = nx * (1 - u) - g * u, dz = nz * (1 - u), l = Math.hypot(dx, dz); x += dx / l * d; z += dz / l * d; } e0 = e; row[j * 3] = x; row[j * 3 + 2] = z; } row[j * 3 + 1] = this.#ground(i, g, e, row[j * 3], row[j * 3 + 2], sh, k); } };
    for (let a = first; a < last; a += CHUNK) {
      const b = Math.min(last, a + CHUNK), rows = (b - a) / step + 1, H = rows + 2, P = new Float64Array(H * W * 3), V = rows * W, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), aG = new Uint8Array(V * 4), aE = new Float32Array(V * 2), idx = new Uint16Array((rows - 1) * (M - 1) * 12), Lr = new Float64Array(M * 3), c = SL.line(a + (b - a) / 2, {}), ox = Math.round(c.x), oy = Math.round(c.y), oz = Math.round(c.z), v = new Float32Array(13); let q = 0;
      for (let h = 0; h < H; h++) { const i = a + (h - 1) * step; for (const s of [0, 1]) { place(i, s ? -1 : 1, Lr); P.set(Lr, (h * W + s * M) * 3); } if (h && h < H - 1) { SL.row(i, v); for (let j = 0; j < W; j++) { const o = (h * W + j) * 3, u = (h - 1) * W + j; pos[u * 3] = P[o] - ox; pos[u * 3 + 1] = P[o + 1] - oy; pos[u * 3 + 2] = P[o + 2] - oz; aE[u * 2] = COL[j % M]; aE[u * 2 + 1] = i * t.ds; aG[u * 4] = v[8] * 255; aG[u * 4 + 1] = v[11] * 255; aG[u * 4 + 2] = v[12] * 255; } } }
      for (let h = 1; h < H - 1; h++) for (let j = 0; j < W; j++) { const s = j >= M ? 1 : 0, lo = s * M, hi = lo + M - 1, A = ((h - 1) * W + j) * 3, B = ((h + 1) * W + j) * 3, E = (h * W + Math.max(lo, j - 1)) * 3, F = (h * W + Math.min(hi, j + 1)) * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[F] - P[E], vy = P[F + 1] - P[E + 1], vz = P[F + 2] - P[E + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1), o = ((h - 1) * W + j) * 3; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; }
      for (let h = 0; h < rows - 1; h++) for (const s of [0, 1]) for (let j = 0; j < M - 1; j++) { const k = h * W + s * M + j; if (s) idx.set([k, k + 1, k + W, k + 1, k + W + 1, k + W], q); else idx.set([k, k + W, k + 1, k + 1, k + W, k + W + 1], q); q += 6; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aE', new THREE.BufferAttribute(aE, 2)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.position.set(ox, oy, oz); m.receiveShadow = true; this.part(m, a, b); if (++made % 6 === 0) yield 'Mountain';
    }
    // past both ends there is no piste, so the gap in the middle is closed with a strip of its own
    for (const [a, b] of [[first, 0], [n - 1, last]]) { const rows = Math.ceil((b - a) / 4) + 1, C = 6, W2 = C + 1, pos = [], idx = [], aG = [], aE = [], v = new Float32Array(13), c = SL.line((a + b) / 2, {}), ox = Math.round(c.x), oy = Math.round(c.y), oz = Math.round(c.z); for (let h = 0; h < rows; h++) { const i = Math.min(b, a + h * 4), p = SL.line(i, O), k = clamp(i, 0, n - 1), w = t.w[k] + 0.7; SL.row(i, v); for (let j = 0; j <= C; j++) { const d = lerp(-w, w, j / C), x = p.x + t.tz[k] * d, z = p.z - t.tx[k] * d; pos.push(x - ox, this.#ground(i, d > 0 ? 1 : -1, 6, x, z, sh, 0) - oy, z - oz); aG.push(v[8] * 0.6, v[11], v[12], 1); aE.push(9, i * t.ds); if (h < rows - 1 && j < C) { const u = h * W2 + j; idx.push(u, u + W2, u + 1, u + 1, u + W2, u + W2 + 1); } } }
      const g = new THREE.BufferGeometry(), F = (q, k) => new THREE.Float32BufferAttribute(q, k); g.setAttribute('position', F(pos, 3)); g.setAttribute('aG', F(aG, 4)); g.setAttribute('aE', F(aE, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.position.set(ox, oy, oz); m.receiveShadow = true; this.part(m, a, b); }
  }
  #ground(i, g, e, x, z, sh, on) {
    const t = this.track, SL = this.slope; if (!on || i < 0 || i > t.n - 1) { const y = SL.at(x, z); return y; }
    if (e > 5.3) return SL.at(x, z); const o = (g > 0 ? 0 : sh.R) + i * 2, k = o * BC + clamp(Math.round((e - E0) / DE), 0, BC - 1), bh = t.baseHeight(i, 0, g * (t.w[i] + Math.min(e, 0))); if (e < 1.3) return bh + sh.F[k] + sh.S[k]; const q = this.q; q.i = i; q.f = 0; q.d = g * (t.w[i] + e); q.e = e; q.off = 0; return SL.at(x, z, q);
  }
  #landMat() {
    const Q = this.Q, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }); m.defines = {}; if (Q.sss) m.defines.SCATTER = ''; if (Q.fine) m.defines.FINE = '';
    m.onBeforeCompile = (sh) => {
      sh.uniforms.nT = { value: this.noise }; sh.uniforms.cT = { value: TX.detailMap('crust') }; sh.uniforms.uFine = { value: this.banks.fine };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG;attribute vec2 aE;uniform vec2 uFine;varying vec4 vG;varying vec3 wP,wN;varying float vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG;vE=aE.x;wN=normal;transformed.y-=step(uFine.x+.5,aE.y)*step(aE.y,uFine.y-.5)*smoothstep(5.1,2.6,aE.x)*3.4; // the banks near the car are drawn in full, this rough copy steps down\nwP=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vG;varying vec3 wP,wN;varying float vE;uniform sampler2D nT,cT;float sssThin,rL,hB,kR;vec3 lN;')
        .replace('#include <color_fragment>', `{ vec3 p=wP,N=normalize(wN);float vz=length(vViewPosition),nr=smoothstep(110.,14.,vz),md=smoothstep(1500.,200.,vz),st=1.-N.y;vec2 ax=abs(N.xz);float fx=ax.x/(ax.x+ax.y+1e-4);
            vec3 m0=texture2D(nT,p.xz*.0027+.13).rgb,m1=texture2D(nT,p.xz*.0117).rgb,m2=texture2D(nT,p.xz*.051+p.y*.013).rgb,m3=texture2D(nT,p.xz*.23+p.y*.07).rgb;
            vec3 q1=mix(texture2D(nT,p.xy*vec2(.024,.040)).rgb,texture2D(nT,p.zy*vec2(.024,.040)).rgb,fx),q2=mix(texture2D(nT,p.xy*vec2(.13,.19)).rgb,texture2D(nT,p.zy*vec2(.13,.19)).rgb,fx); // looking at the face of the rock
            float ev=smoothstep(2.6,6.5,vE),rib=(q1.r-.5)*.62+(m1.g-.5)*.46+(q2.g-.5)*.26*md,rock=smoothstep(.27,.38,st+rib*.62+(vG.x-.55)*.20)*smoothstep(.03,.22,vG.x)*ev;
            float by=p.y*.135+m1.r*3.4+q1.g*1.5,bd=fract(by),led=smoothstep(.0,.10,bd)*smoothstep(.46,.26,bd)*smoothstep(.70,.34,st+(q2.r-.5)*.3); // beds of rock; snow lies on the steps between them
            vec3 rc=mix(vec3(.046,.049,.058),vec3(.245,.232,.225),clamp(q1.g*1.1+q2.r*.75-.52,0.,1.));rc=mix(rc,vec3(.27,.195,.13)*(.5+q2.g),smoothstep(.56,.72,m1.g*.6+q1.r*.4)*.5);rc*=mix(1.,mix(.40,1.,smoothstep(.015,.09,abs(q2.r-.5))),md);rc*=.78+.42*fract(sin(floor(by)*12.99)*43758.5);
            vec3 sn=mix(vec3(.85,.90,.965),vec3(.975,.985,.995),smoothstep(.28,.70,m1.r*.45+m2.g*.40+m3.r*.2));
            float ice=smoothstep(.13,.27,st+rib*.5+(m2.r-.5)*.3)*vG.z*ev;vec3 ic=mix(vec3(.10,.34,.50),vec3(.63,.80,.90),clamp(q1.g*.8+q2.r*.7-.25,0.,1.));
            vec3 c=mix(sn,ic,ice*.85);rock*=1.-vG.z*.9;c=mix(c,rc,rock*(1.-led*.88));kR=rock*(1.-led*.88);
            vec2 wh=vec2(mix(p.x,p.z,step(.5,fx))+p.y*.21,p.y+m1.r*7.);float sd=smoothstep(.018,.055,st);vec3 t1=mix(texture2D(nT,mat2(.80,.60,-.60,.80)*p.xz*.0371+.31).rgb,texture2D(nT,wh*vec2(.0231,.0083)+.31).rgb,sd),t2=mix(texture2D(nT,mat2(.28,.96,-.96,.28)*p.xz*.0613+.77).rgb,texture2D(nT,wh*vec2(.0407,.0127)+vec2(.77,.13)).rgb,sd);float wd=smoothstep(150.,330.,vE)*vG.y,cn=wd*smoothstep(.41,.53,m0.g*.50+m1.r*.38+m2.g*.12+(vG.y-.5)*.22+st*.25);float fd=smoothstep(1700.,500.,vz);vec3 t3=texture2D(nT,wh*vec2(.0089,.0034)+.53).rgb;float tp=mix(t3.g*.6+m1.r*.4,t1.g*.55+t2.r*.45,.35+.45*fd);vec3 fo=mix(vec3(.016,.030,.028),vec3(.36,.43,.49),smoothstep(.45,.70,tp));c=mix(c,fo,cn*.92); // woods on the far slopes
            rL=mix(mix(.93,.66,smoothstep(.5,.72,m1.g*.6+m2.r*.4)),mix(.88,.35,ice),max(kR,ice));sssThin=.24*(1.-kR)*(1.-cn);hB=(q1.r*3.2+q2.g*.9)*kR+(m2.r*1.4+m3.g*.3)*(1.-kR)*.35+cn*((t1.g*8.+t2.r*5.)*fd+t3.g*14.*(1.-fd));
            lN=vec3(0.);
            #ifdef FINE
            { vec3 k1=texture2D(cT,p.xz*.12).xyz,k2=texture2D(cT,p.xz*.67).xyz,kf=mix(texture2D(cT,p.xy*.16).xyz,texture2D(cT,p.zy*.16).xyz,fx);vec3 up=vec3(k1.x-.5,0.,k1.y-.5)*1.25*md+vec3(k2.x-.5,0.,k2.y-.5)*1.15*nr,fc=vec3((1.-fx)*(kf.x-.5),kf.y-.5,fx*(kf.x-.5))*2.6*md;lN=mix(up,fc,kR);c*=mix(1.,mix(.86,1.05,smoothstep(.2,.62,k1.z)),md);rL+=(.5-k1.z)*.2; }
            #endif
            diffuseColor.rgb=c; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rL,.2,1.);')
        .replace('#include <normal_fragment_maps>', '{vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition),r1=cross(Y,normal),r2=cross(normal,X);float D=dot(X,r1);vec3 gd=sign(D)*(dFdx(hB)*r1+dFdy(hB)*r2);normal=normalize((abs(D)+1e-11)*normal-gd*.75);normal=normalize(normal+(viewMatrix*vec4(lN,0.)).xyz);}');
    };
    return m;
  }

  // ---------- falling snow: streaks, longer the faster you go
  #snowfall() {
    const n = Math.round(5200 * (0.35 + this.Q.density * 0.65)), g = new THREE.InstancedBufferGeometry(), r = new Float32Array(n * 3); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('f', new THREE.InstancedBufferAttribute(r, 3)); g.instanceCount = n;
    const m = this.flakes = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, cam: { value: new V3() }, vel: { value: new V3() }, col: { value: new THREE.Color(1, 1, 1) }, al: { value: 0 }, px: { value: 0.001 } },
      vertexShader: 'attribute vec3 f;uniform float t,px;uniform vec3 cam,vel;varying float a,v;varying vec2 q;void main(){vec3 B=vec3(46.,26.,46.),p=f*B;p.y-=t*(1.1+f.x*.9);p.xz+=t*vec2(1.5,.7)+vec2(sin(t*1.3+f.z*40.),cos(t*1.1+f.x*40.))*.35;p=mod(p-cam,B)-B*.5+cam;vec3 V=p-cam,s=vel*.016,ax=s+normalize(cross(V,vec3(0.,1.,0.)))*.0001;float L=length(s),d=length(V),w=max(.015+.020*f.y,d*px*.75);vec3 sd=normalize(cross(V,L>.02?s:vec3(0.,1.,0.)));vec3 al=L>.02?s/L:vec3(0.,1.,0.);p+=sd*position.x*w+al*(position.y-.5)*max(L,w*2.);q=vec2(position.x,position.y);v=clamp(L/(w*2.)-1.,0.,1.);a=smoothstep(23.,12.,d)*smoothstep(1.2,3.5,d)*mix(1.,.72,smoothstep(.2,1.3,L));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform vec3 col;uniform float al;varying float a,v;varying vec2 q;void main(){float e=mix(smoothstep(1.,.15,length(vec2(q.x,q.y*2.-1.))),(1.-q.x*q.x)*smoothstep(0.,.25,q.y)*smoothstep(1.,.75,q.y),v);gl_FragColor=vec4(col,a*al*e);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const o = this.snowPts = this.add(new THREE.Mesh(g, m)); o.frustumCulled = false; o.renderOrder = 6;
  }

  // which parts can be seen from here
  show(p) {
    const t = this.track, i = this.slope.level(p.z), up = p.y > CLOUD.y + 62, dn = p.y < CLOUD.y - 62, ya = CLOUD.y - 90, yb = CLOUD.y + 95, L = this.land2 ||= {}; if (L.a === undefined) { L.a = t.n; L.b = 0; for (let k = 0; k < t.n; k++) { if (t.py[k] < ya) { L.a = k; break; } } for (let k = t.n - 1; k >= 0; k--) if (t.py[k] > yb) { L.b = k; break; } }
    for (const q of this.parts) { const m = q.a > i ? q.a - i : q.b < i ? i - q.b : 0, far = up || dn ? 1e9 : 900; q.o.visible = m * t.ds < Math.min(q.reach, far) && !(up && q.a > L.a) && !(dn && q.b < L.b); if (q.lod && q.o.visible) q.lod(m * t.ds); }
    this.peaks.visible = this.sea.visible = p.y > CLOUD.y + 10;
  }
  lights(n, green) { if (this.startLamps) this.startLamps.forEach((m, i) => { m.emissive.set(green ? '#12e05a' : '#ff2a10'); m.emissiveIntensity = green || i < n ? 6 : 0; }); }
  update(t, cam, hpx) {
    const p = cam.position, U = this.sky.material.uniforms; this.sky.position.copy(p); U.t.value = t; this.weather(p.y); this.show(p); FOG.A.x = p.y - (this.gy ?? 0); FOG.A.w = t; FOG.D.x = p.x; FOG.D.y = p.z; const S = this.sea.material.uniforms; S.c.value.copy(p); S.t.value = t; S.op.value = smooth(24, 90, p.y - CLOUD.y);
    const L = this.lastCam ||= { x: p.x, y: p.y, z: p.z, t }, dt = t - L.t, F = this.flakes.uniforms; F.t.value = t; F.cam.value.copy(p); F.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) / hpx; if (dt > 1e-4) { const vx = (p.x - L.x) / dt, vy = (p.y - L.y) / dt, vz = (p.z - L.z) / dt, v = Math.hypot(vx, vy, vz); if (v < 140) F.vel.value.lerp((this.tv ||= new V3()).set(vx, vy, vz), 0.35); else F.vel.value.set(0, 0, 0); Object.assign(L, { x: p.x, y: p.y, z: p.z, t }); } F.al.value = this.fallen * 0.85; this.snowPts.visible = this.fallen > 0.02;
    const f = this.at || [p.x, p.y, p.z], near = Math.hypot(f[0] - p.x, f[2] - p.z) < 260 ? f : [p.x, p.y, p.z], i = clamp(this.slope.level(near[2]), 0, this.track.n - 1), jump = Math.abs(i - (this.lastI ?? -1e9)) > 60; this.lastI = i; this.banks.follow(this.near(near[0], near[2]).i * this.track.ds, jump); if (this.scene && this.scene.environment !== this.env) this.scene.environment = this.env;
    for (const fn of this.anim) fn(t, cam, hpx);
  }
  dispose() { if (this.scene) this.scene.environmentIntensity = 1; this.group.traverse((o) => { o.geometry?.dispose(); const m = o.material; for (const q of Array.isArray(m) ? m : m ? [m] : []) { for (const k in q) if (q[k]?.isTexture && !q[k].userData.keep) q[k].dispose(); q.dispose(); } }); this.noise.dispose(); this.seaT?.dispose(); this.envA?.dispose(); this.envB?.dispose(); this.carA?.dispose(); this.sunLight?.shadow?.map?.dispose(); this.shade?.dispose(); this.ridge?.dispose(); Object.assign(FOG.E, { x: 0 }); }
}
