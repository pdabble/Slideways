// What grows and stands along the open run without anyone's help: the forest, towers of ice, boulders, the tunnel through the glacier and the arch of rock.
import * as THREE from 'three';
import { vnoise, fbm } from './track.js';
import * as TX from './textures.js';
import { CAVE } from './render.js';
import { treeGeo } from './world.js';
import { smooth } from './slope.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

// a mesh around its own middle, so that the numbers in it stay small
export function settle(W, g, mat, a, b, { reach = 1e9, lod = null, cast = true, take = true } = {}) {
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()).round(); g.translate(-c.x, -c.y, -c.z); g.boundingBox = null; g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.position.copy(c); m.castShadow = cast; m.receiveShadow = take; return W.part(m, a, b, reach, lod);
}

// Sheets of points with two free numbers each. The front of a sheet looks the way `out` says.
export class Shell {
  constructor() { this.p = []; this.g = []; this.i = []; }
  sheet(R, C, f, out, skip = null) {
    const o = this.p.length / 3, P = this.p; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const q = f(r, c); P.push(q[0], q[1], q[2]); this.g.push(q[3] || 0, q[4] || 0); }
    let s = 0; const T = []; for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { if (skip?.(r, c)) continue; const a = o + r * C + c, b = a + 1, d = a + C, e = d + 1; T.push(a, b, d, e); const A = a * 3, B = b * 3, D = d * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[D] - P[A], vy = P[D + 1] - P[A + 1], vz = P[D + 2] - P[A + 2], w = out([P[A], P[A + 1], P[A + 2]]); s += (uy * vz - uz * vy) * w[0] + (uz * vx - ux * vz) * w[1] + (ux * vy - uy * vx) * w[2]; }
    for (let k = 0; k < T.length; k += 4) { const [a, b, d, e] = T.slice(k, k + 4); if (s > 0) this.i.push(a, b, d, b, e, d); else this.i.push(a, d, b, b, d, e); } return o;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 2)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}

// Rock or ice, seen from close by and while flying past. Colour and grain come from where a point is, so no two blocks look the same.
// CAVE: the skin of the tunnel. aG.x: 1 inside, 0 outside; aG.y: how much daylight comes through there.
export function cragMat(W, { ice = false, cave = false } = {}) {
  const Q = W.Q, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }); m.defines = {}; if (Q.sss) m.defines.SCATTER = ''; if (Q.fine) m.defines.FINE = ''; if (ice) m.defines.ICE = ''; if (cave) m.defines.CAVE = '';
  m.onBeforeCompile = (s) => {
    s.uniforms.nT = { value: W.noise }; s.uniforms.cT = { value: TX.detailMap('crust') };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP,wN;\n#ifdef CAVE\nattribute vec2 aG;varying vec2 vG;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
        M=M*instanceMatrix;
        #endif
        wP=(M*vec4(position,1.)).xyz;wN=normalize(mat3(M)*normal); }
        #ifdef CAVE
        vG=aG;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wP,wN;uniform sampler2D nT,cT;float sssThin,rL,hB,kI,glw;vec3 lN;
        #ifdef CAVE
        varying vec2 vG;
        #endif
        #define T3(q) texture2D(nT,q).rgb`)
      .replace('#include <color_fragment>', `{ vec3 p=wP,N=normalize(wN),V=normalize(cameraPosition-wP);float vz=length(vViewPosition),nr=smoothstep(60.,6.,vz),md=smoothstep(700.,90.,vz);vec2 ax=abs(N.xz);float fx=smoothstep(.30,.70,ax.x/(ax.x+ax.y+1e-4));lN=vec3(0.);
          vec3 a=mix(T3(p.xy*vec2(.043,.071)),T3(p.zy*vec2(.043,.071)+.37),fx),b=mix(T3(p.xy*vec2(.21,.16)+.13),T3(p.zy*vec2(.21,.16)+.59),fx),c=T3(p.xz*.19+.7),e=T3(p.xz*.71+p.y*.2);
          float sn=smoothstep(.36,.62,N.y+(c.g-.5)*.60+(e.r-.5)*.25);vec3 sc=mix(vec3(.86,.905,.965),vec3(.975,.985,.995),c.r),bc;
          #ifdef ICE
          float bd=T3(vec2(p.y*.043+a.r*.22,.37)).g,k=smoothstep(.30,.72,a.g*.42+b.r*.33+bd*.25),cr=smoothstep(.022,.0,abs(a.r-.5))+smoothstep(.016,.0,abs(b.g-.48))*.6*md; // layers of old winters, and cracks through them
          bc=mix(vec3(.050,.255,.45),vec3(.30,.60,.78),k);bc=mix(bc,vec3(.74,.88,.96),clamp(cr*.7+smoothstep(.60,.78,bd)*.45,0.,.9));kI=1.-sn;glw=(.35+.65*k)*(.35+.65*pow(1.-abs(dot(N,V)),2.));rL=mix(.20+.34*b.r,.9,sn);sssThin=mix(.10,.26,sn);hB=a.r*1.9+b.r*.55+bd*.5;
          #ifdef CAVE
          float up=vG.x;sn*=1.-up;kI=1.-sn;vec3 d1=mix(T3(p.xy*vec2(.37,.31)),T3(p.zy*vec2(.37,.31)+.2),fx);hB=mix(hB,a.r*1.4+(1.-abs(b.g*2.-1.))*.75+(1.-abs(d1.r*2.-1.))*.22*nr,up);bc=mix(bc,mix(vec3(.035,.20,.38),vec3(.42,.72,.86),k*.55+vG.y*.45),up);bc=mix(bc,vec3(.80,.92,.98),up*cr*.5);rL=mix(rL,.10+.22*b.r,up);
          #endif
          #else
          float by=p.y*.36+c.r*2.2+a.g*1.8,led=smoothstep(.0,.12,fract(by))*smoothstep(.48,.26,fract(by));kI=0.;glw=0.; // rock: beds, cracks, lichen, and snow on every ledge
          bc=mix(vec3(.050,.053,.062),vec3(.255,.243,.235),clamp(a.g*.9+b.r*.9-.45,0.,1.));bc=mix(bc,vec3(.30,.215,.14)*(.5+b.g),smoothstep(.56,.72,c.g*.5+a.r*.5)*.5);bc*=mix(1.,.45,smoothstep(.05,.0,abs(b.r-.5))*md);bc*=.80+.36*fract(sin(floor(by)*12.99)*43758.5);
          sn=max(sn,led*smoothstep(.05,.45,N.y+(b.g-.5)*.4)*.85);rL=mix(.82,.92,sn);sssThin=.22*sn;hB=(a.r*1.5+b.g*.6)*(1.-sn*.7);
          #endif
          #ifdef FINE
          { vec3 k1=texture2D(cT,p.xz*.31).xyz,kf=mix(texture2D(cT,p.xy*.33).xyz,texture2D(cT,p.zy*.33).xyz,fx);lN=mix(vec3((1.-fx)*(kf.x-.5),kf.y-.5,fx*(kf.x-.5))*(kI>.5?.7:2.2),vec3(k1.x-.5,0.,k1.y-.5)*1.4,sn)*md;bc*=mix(1.,mix(.78,1.08,smoothstep(.2,.65,kf.z)),nr*(1.-kI*.6)); }
          #endif
          diffuseColor.rgb=mix(bc,sc,sn); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rL,.05,1.);')
      .replace('#include <normal_fragment_maps>', '{vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition),r1=cross(Y,normal),r2=cross(normal,X);float D=dot(X,r1);vec3 gd=sign(D)*(dFdx(hB)*r1+dFdy(hB)*r2);normal=normalize((abs(D)+1e-11)*normal-gd*.8);normal=normalize(normal+(viewMatrix*vec4(lN,0.)).xyz);}')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if defined( ICE ) && NUM_DIR_LIGHTS > 0
        { float back=pow(max(-dot(geometryViewDir,directionalLights[0].direction),0.),2.);reflectedLight.directDiffuse+=directionalLights[0].color*townS*kI*glw*vec3(.030,.135,.20)*(.10+.62*back) // the sun behind it lights it up from within
          #ifdef CAVE
          *(1.-vG.x);reflectedLight.directDiffuse+=vG.x*mix(vec3(.006,.036,.075),vec3(.155,.41,.53),vG.y*vG.y)*(.30+1.05*glw)
          #endif
          ; }
        #endif`);
  };
  return m;
}

// ---------- the forest: full trees by the piste, plain cones on the slopes, and simpler ones the further off they stand
function cone(leaf = [0.075, 0.115, 0.105]) { // ten triangles
  const P = [], N = [], C = [], put = (y0, R, y1, k) => { for (let i = 0; i < 5; i++) { const a = (i + k) / 5 * 6.2832, b = (i + 1 + k) / 5 * 6.2832, m = (a + b) / 2, s = [0.62, 0.30, 0.52, 0.22, 0.44][i]; for (const [x, y, z, q] of [[0, y1, 0, m], [Math.sin(b) * R, y0, Math.cos(b) * R, b], [Math.sin(a) * R, y0, Math.cos(a) * R, a]]) { P.push(x, y, z); N.push(Math.sin(q) * 0.9, 0.44, Math.cos(q) * 0.9); C.push(...leaf.map((v, j) => lerp(v, [0.74, 0.81, 0.90][j], s * (y === y0 ? 0.75 : 1)))); } } }; put(0.5, 1.75, 5.0, 0); put(3.1, 1.15, 7.5, 0.5);
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('color', F(C, 3)); g.setAttribute('uv', F(new Float32Array(P.length / 3 * 2), 2)); return g;
}
export function* forest(W) {
  const t = W.track, SL = W.slope, Q = W.Q, r = TX.rng(4021), v = new Float32Array(13), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), c = new THREE.Color(), hi = Q.density > 0.9, lo = Q.density < 0.5; let made = 0;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), G = [treeGeo(6, 7, true, 0.86), treeGeo(4, 5, false, 0.80), cone()];
  const plant = (L, a, b, near) => { if (!L.length) return; for (let i = L.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; } // in no order, so that leaving out the last ones thins the wood evenly
    const m = new THREE.InstancedMesh(G[near ? 0 : 1], mat, L.length), o = new V3(Math.round(L[0][0]), Math.round(L[0][1]), Math.round(L[0][2])); m.position.copy(o); L.forEach((p, i) => { const k = p[3], g = 0.70 + r() * 0.42; q.setFromEuler(E.set((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06)); M.compose(new V3(p[0] - o.x, p[1] - 0.25 - o.y, p[2] - o.z), q, new V3(k * (0.82 + r() * 0.30), k * (0.95 + r() * 0.45), k * (0.82 + r() * 0.30))); m.setMatrixAt(i, M); m.setColorAt(i, c.setRGB(g, g * (0.97 + r() * 0.06), g)); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = near && !lo;
    const n = L.length, D = near ? (hi ? [420, 1000] : lo ? [130, 420] : [280, 700]) : [-1, hi ? 800 : lo ? 200 : 460]; W.part(m, a, b, 2900, (d) => { const g = d < D[0] ? G[0] : d < D[1] ? G[1] : G[2]; if (m.geometry !== g) m.geometry = g; m.count = Math.ceil(n * lerp(1, 0.45, smooth(900, 2500, d))); m.castShadow = near && !lo && d < 90; }); if (++made % 10 === 0) return true; };
  const free = (x, z, k) => !W.keep.some((o) => Math.abs(o[1] - z) < o[2] + k && Math.hypot(o[0] - x, o[1] - z) < o[2] + k), size = () => 0.85 + r() ** 1.6 * 1.25;
  // beside the piste, both sides together, in pieces of 160 m
  const i0 = t.ix(t.s0 + 6700 / 2); for (let a = i0; a < t.n; a += 80) { const b = Math.min(t.n, a + 80), L = [], N = Math.round((b - a) * 2 * 40 / 34 * (0.30 + 0.70 * Q.density)); for (const g of [1, -1]) for (let k = 0; k < N; k++) { const i = a + Math.floor(r() * (b - a)), e = 5.6 + 40 * r() ** 1.25; SL.row(i, v); const wd = v[11] * (e < 9 ? 0.55 : 1); if (r() > wd || vnoise(i * 0.021 + g * 7, e * 0.05 + 3) < 0.36 - v[11] * 0.16) continue; const d = g * (t.w[i] + e), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, o = SL.find(x, z, {}); if (o.e < 5.4 || !free(x, z, 2)) continue; const s = size() * (e < 10 ? 0.8 : 1), y = SL.at(x, z, o); L.push([x, y, z, s]); if (e < 30) W.block(x, z, 1.35 * s, y + 7.5 * s, y + 0.9 * s); } if (plant(L, a, b, true)) yield 'Forest'; }
  // the slopes above and below, in strips across the fall of the hill, each side by itself
  const z0 = t.pz[i0], z1 = t.pz[t.n - 1] - 900, line = {}; for (let z = z0; z > z1; z -= 260) for (const g of [1, -1]) { const L = [], N = Math.round(260 * 350 / 74 * (0.12 + 0.88 * Q.density)); let lo2 = 1e9, hi2 = -1e9; for (let k = 0; k < N; k++) { const zz = z - r() * 260, i = SL.level(zz), j = clamp(Math.round(i), 0, t.n - 1); SL.row(i, v); if (r() > v[11]) continue; SL.line(i, line); const x = line.x + g * (t.w[j] + 45 + r() * 330) / Math.max(0.42, SL.cs[j]), o = SL.find(x, zz, {}); if (o.e < 45 && Math.abs(o.off) < 4) continue; if (vnoise(x * 0.012 + 5, zz * 0.012) < 0.30 - v[11] * 0.12 || !free(x, zz, 3)) continue; lo2 = Math.min(lo2, j); hi2 = Math.max(hi2, j); L.push([x, SL.at(x, zz), zz, size() * 1.12]); } if (plant(L, lo2, hi2, false)) yield 'Forest'; }
}

// ---------- blocks with corners and cracks: towers of ice, and rocks
function tower(seed, R = 9, C = 13) { // one unit high, about one wide
  const r = TX.rng(seed), a = 0.42 + r() * 0.14, b = 0.30 + r() * 0.16, n = 3.4 + r() * 2.6, tw = (r() - 0.5) * 0.5, lx = (r() - 0.5) * 0.36, lz = (r() - 0.5) * 0.30, notch = [0.25 + r() * 0.2, 0.55 + r() * 0.25], s = new Shell(), tilt = [(r() - 0.5) * 0.30, (r() - 0.5) * 0.30], top = 0.66 + r() * 0.2;
  const at = (y, c, k = 1) => { const q = (c % (C - 1)) / (C - 1) * 6.2832, u = Math.cos(q), w = Math.sin(q), g = q + tw * y, ra = 1 / (Math.abs(u / a) ** n + Math.abs(w / b) ** n) ** (1 / n), cr = 1 - Math.abs(vnoise(u * 2.2 + seed, w * 2.2 + y * 0.9) * 2 - 1), rr = ra * k * lerp(1.12, top, y) * (1 - 0.17 * cr) * (1 - 0.07 * (y > notch[0] ? 1 : 0) - 0.09 * (y > notch[1] ? 1 : 0)) + (vnoise(u * 5 + seed * 3, w * 5 + y * 7) - 0.5) * 0.07; return [Math.cos(g) * rr + lx * y * y, y * (1 + tilt[0] * Math.cos(g) * rr * 2 + tilt[1] * Math.sin(g) * rr * 2), Math.sin(g) * rr + lz * y * y]; };
  s.sheet(R + 3, C, (j, c) => { if (j < R) return at(j ? (j - 0.4 + 0.5 * vnoise(j * 3.1, seed)) / (R - 1) : -0.12, c); const k = [0.72, 0.36, 0.001][j - R], p = at(1, c, k); p[1] += (vnoise(p[0] * 4 + seed, p[2] * 4) - 0.35) * 0.16 * (j - R + 1) / 2; return p; }, (p) => [p[0] - lx * p[1] * p[1], p[1] > 0.93 ? 1 : 0, p[2] - lz * p[1] * p[1]]);
  const g = s.geo().toNonIndexed(); g.computeVertexNormals(); g.deleteAttribute('aG'); return g; // hard edges: broken, not poured
}
function boulder(seed, fine) {
  const g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + fbm(x * 0.9 + seed, z * 0.9 + y * 1.3 + seed * 2, 3) * 0.62 - 0.10 * (1 - Math.abs(vnoise(x * 2 + y + seed, z * 2 - y) * 2 - 1)), m = Math.max(Math.abs(x), Math.abs(y) * 1.1, Math.abs(z)); const q = k * lerp(1, 0.80 / m, 0.55); p.setXYZ(i, x * q, Math.max(-0.45, y * q * 0.82), z * q); } g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
// many blocks as one mesh
function bake(L) { let n = 0; for (const [g] of L) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = new V3(), k = new THREE.Matrix3(); let o = 0; for (const [g, M] of L) { const p = g.attributes.position, q = g.attributes.normal; k.getNormalMatrix(M); for (let i = 0; i < p.count; i++, o++) { v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, o * 3); v.fromBufferAttribute(q, i).applyMatrix3(k).normalize().toArray(N, o * 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g; }

export function* towers(W) {
  const t = W.track, SL = W.slope, r = TX.rng(733), G = [11, 23, 37, 41, 59, 67].map((s) => tower(s)), H = [5, 17, 29, 31].map((s) => tower(s, 3, 8)), mat = W.iceMat = cragMat(W, { ice: true }), q = new THREE.Quaternion(), E = new THREE.Euler(), D = W.Q.density, all = [];
  const set = (m, side, e, h, w, sink = 0.10) => { const s = (t.s0 + m / 2) * t.ds, i = t.ix(Math.round(s / t.ds)), d = side * (t.w[i] + e), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, o = SL.find(x, z, {}); if (o.e < w * 0.55 + 1.9 || all.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + w) * 0.42)) return; const y = SL.at(x, z, o) - h * sink; all.push([x, z, w]); q.setFromEuler(E.set((r() - 0.5) * 0.16, r() * 6.28, (r() - 0.5) * 0.16)); const M = new THREE.Matrix4().compose(new V3(x, y, z), q, new V3(w, h, w * (0.8 + r() * 0.5))); W.block(x, z, w * 0.52, y + h, -1e9); return [w < 4.5 ? H[r() * 4 | 0] : G[r() * 6 | 0], M]; };
  for (let a = 1500; a < 2960; a += 240) { const L = [], put = (...k) => { const o = set(...k); if (o) L.push(o); }, near = (m) => m > 2378 && m < 2716;
    for (const g of [1, -1]) { for (let m = a + r() * 14; m < Math.min(a + 240, 2940); m += 9 + r() * 24) { if (near(m)) continue; const thin = m < 1580 || m > 2730 ? 0.45 : 1; if (r() > thin) continue; const w = 5 + r() * 8, h = 7 + r() ** 1.4 * 17; put(m, g, w * 0.55 + 2.2 + r() * 8, h, w); if (r() < 0.75) { const w2 = 8 + r() * 12; put(m + r() * 12, g, 20 + r() * 34, 11 + r() * 20, w2); } if (r() < 0.5 * D + 0.2) { const w3 = 12 + r() * 16; put(m + r() * 14, g, 58 + r() * 70, 14 + r() * 24, w3); } }
      for (let m = a; m < a + 240; m += (3 + r() * 9) / (0.4 + 0.6 * D)) { if (near(m)) continue; const w = 0.7 + r() * r() * 3; put(m, g, w * 0.6 + 2.0 + r() * r() * 26, w * (0.6 + r() * 0.7), w, 0.2); } }
    if (L.length) settle(W, bake(L), mat, t.ix(t.s0 + a / 2), t.ix(t.s0 + (a + 240) / 2)); yield 'Ice'; }
}
export function* boulders(W) {
  const t = W.track, SL = W.slope, r = TX.rng(977), v = new Float32Array(13), G = [3, 8, 14].map((s) => [boulder(s, 2), boulder(s, 1)]), mat = W.rockMat = cragMat(W), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(); let made = 0;
  for (let a = 0; a < t.n; a += 160) { const L = []; SL.row(a + 80, v); const N = Math.round(150 * v[8] * (0.35 + 0.65 * W.Q.density)); for (const g of [1, -1]) for (let k = 0; k < N; k++) { const i = Math.min(t.n - 1, a + Math.floor(r() * 160)), m = (i - t.s0) * 2; if (m > 1560 && m < 2830 || m < 20 && m > -90) continue; const e = 3.0 + r() ** 2.2 * 95, s = (0.35 + r() ** 3 * 2.4) * (1 + e * 0.022), d = g * (t.w[i] + e + s), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, o = SL.find(x, z, {}); if (o.e < 2.4 + s * 0.8 || vnoise(x * 0.021 + 3, z * 0.021) < 0.44 || W.keep.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + s)) continue; const y = SL.at(x, z, o), T = SL.tilt(x, z, 1.5); if (Math.hypot(T[0], T[1]) > 0.72) continue; L.push([x, y - s * 0.22, z, s]); if (s > 1.1) W.block(x, z, s, y + s * 0.8, -1e9); }
    if (!L.length) continue; const A = G[made++ % 3], m = new THREE.InstancedMesh(A[0], mat, L.length), c = [Math.round(L[0][0]), Math.round(L[0][1]), Math.round(L[0][2])]; m.position.set(...c); L.forEach(([x, y, z, s], i) => { q.setFromEuler(E.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5)); M.compose(new V3(x - c[0], y - c[1], z - c[2]), q, new V3(s * (0.8 + r() * 0.6), s * (0.7 + r() * 0.7), s * (0.8 + r() * 0.6))); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; W.part(m, a, Math.min(t.n - 1, a + 160), 2600, (d) => { m.castShadow = d < 120; const g = A[d < 260 ? 0 : 1]; if (m.geometry !== g) m.geometry = g; }); if (made % 8 === 0) yield 'Rocks'; }
}

// ---------- the tunnel through the glacier. Worked out before anything is drawn, because the light has to know about it.
export function planTunnel(W, mA = 2392, mB = 2706) {
  const t = W.track, a = t.s0 + mA / 2, b = t.s0 + mB / 2, L = Math.hypot(t.px[b] - t.px[a], t.pz[b] - t.pz[a]), dx = (t.px[b] - t.px[a]) / L, dz = (t.pz[b] - t.pz[a]) / L; let off = 0; for (let i = a; i <= b; i++) off = Math.max(off, Math.abs((t.px[i] - t.px[a]) * dz - (t.pz[i] - t.pz[a]) * dx));
  const C = W.tunnel = { a, b, mA, mB, holes: [] }; Object.assign(CAVE.A, { x: t.px[a], y: t.pz[a], z: dx, w: dz }); Object.assign(CAVE.B, { x: L, y: t.w[a] + 3.2 + off, z: t.py[a], w: (t.py[b] - t.py[a]) / L }); CAVE.H.fill(0);
  C.frame = (m) => { const s = t.s0 + m / 2, i = clamp(Math.floor(s), 0, t.n - 2), f = s - i; return { x: lerp(t.px[i], t.px[i + 1], f), y: lerp(t.py[i], t.py[i + 1], f), z: lerp(t.pz[i], t.pz[i + 1], f), tx: t.tx[i], tz: t.tz[i], w: t.w[i] }; };
  const flare = (m) => smooth(16, 0, Math.min(m - mA, mB - m)), lay = (F, d, y) => [F.x + F.tz * d, F.y + y, F.z - F.tx * d];
  C.inner = (m, q) => { const F = C.frame(m), c = Math.cos(q), s = Math.max(0, Math.sin(q)), H = 10.9 + 1.7 * vnoise(m * 0.024, 7) + flare(m) * 1.6, w = F.w + 2.1, n = (fbm(m * 0.085, q * 2.6 + 11, 3) - 0.47) * 3.6 * smooth(0, 0.5, s); return lay(F, Math.sign(c) * Math.abs(c) ** 0.80 * (w - n * 0.7), 0.4 + (H - 0.4 - n) * s ** 0.72); };
  C.outer = (m, q) => { const F = C.frame(m), c = Math.cos(q), s = Math.max(0, Math.sin(q)), H = 14.4 + 1.7 * vnoise(m * 0.024, 7) + flare(m) * 1.9 + (fbm(m * 0.05, q * 2 + 3, 3) - 0.5) * 2.6 * s; return lay(F, Math.sign(c) * Math.abs(c) ** 0.62 * (F.w + 11.5), -1.5 + (H + 1.5) * s ** 0.5); };
  // the sun stands low, so each shaft leans towards it: its upper end lies where the light comes from
  const sun = W.sun, k = 1 / sun.y, solve = (P, m, q) => { let best = [1e9, m, q]; for (let s = 1; s > 0.01; s *= 0.62) { const [, a, b] = best; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const u = a + i * s * 5, v = b + j * s * 0.35, o = C.outer(u, v), d = Math.hypot(o[0] - P[0], o[1] - P[1], o[2] - P[2]); if (d < best[0]) best = [d, u, v]; } } return best; };
  [[2438, 1.72, 3.5], [2497, 1.95, 2.9], [2549, 1.60, 4.0], [2612, 1.86, 3.1], [2663, 1.70, 3.4]].forEach(([m, q, R], n) => { const P = C.inner(m, q); let T = 4; for (let g = 0; g < 4; g++) { const X = [P[0] + sun.x * k * T, P[1] + T, P[2] + sun.z * k * T], b = solve(X, m + 5, q), o = C.outer(b[1], b[2]); T = clamp(T + (o[1] - X[1]) * 0.8, 1.5, 8); C.holes[n] = { m, q, R, P, m2: b[1], q2: b[2] }; } CAVE.H.set([P[0], P[1], P[2], R], n * 4); });
}
const NR = 2, NC = 3; // the cells left out for a hole
export function tunnel(W) {
  const C = W.tunnel, t = W.track, S = new Shell(), rows = Math.round((C.mB - C.mA) / 2) + 1, cols = 31, dq = Math.PI / (cols - 1), mat = cragMat(W, { ice: true, cave: true }), r = TX.rng(88), mid = (m) => { const F = C.frame(m); return [F.x, F.y + 4, F.z]; }, near = (p) => { let k = -1e9; for (const h of C.holes) k = Math.max(k, -Math.hypot(p[0] - h.P[0], p[1] - h.P[1], p[2] - h.P[2])); return k; };
  const day = (p, m) => clamp(0.95 * Math.exp((near(p) + 2.5) / 9) + 0.9 * Math.exp(-(Math.min(m - C.mA, C.mB - m)) / 26) + 0.10, 0, 1);
  // Holes: the points around one are drawn out from its middle until the cells left out make a round opening.
  const shell = (fn, key, inside) => { const H = C.holes.map((h) => { const m = h['m' + key], q = h['q' + key], A = fn(m, q - 0.05), B = fn(m, q + 0.05), arc = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / 0.1, r0 = clamp(Math.round((m - C.mA) / 2) - NR / 2, 4, rows - 8), c0 = clamp(Math.round(q / dq - NC / 2), 2, cols - 6); return { m, q, arc, r0, c0, R: h.R * (inside ? 1 : 1.12), h }; });
    const f = (j, c) => { let m = C.mA + j * 2, q = c * dq; for (const o of H) { const u = (j - o.r0 - NR / 2) * 2, w = (c - o.c0 - NC / 2) * dq * o.arc, k = Math.max(Math.abs(u) / NR, Math.abs(w) / (NC / 2 * dq * o.arc)), Q = 4.4; if (k >= Q || k < 0.99) continue; const l = Math.hypot(u, w), g = clamp((k - 1) / (Q - 1), 0, 1), b = smooth(0, 1, g), rr = lerp(o.R * (0.92 + 0.18 * vnoise(j * 1.7 + o.r0, c * 1.3)), l * Q / k, g); m = lerp(o.m, C.mA + (o.r0 + NR / 2) * 2, b) + u / l * rr; q = lerp(o.q, (o.c0 + NC / 2) * dq, b) + w / l * rr / o.arc; } m = clamp(m, C.mA, C.mB); q = clamp(q, 0, Math.PI); const p = fn(m, q); return [...p, inside ? 1 : 0, inside ? day(p, m) : 1]; };
    const o = S.sheet(rows, cols, f, (p) => { const F = mid(C.mA + 2 * clamp(Math.round(W.slope.level(p[2]) - C.a), 0, rows - 1)), g = inside ? -1 : 1; return [(p[0] - F[0]) * g, (p[1] - F[1]) * g, (p[2] - F[2]) * g * 0.1]; }, (j, c) => H.some((h) => j >= h.r0 && j < h.r0 + NR && c >= h.c0 && c < h.c0 + NC));
    return H.map((h) => { const L = [], at = (j, c) => { const v = (o + j * cols + c) * 3; return [S.p[v], S.p[v + 1], S.p[v + 2]]; }; for (let c = 0; c < NC; c++) L.push(at(h.r0, h.c0 + c)); for (let j = 0; j < NR; j++) L.push(at(h.r0 + j, h.c0 + NC)); for (let c = NC; c > 0; c--) L.push(at(h.r0 + NR, h.c0 + c)); for (let j = NR; j > 0; j--) L.push(at(h.r0 + j, h.c0)); L.push(L[0]); return L; }); };
  const A = shell(C.inner, '', true), B = shell(C.outer, '2', false);
  A.forEach((L, n) => { const M = B[n], c = [0, 1, 2].map((k) => (L.reduce((s, p) => s + p[k], 0) + M.reduce((s, p) => s + p[k], 0)) / (L.length * 2)); S.sheet(4, L.length, (j, k) => { const u = j / 3, w = j === 1 || j === 2 ? (vnoise((k % (L.length - 1)) * 2.1 + n * 5, j * 1.9) - 0.5) * 0.12 : 0; return [...[0, 1, 2].map((q) => { const v = lerp(L[k][q], M[k][q], u); return v + w * (v - c[q]); }), 1, 0.75 + 0.25 * u]; }, (p) => [c[0] - p[0], c[1] - p[1], c[2] - p[2]]); }); // the walls of the shafts
  for (const [m, g] of [[C.mA, -1], [C.mB, 1]]) { const F = C.frame(m); S.sheet(6, cols, (j, c) => { const u = j / 5, P = C.inner(m, c * dq), O = C.outer(m, c * dq), s = g * Math.sin(u * Math.PI) * (1.5 + 2.6 * vnoise(c * 0.8, j * 0.7 + m)); return [lerp(P[0], O[0], u) + F.tx * s, lerp(P[1], O[1], u), lerp(P[2], O[2], u) + F.tz * s, 0, 1]; }, () => [F.tx * g, 0.2, F.tz * g]); } // the two mouths
  const m1 = settle(W, S.geo(), mat, C.a, C.b); m1.material.shadowSide = THREE.DoubleSide;
  // icicles round the mouths and the holes
  { const I = [], spike = new THREE.ConeGeometry(1, 1, 5, 1, true).rotateX(Math.PI).translate(0, -0.5, 0).toNonIndexed(), drop = (P, l) => { const w = 0.05 + l * 0.055; I.push([spike, new THREE.Matrix4().compose(new V3(P[0], P[1] + 0.15, P[2]), new THREE.Quaternion(), new V3(w, l, w))]); };
    for (const [m, g] of [[C.mA, -1], [C.mB, 1]]) for (let k = 0; k < 80; k++) { const q = 0.35 + r() * 2.44, P = C.inner(m - g * r() * 1.2, q); drop(P, 0.3 + r() ** 2.2 * 2.6 * Math.sin(q)); } A.forEach((L) => L.forEach((p) => { for (let k = 0; k < 3; k++) drop([p[0] + (r() - 0.5) * 0.9, p[1] + 0.05, p[2] + (r() - 0.5) * 0.9], 0.3 + r() * r() * 1.9); })); if (I.length) settle(W, bake(I), W.iceMat || cragMat(W, { ice: true }), C.a, C.b, { cast: false }); }
  // shafts of light
  { const P = [], N = [], U = [], I = [], sun = W.sun; A.forEach((L, n) => { const c = [0, 1, 2].map((k) => L.slice(0, -1).reduce((s, p) => s + p[k], 0) / (L.length - 1)), len = 30, base = P.length / 3; L.forEach((p, i) => { const o = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], a = o[0] * sun.x + o[1] * sun.y + o[2] * sun.z, w = new V3(o[0] - sun.x * a, o[1] - sun.y * a, o[2] - sun.z * a).normalize(); for (const v of [0, 1]) { P.push(p[0] - sun.x * len * v, p[1] - sun.y * len * v, p[2] - sun.z * len * v); N.push(w.x, w.y, w.z); U.push(i / (L.length - 1) + n, v); } if (i) { const a = base + i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } }); });
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { t: { value: 0 }, nT: { value: W.noise }, k: { value: W.Q.fine ? 0.25 : 0.27 } }, vertexShader: 'varying vec3 n,w;varying vec2 u;void main(){u=uv;n=normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: 'uniform sampler2D nT;uniform float t,k;varying vec3 n,w;varying vec2 u;void main(){vec3 V=normalize(cameraPosition-w);float d=length(cameraPosition-w),f=abs(dot(normalize(n),V));f=smoothstep(.0,.95,f);float s=texture2D(nT,vec2(w.x*.05+w.z*.05,w.y*.03)+t*vec2(.010,.022)).g;float a=f*f*f*(.25+1.3*s)*exp(-u.y*2.6)*smoothstep(1.,.7,u.y)*smoothstep(1.5,9.,d)*k;gl_FragColor=vec4(vec3(1.,.93,.80)*a*1.6,0.);\n}' }); // Low adds this to the finished picture, so it must not be brightened for the screen a second time
    const o = settle(W, g, m, C.a, C.b, { cast: false, take: false, reach: 400 }); o.renderOrder = 4; W.anim.push((tt) => { m.uniforms.t.value = tt; }); }
  for (let m = C.mA + 4; m < C.mB; m += 9) { const F = C.frame(m); W.block(F.x, F.z, 14, F.y + 17, F.y + 10.6); }
}

// ---------- the natural arch over the cleft, drawn with the same rock as the walls it joins
export function arch(W, m = 3952) {
  const t = W.track, i = t.ix(t.s0 + m / 2), S = new Shell(), U = 46, C = 21, X = [t.tz[i], -t.tx[i]], Z = [t.tx[i], t.tz[i]], s = i * t.ds, aG = [], half = t.w[i] + 46;
  S.sheet(U + 1, C, (j, c) => { const u = j / U * 2 - 1, q = c / (C - 1) * 6.2832, k = Math.abs(u), n = 1 - Math.abs(fbm(u * 3.1 + 4, Math.cos(q) * 0.9 + 2, 3) * 2 - 1), a = 5.4 + 10 * k ** 2.0 + 2.6 * n + 1.9 * vnoise(u * 9, Math.cos(q) * 1.7 + 6) + 1.1 * vnoise(u * 23 + 4, Math.sin(q) * 3 + 9), b = 8.2 + 8.5 * k ** 1.8 + 2.8 * vnoise(u * 6 + 9, Math.sin(q) * 2 + 3) + 1.4 * vnoise(u * 19, Math.sin(q) * 4 + 13), y = 33 - 15 * k ** 2.6 + 4.5 * u + a * (Math.sin(q) > 0 ? 0.80 : 1.0) * Math.sin(q) * (1 + 0.25 * n), z = b * Math.sign(Math.cos(q)) * Math.abs(Math.cos(q)) ** 0.75 + 5 * u, d = u * half; return [t.px[i] + X[0] * d + Z[0] * z, t.py[i] + y, t.pz[i] + X[1] * d + Z[1] * z]; }, (p) => { const d = (p[0] - t.px[i]) * X[0] + (p[2] - t.pz[i]) * X[1], u = clamp(d / half, -1, 1), z = (p[0] - t.px[i]) * Z[0] + (p[2] - t.pz[i]) * Z[1]; return [Z[0] * (z - 5 * u), p[1] - t.py[i] - (33 - 15 * Math.abs(u) ** 2.6 + 4.5 * u), Z[1] * (z - 5 * u)]; });
  const g = S.geo(), n = g.attributes.position.count, E = new Float32Array(n * 2), N = g.attributes.normal; { const w = U + 1; for (let j = 0; j < w; j++) { const a = j * C, b = a + C - 1, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const v of [a, b]) N.setXYZ(v, x / l, y / l, z / l); } } for (let v = 0; v < n; v++) { aG.push(1, 0, 0, 1); E[v * 2] = 60; E[v * 2 + 1] = s; } g.setAttribute('aG', new THREE.Float32BufferAttribute(aG, 4)); g.setAttribute('aE', new THREE.BufferAttribute(E, 2)); settle(W, g, W.landMat, i - 6, i + 6);
  for (let d = -20; d <= 20; d += 7) W.block(t.px[i] + X[0] * d, t.pz[i] + X[1] * d, 7.5, t.py[i] + 37, t.py[i] + 25);
}
