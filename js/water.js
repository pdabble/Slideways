// Streams, the waterfall and the pond: where the water lies, how it looks, and the waves the cars push through it.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { vnoise, fbm } from './track.js';
import * as TX from './textures.js';
import { detail } from './render.js';
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- layout: runs before the ground is shaped, because the stream cuts into it
export function layStream(W) {
  const t = W.track, def = t.def.stream; W.flow = null; W.flowAt = () => null; W.ponds = [];
  for (const w of t.water) if (w.r) { const s = w.r; W.ponds.push({ x: w.x, z: w.z, y: w.level, r: s, edge: (a) => s * (0.90 + 0.22 * vnoise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7 + 9) + 0.10 * vnoise(Math.cos(a) * 5 + 2, Math.sin(a) * 5)), w }); }
  if (!def) return;
  const val = (y, x, z) => (typeof y === 'number' ? y : y == null ? W.lie(x, z) - 0.9 : t.water[+y[1]].level + (+y.slice(2) || 0)), C = def.pts.map(([x, z, y, hw]) => ({ x, z, y: val(y, x, z), hw: hw ?? def.hw })); for (let i = 1; i < C.length; i++) C[i].y = Math.min(C[i].y, C[i - 1].y - (i === 1 ? 0.2 : 0));
  const S = [], cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); let s = 0;
  for (let i = 0; i < C.length - 1; i++) {
    const a = C[Math.max(0, i - 1)], b = C[i], c = C[i + 1], d = C[Math.min(C.length - 1, i + 2)], drop = b.y - c.y, len = Math.hypot(c.x - b.x, c.z - b.z), fall = drop > len * 1.2, ford = t.water.some((w) => Math.hypot(w.x - (b.x + c.x) / 2, w.z - (b.z + c.z) / 2) < 14), st = fall ? 0.3 : ford ? 0.35 : 0.8, m = Math.max(1, Math.round(Math.hypot(len, drop) / st));
    for (let k = 0; k < m; k++) { const u = k / m, x = cr(a.x, b.x, c.x, d.x, u), z = cr(a.z, b.z, c.z, d.z, u); // a waterfall is a parabola; elsewhere the bed goes down in small steps
      const steps = fall ? u * u : clamp(u + Math.sin(u * len * 1.05) * 0.035 * Math.min(1, drop) * Math.min(1, u * 6, (1 - u) * 6), 0, 1); S.push({ x, z, y: b.y - drop * steps, hw: lerp(b.hw, c.hw, u), fall, ford: 0.5 + 1.6 * smooth(15, 9, Math.min(...t.water.map((w) => Math.hypot(w.x - x, w.z - z)))), slope: fall ? 9 : drop / len, s: 0 }); }
  }
  const foot = S.findLast((p) => p.fall); for (const p of S) { for (const w of t.water) p.hw = lerp(p.hw, Math.max(p.hw, w.half), smooth(12, 6, Math.hypot(w.x - p.x, w.z - p.z))); if (foot && !p.fall && p.z > foot.z) p.hw = lerp(p.hw, 5.4, smooth(13, 6, Math.hypot(foot.x - p.x, foot.z - p.z)) * smooth(-0.5, 3, p.z - foot.z)); } // wide where the road crosses, and in the pool under the fall
  for (let i = 0; i < S.length; i++) { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; S[i].dx = (b.x - a.x) / l; S[i].dz = (b.z - a.z) / l; if (i) s += Math.hypot(S[i].x - S[i - 1].x, S[i].y - S[i - 1].y, S[i].z - S[i - 1].z); S[i].s = s; }
  for (const p of S) { p.bank = p.fall ? 1.5 : 0.62 + Math.min(0.5, p.slope); p.speed = p.fall ? 6 : 0.9 + Math.min(2.4, p.slope * 6); p.foam = p.fall ? 2 : smooth(0.05, 0.34, p.slope) * 0.75; } const f0 = S.findIndex((p) => p.fall), f1 = S.length - 1 - [...S].reverse().findIndex((p) => p.fall);
  if (f0 >= 0) { const lip = S[f0], foot = S[f1]; for (const p of S) if (!p.fall) { const d = Math.hypot(p.x - foot.x, p.z - foot.z), below = p.s > foot.s; if (below) p.foam = Math.max(p.foam, smooth(9, 1.5, d) * 1.0); } W.fall = { lip, foot, h: lip.y - foot.y, x: (lip.x + foot.x) / 2, z: (lip.z + foot.z) / 2, i0: f0, i1: f1 }; W.flow = { S, gorge: [foot.x - 26, foot.x + 26, lip.z - 5, foot.z + 22] }; } else W.flow = { S };
  const box = [1e9, -1e9, 1e9, -1e9]; for (const p of S) { box[0] = Math.min(box[0], p.x - 34); box[1] = Math.max(box[1], p.x + 34); box[2] = Math.min(box[2], p.z - 34); box[3] = Math.max(box[3], p.z + 34); } const near = S.filter((_, i) => i % 2 === 0 || S[i].fall), out = { d: 0, hw: 0, y: 0, bank: 0, deep: 0 };
  W.flowAt = (x, z) => { // nearest point of the stream; the answer is reused, so read it at once
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return null; let b = 1156, q = null; for (const p of near) { const dx = x - p.x, dz = z - p.z, d = dx * dx + dz * dz; if (d < b) { b = d; q = p; } } if (!q) return null;
    out.d = Math.sqrt(b); out.hw = q.hw; out.y = q.y; out.bank = q.bank; out.deep = q.fall ? 0.25 : 0.6; return out;
  };
}

// ---------- ripples: a small wave simulation in a texture, laid over whichever water is nearest
class Ripples {
  constructor(r, N) {
    this.r = r; this.N = N; const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }; this.a = new THREE.WebGLRenderTarget(N, N, o); this.b = new THREE.WebGLRenderTarget(N, N, o); this.acc = 0; this.at = null; this.idle = 9;
    this.W = Array.from({ length: 24 }, () => new THREE.Vector4()); this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: 1 / N }, w: { value: this.W }, n: { value: 0 }, adv: { value: new THREE.Vector2() }, k: { value: 0.1 }, clr: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float px,k,clr;uniform vec2 adv;uniform int n;uniform vec4 w[24];
        void main(){if(clr>.5){gl_FragColor=vec4(0.);return;}vec2 q=u-adv;vec4 c=texture2D(t,q); // red: height, green: speed, blue: foam
          float a=texture2D(t,q+vec2(px,0.)).x+texture2D(t,q-vec2(px,0.)).x+texture2D(t,q+vec2(0.,px)).x+texture2D(t,q-vec2(0.,px)).x,b=texture2D(t,q+vec2(px)).x+texture2D(t,q-vec2(px)).x+texture2D(t,q+vec2(px,-px)).x+texture2D(t,q+vec2(-px,px)).x;
          float v=(c.y+(a*.2+b*.05-c.x)*k)*.9935,h=(c.x+v)*.9985,f=c.z*.976;
          for(int i=0;i<24;i++){if(i>=n)break;vec2 d=(u-w[i].xy)/w[i].w;float g=exp(-dot(d,d));h+=w[i].z*g*(1.-1.35*dot(d,d));f+=abs(w[i].z)*g*5.5;}
          f+=smoothstep(.012,.05,abs(v))*.10;vec2 e=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.05),1.-u);h*=mix(.9,1.,e.x*e.y);gl_FragColor=vec4(clamp(h,-.5,.5),clamp(v,-.3,.3),min(f,1.3),1.);}` });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
  }
  #pass() { const r = this.r, was = r.getRenderTarget(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.mat.uniforms.t.value = this.a.texture; r.setRenderTarget(this.b); r.render(this.scene, this.cam); r.setRenderTarget(was); r.shadowMap.autoUpdate = au; [this.a, this.b] = [this.b, this.a]; }
  clear() { this.mat.uniforms.clr.value = 1; this.#pass(); this.#pass(); this.mat.uniforms.clr.value = 0; this.idle = 9; }
  step(dt, area, cars) {
    if (area !== this.at) { this.at = area; this.clear(); this.acc = 0; } const U = this.mat.uniforms, S = area.size; let n = 0;
    for (const c of cars) for (const w of c.wheels) { if (n >= 24 || !(w.wet > 0.01) || w.fz <= 0) continue; const x = (w.x - area.x) / S + 0.5, z = (w.z - area.z) / S + 0.5; if (x < 0.02 || x > 0.98 || z < 0.02 || z > 0.98) continue; const v = Math.min(c.speed + w.slipV * 0.4, 24); if (v < 0.25) continue; this.W[n++].set(x, z, -Math.min(0.055, 0.004 + v * 0.0030) * Math.min(1, w.wet * 5), (0.26 + v * 0.012) / S); }
    this.idle = n ? 0 : this.idle + dt; if (this.idle > 8) return; this.acc = Math.min(this.acc + dt, 0.05); U.n.value = n; const st = 1 / 60, co = area.wave * st / (S / this.N); U.k.value = Math.min(0.9, co * co * 3.2); U.adv.value.set(area.fx * st / S, area.fz * st / S); while (this.acc >= st) { this.acc -= st; this.#pass(); }
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}

// ---------- everything you can see
export class Water {
  constructor(W) {
    this.W = W; const Q = W.Q, t = W.track; this.group = new THREE.Group(); this.sim = new Ripples(W.renderer, Q.planar ? 384 : Q.post ? 256 : 128); this.R = { value: this.sim.a.texture }; this.uR = { value: new THREE.Vector4(0, 0, 1, 0) }; this.uT = { value: 0 }; this.flat = [];
    this.areas = t.water.map((w) => { const S = w.r ? w.r * 2.3 : 26, s = W.flow && !w.r ? W.flow.S.reduce((a, b) => (Math.hypot(b.x - w.x, b.z - w.z) < Math.hypot(a.x - w.x, a.z - w.z) ? b : a)) : null; return { x: w.x, z: w.z, size: S, wave: w.r ? 2.2 : 1.7, fx: s ? s.dx * s.speed : 0, fz: s ? s.dz * s.speed : 0, y: w.level }; });
    this.mat = this.#material(); if (W.flow) this.#stream(W.flow.S); for (const p of W.ponds) this.#pond(p); this.#rocks(); W.group.add(this.group);
  }
  // water over the ground at this point, road included
  #deep(x, z, y) { const W = this.W, t = W.track, q = W.near(x, z); let g; if (q.e < 0.1) { const o = t.project(x, z, q.i, (this.tmp ||= {})); g = t.baseHeight(o.i, o.f, o.d); } else g = W.floor(x, z, q); return clamp(y - g, -0.05, 1.4); }
  #mesh(pos, uv, F, D, idx, fall) { const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', A(pos, 3)); g.setAttribute('uv', A(uv, 2)); g.setAttribute('aF', A(F, 3)); g.setAttribute('aD', A(D, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); if (!fall) this.flat.push(m); return m; }
  #stream(S) {
    const C = 26, build = (a, b, opt = {}) => { const pos = [], uv = [], F = [], D = [], idx = [], off = opt.off || 0, wide = opt.wide ?? 1.04; let row = 0; for (let i = a; i <= b; i++, row++) { const p = S[i], nx = -p.dz, nz = p.dx; for (let j = 0; j <= C; j++) { const wd = opt.veil || p.fall ? 1 : 1 + p.ford / p.hw, u = (j / C * 2 - 1) * wide * wd, x = p.x + nx * u * p.hw + p.dx * off, z = p.z + nz * u * p.hw + p.dz * off, edge = 1 - u * u, rough = p.fall ? 0 : (vnoise(x * 0.9, z * 0.9) - 0.5) * 0.16 * Math.min(1, p.foam * 1.6) * Math.max(0, edge); pos.push(x + (p.fall ? p.dx * (vnoise(u * 5 + off * 9, p.s * 0.12) - 0.4) * 0.5 : 0), p.y + rough, z); uv.push(u * p.hw + off * 31, p.s); F.push(p.speed, p.foam + (opt.veil || 0), p.fall ? 0.1 : this.#deep(x, z, p.y)); D.push(p.dx, p.dz); if (i < b && j < C) { const k = row * (C + 1) + j; idx.push(k, k + 1, k + C + 1, k + 1, k + C + 2, k + C + 1); } } } return this.#mesh(pos, uv, F, D, idx, opt.veil); };
    const f = this.W.fall; build(0, S.length - 1); if (f) { build(f.i0, f.i1, { off: 0.42, wide: 0.86, veil: 1 }); build(f.i0, f.i1, { off: 0.8, wide: 0.55, veil: 1 }); }
    const g = this.group.children[0].geometry; if (g.attributes.normal.getY(4) < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) { const q = x[i]; x[i] = x[i + 1]; x[i + 1] = q; } g.computeVertexNormals(); }
  }
  #pond(p) { const st = this.W.Q.fine ? 0.4 : 0.7, R = p.r * 1.12, N = Math.ceil(R / st), pos = [], uv = [], F = [], D = [], idx = [], id = new Map(); for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) { const x = i * st, z = j * st, d = Math.hypot(x, z); if (d > R) continue; const e = p.edge(Math.atan2(z, x)); if (d > e + 1.6) continue; id.set(i * 4096 + j, pos.length / 3); pos.push(p.x + x, p.y, p.z + z); uv.push(p.x + x, p.z + z); F.push(0.12, 0, this.#deep(p.x + x, p.z + z, p.y)); D.push(0.8, 0.6); } for (const [k, a] of id) { const b = id.get(k + 4096), c = id.get(k + 1), d = id.get(k + 4097); if (b == null || c == null || d == null) continue; idx.push(a, c, b, b, c, d); } this.#mesh(pos, uv, F, D, idx); }
  // One material for all of it: a see-through surface over a stone bed, foam where it runs fast, and white water where it falls.
  #material() {
    const W = this.W, L = W.L, fine = W.Q.fine, m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.07, metalness: 0, envMapIntensity: L.env * 1.2, side: THREE.DoubleSide }), nT = (W.noise ||= TX.noiseTexture()); m.defines = fine ? { FINE: '' } : {}; this.waves = TX.snowNormal(256);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tR: this.R, uR: this.uR, uT: this.uT, uSh: { value: new THREE.Color().setRGB(...(W.look.props === 'cascade' ? [0.40, 0.44, 0.46] : [0.20, 0.175, 0.14])) }, nT: { value: nT }, wT: { value: this.waves }, gT: { value: TX.stoneTile() }, cT: { value: TX.causticTile() } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aF;attribute vec2 aD;varying vec3 vF;varying vec2 vD,vUv0;varying vec3 wP;uniform sampler2D tR;uniform vec4 uR;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=position;vF=aF;vD=aD;vUv0=uv;{vec2 q=(position.xz-uR.xy)*uR.z+.5;if(uR.w>.5&&aF.y<1.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)transformed.y+=clamp(textureLod(tR,q,0.).x,-.14,.22)*smoothstep(.0,.12,aF.z);}');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vF;varying vec2 vD,vUv0;varying vec3 wP;uniform sampler2D tR,nT,wT,gT,cT;uniform vec4 uR;uniform float uT;uniform vec3 uSh;float foam,fallK;vec3 wN;
          vec2 wav(vec2 p){return texture2D(wT,p).xy*2.-1.;}`)
        .replace('#include <map_fragment>', `
          fallK=clamp(vF.y-1.,0.,1.);float veil=step(2.5,vF.y);
          vec2 f=vec2(0.,vF.x),dw=normalize(vD+1e-5),ac=vec2(-dw.y,dw.x);float ph=uT*.55,p0=fract(ph),p1=fract(ph+.5),mx=abs(p0*2.-1.); // two copies of the waves, each carried along and swapped before it stretches
          vec2 b=vUv0,o0=f*p0/.55,o1=f*p1/.55+vec2(.37,.61);float st=mix(.16,.75,smoothstep(.1,2.2,vF.x));
          vec2 n1=mix(wav((b-o0)*.31),wav((b-o1)*.31),mx),n2=mix(wav((b-o0)*.93+.4),wav((b-o1)*.93+.7),mx),tilt=(n1*.65+n2*.45)*st;
          wN=normalize(vec3(ac.x*tilt.x+dw.x*tilt.y,1.,ac.y*tilt.x+dw.y*tilt.y));float fs=0.;vec2 q=(wP.xz-uR.xy)*uR.z+.5;
          if(uR.w>.5&&fallK<.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec4 c=texture2D(tR,q);float e=1./float(textureSize(tR,0).x);vec2 g=vec2(texture2D(tR,q+vec2(e,0.)).x-texture2D(tR,q-vec2(e,0.)).x,texture2D(tR,q+vec2(0.,e)).x-texture2D(tR,q-vec2(0.,e)).x)/(2.*e)*uR.z;wN=normalize(wN-vec3(g.x,0.,g.y)*1.15);fs=c.z;}
          vec3 V=normalize(cameraPosition-wP);float dp=max(vF.z,.02);vec2 rf=V.xz/max(V.y,.30)*dp*.62-wN.xz*dp*1.1; // where the bent line of sight meets the bed
          vec2 bp=wP.xz-rf;vec4 g1=texture2D(gT,bp*.30),g2=texture2D(gT,bp*.85+.3);vec3 bed=mix(vec3(.085,.080,.070),vec3(.40,.36,.30),g1.w*.65+g2.w*.35)*(.55+.45*g1.z);bed=mix(bed,bed*vec3(.72,.86,.60),smoothstep(.45,.7,texture2D(nT,bp*.06).g)*.7);
          #ifdef FINE
          float ca=min(texture2D(cT,bp*.21+uT*vec2(.030,.022)).r,texture2D(cT,mat2(.8,-.6,.6,.8)*bp*.27-uT*vec2(.024,.034)).r);bed*=.88+smoothstep(.2,.7,ca)*.42*smoothstep(1.0,.2,dp)*smoothstep(40.,10.,length(vViewPosition));
          #endif
          float lip=texture2D(nT,wP.xz*.33).g*.6+texture2D(nT,wP.xz*1.4).r*.4;float lp=clamp((lip-.30)*.40,0.,.16),sz=vF.z-lp;if(fallK<.5&&sz<.004)discard; // the water's edge follows every hollow
          bed=mix(bed,mix(uSh*(.75+.5*g2.z),bed,.25),smoothstep(.14,.0,sz));float path=dp*(1.+1./max(V.y,.25));vec3 tr=exp(-vec3(1.10,.62,.70)*path*1.05);vec3 w0=bed*tr+vec3(.016,.046,.050)*(1.-tr);
          vec2 fp=b-mix(o0,o1,step(.5,mx));float s1=mix(texture2D(nT,(b-o0)*vec2(.55,.22)).g,texture2D(nT,(b-o1)*vec2(.55,.22)).g,mx),s2=mix(texture2D(nT,(b-o0)*1.6).r,texture2D(nT,(b-o1)*1.6).r,mx);
          float shore=smoothstep(.05,.0,sz)*(1.-fallK);float s3=texture2D(nT,(b-mix(o0,o1,step(.5,mx)))*4.3+fs*.05).g;foam=smoothstep(.0,.20,min(vF.y,1.)*.82+min(fs,.9)*.72+shore*.22-(1.-(s1*.35+s2*.30+s3*.35))*1.02+.04);foam=clamp(foam*min(1.,vF.y*2.+fs*1.6+shore*.7),0.,1.)*(1.-fallK);
          vec3 cw=mix(w0,vec3(.78,.84,.87)*(.62+.45*s3),foam*.86);
          if(fallK>.5){ // threads of falling water, torn apart further down
            float x=vUv0.x,y=vUv0.y-uT*7.5,k=texture2D(nT,vec2(x*.62,y*.030)).g*.42+texture2D(nT,vec2(x*2.3+.3,y*.055)).r*.36+texture2D(nT,vec2(x*6.1+.7,y*.12)).b*.22,k2=texture2D(nT,vec2(x*3.4,y*.19+.5)).b;float sd=texture2D(nT,vec2(x*.31,vUv0.y*.10-uT*.62)).g;
            float cut=mix(.36,.50,veil)+(k2-.5)*.22+(sd-.5)*.45;if(k<cut)discard;float th=smoothstep(cut,cut+.20,k);cw=mix(vec3(.17,.25,.28),vec3(.86,.90,.92),clamp(th*.85+(k2-.35)*.35,0.,1.));foam=.55+.45*th;wN=normalize(vec3(ac.x*(k-.5)*3.+dw.x,.45+(k2-.5)*.6,ac.y*(k-.5)*3.+dw.y)); }
          diffuseColor.rgb=cw;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.82,foam);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz);')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=1.-(1.-foam)*.94*(1.-fallK); // smoothness, read by the reflection pass');
    };
    return m;
  }
  // boulders line the crossings, so there is something to see where the wall lets the stream through
  #rocks() {
    const W = this.W, t = W.track, r = TX.rng(t.def.seed * 7 + 3), Q = W.Q, list = [], put = (x, z, y, s, sq = 0.75) => { list.push([x, y, z, s, sq]); if (s > 1.1) W.solid.push([x, z, s, y + s * 0.6]); }, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color();
    for (const w of t.water) for (const sd of [1, -1]) { const N = Math.ceil((w.half + 1.6) / t.ds); if (w.r) continue; for (let s = -N; s <= N; s += 1.15) { const i = Math.round(w.i + s / t.ds + t.n) % t.n, d = sd * (t.w[i] + 0.72 + r() * 0.12), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d; put(x, z, w.level + 0.02 + r() * 0.12, 0.62 + r() * 0.20, 0.92); } }
    if (W.flow) { const S = W.flow.S, clear = (x, z, s) => W.near(x, z).e > s + 1.5; let next = 0; for (const p of S) { if (p.fall || p.s < next) continue; next = p.s + 0.7 + r() * 1.5; const big = W.fall && Math.hypot(p.x - W.fall.foot.x, p.z - W.fall.foot.z) < 13; for (const sd of [1, -1]) { if (r() < 0.25) continue; const s = 0.22 + r() ** 2.2 * (big ? 1.5 : 0.95), d = sd * (p.hw + (r() - 0.35) * 1.3), x = p.x - p.dz * d, z = p.z + p.dx * d; if (clear(x, z, s)) put(x, z, Math.max(p.y - s * 0.25, p.y - 0.1), s); } if (p.foam > 0.3 && r() < 0.5) { const d = (r() - 0.5) * p.hw * 1.5, s = 0.2 + r() * 0.45, x = p.x - p.dz * d, z = p.z + p.dx * d; if (clear(x, z, s)) put(x, z, p.y - s * 0.2, s); } } 
      if (W.fall) { const f = W.fall; for (let k = 0; k < 16; k++) { const a = (r() - 0.5) * 2.6, d = 3 + r() * 5, x = f.foot.x + Math.sin(a) * d, z = f.foot.z + Math.cos(a) * d * 0.5 - 0.6; put(x, z, f.foot.y - 0.2, 0.5 + r() * 1.1); } for (const s of [1, -1]) for (let k = 0; k < 4; k++) put(f.lip.x + s * (f.lip.hw + 0.5 + k * 1.0), f.lip.z + 0.3 + r() * 0.8, f.lip.y + 0.05 + k * 0.25, 0.7 + r() * 0.5); } }
    for (const p of W.ponds) for (let k = 0; k < 70; k++) { const a = r() * 6.283, R = p.edge(a), x = p.x + Math.cos(a) * (R + r() * 1.6 - 0.5), z = p.z + Math.sin(a) * (R + r() * 1.6 - 0.5), s = 0.2 + r() ** 2 * 0.9; if (W.near(x, z).e > s + 1.6) put(x, z, p.y - 0.05, s); }
    if (list.length) { const geo = [1, 2, 3].map((k) => { const ico = new THREE.IcosahedronGeometry(1, 3); ico.deleteAttribute('normal'); ico.deleteAttribute('uv'); const g = mergeVertices(ico, 1e-3), a = g.attributes.position, v = new V3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const n = 0.72 + 0.55 * (fbm(v.x * 1.1 + k * 7, v.y * 1.1 + v.z * 0.9 + k * 3, 3) + 0.5) + 0.10 * Math.abs(fbm(v.x * 3 + k, v.z * 3 + v.y * 2, 2)); v.multiplyScalar(n); v.y = Math.max(v.y, -0.6); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; });
      const mat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.78, envMapIntensity: W.L.env * 0.8 }), snow = W.look.props === 'cascade' ? 0.62 : 0.5; mat.onBeforeCompile = (s) => { s.uniforms.nT = { value: (W.noise ||= TX.noiseTexture()) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rW,rN;varying float rY;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nrW=(instanceMatrix*vec4(position,1.)).xyz;rN=normalize(mat3(instanceMatrix)*normal);rY=position.y*length(instanceMatrix[1].xyz);\n#endif');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 rW,rN;varying float rY;uniform sampler2D nT;float rk,rs;').replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 a=texture2D(nT,rW.xz*.33+rW.y*.21).rgb,b=texture2D(nT,vec2(rW.x+rW.z,rW.y*1.4)*.9).rgb;vec3 c=mix(vec3(.13,.125,.12),vec3(.43,.41,.38),a.g*.6+b.r*.5-.05);c*=.65+.6*b.g;c=mix(c,vec3(.15,.18,.075),smoothstep(.52,.70,a.r)*smoothstep(.1,.6,rN.y)*.6);
            rk=smoothstep(.34,.10,rY+(b.b-.5)*.12);c*=mix(1.,.60,rk);rs=smoothstep(${snow.toFixed(2)},${(snow + 0.16).toFixed(2)},rN.y+(a.r-.5)*.5)*(1.-rk);diffuseColor.rgb*=mix(c,vec3(.88,.92,.97),rs); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness,.22,rk),.93,rs);'); }; if (Q.fine) detail(mat, TX.detailMap('crust'), { scale: 0.55, k: 0.9, rough: 0.25, far: 50 });
      for (let g = 0; g < 3; g++) { const L = list.filter((_, i) => i % 3 === g); if (!L.length) continue; const I = new THREE.InstancedMesh(geo[g], mat, L.length); L.forEach(([x, y, z, s, sq], i) => { q.setFromEuler(e.set((r() - 0.5) * 0.4, r() * 6.283, (r() - 0.5) * 0.4)); M.compose(new V3(x, y, z), q, new V3(s * (0.9 + r() * 0.35), s * sq, s * (0.9 + r() * 0.35))); I.setMatrixAt(i, M); I.setColorAt(i, cc.setScalar(0.8 + r() * 0.4)); }); I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); this.group.add(I); } }
    // the pond is marked by a floating barrier on both sides
    for (const p of W.ponds) { const w = p.w, P = []; for (const sd of [1, -1]) for (let s = -w.half - 2.4; s <= w.half + 2.4; s += 1.32) { const i = Math.round(w.i + s / t.ds + t.n) % t.n, d = sd * (t.w[i] + 0.62), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, g = t.baseHeight(i, 0, d); P.push([x, Math.max(p.y + 0.06, g + 0.30), z, Math.atan2(t.tx[i], t.tz[i]), Math.round((s + 50) / 1.32) & 1]); }
      const g = mergeGeometries([new THREE.CapsuleGeometry(0.34, 0.52, 6, 16).rotateX(Math.PI / 2).toNonIndexed(), new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6).rotateX(Math.PI / 2).toNonIndexed()]), I = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.38, envMapIntensity: W.L.env }), P.length); P.forEach((b, i) => { M.makeRotationY(b[3]); M.setPosition(b[0], b[1], b[2]); I.setMatrixAt(i, M); I.setColorAt(i, cc.set(b[4] ? '#e8481c' : '#f2f2ee')); }); I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); this.group.add(I); this.floats = { I, P, M }; }
  }
  // ---------- each frame: the waves, the mist under the fall
  step(dt, t, cars, cam, fx) {
    this.uT.value = t; let b = null, bd = 130; for (const a of this.areas) { const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z); if (d < bd) { bd = d; b = a; } } if (b) { if (dt > 0) this.sim.step(dt, b, cars); this.R.value = this.sim.a.texture; this.uR.value.set(b.x, b.z, 1 / b.size, this.sim.idle > 8 ? 0 : 1); } else this.uR.value.w = 0;
    if (this.floats && dt > 0 && bd < 90) { const { I, P, M } = this.floats; P.forEach((p, i) => { M.makeRotationY(p[3]); M.setPosition(p[0], p[1] + Math.sin(t * 1.7 + i * 0.9) * 0.025, p[2]); I.setMatrixAt(i, M); }); I.instanceMatrix.needsUpdate = true; }
    const f = this.W.fall; if (f && fx && dt > 0) { const d = Math.hypot(f.foot.x - cam.position.x, f.foot.z - cam.position.z); if (d < 110) { const n = Math.floor(dt * 34 * clamp(1.4 - d / 90, 0.25, 1) + Math.random()); for (let k = 0; k < n; k++) { const r = Math.random; fx.spawn(f.foot.x + (r() - 0.5) * f.foot.hw * 1.9, f.foot.y + 0.3 + r() * 0.8, f.foot.z + (r() - 0.4) * 2.4, (r() - 0.5) * 2.2, 1.0 + r() * 2.4, 0.8 + r() * 2.2, 1.8 + r() * 1.8, 1.0, 3.2 + r() * 2.8, 0.10 + r() * 0.08, 1, 1); } } }
  }
  roar(cam) { const f = this.W.fall; let k = 0; if (f) k = 1 / (1 + (Math.hypot(f.foot.x - cam.position.x, f.foot.y - cam.position.y, f.foot.z - cam.position.z) / 16) ** 2); for (const a of this.areas) if (a.fx || a.fz) k = Math.max(k, 0.30 / (1 + (Math.hypot(a.x - cam.position.x, a.z - cam.position.z) / 12) ** 2)); return k; } // how loud the water is here
  calm() { this.sim.clear(); }
  dispose() { this.sim.dispose(); this.waves.dispose(); }
}
