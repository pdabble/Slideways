// What the houses of Bielsko are made of. One material covers plaster, cut stone, roof tiles, copper, iron, glass and lamps; each face says
// which it is. Windows, shop fronts and doors are one unit, drawn many times: a real recess with sill and surround, the sashes drawn by the
// shader, a room behind the glass that shifts as you pass, and the shadow of the recess worked out from where the sun stands.
import * as THREE from 'three';
import * as TX from './textures.js';
import { Part } from './town.js';

export const K = { plaster: 0, blocks: 1, tile: 2, metal: 3, snow: 4, stone: 5, wood: 6, lamp: 7, leaded: 8, far: 9 };

export class Sheet extends Part {
  // s: snow on a roof, wear of plaster, strength of a lamp. z: shifts the pattern, so no two houses wear the same stains
  face(T, a, b, c, d, col, k, o = {}) { this.quad(T, a, b, c, d, col, { ...o, glow: [k, o.s ?? 0, o.z ?? 0] }); }
  block(T, x0, y0, z0, x1, y1, z1, col, k, skip = '', o = {}) { this.box(T, x0, y0, z0, x1, y1, z1, col, skip, { ...o, glow: [k, o.s ?? 0, o.z ?? 0] }); }
  curve(T, U, V, f, col, out, k, o = {}) { this.sheet(T, U, V, f, col, out, { ...o, glow: [k, o.s ?? 0, o.z ?? 0] }); }
  rod(T, a, b, r0, r1, n, col, k, o = {}) { this.tube(T, a, b, r0, r1, n, col, { ...o, glow: [k, o.s ?? 0, o.z ?? 0] }); }
  // a flat piece of any outline: points [x, y, z] in the world, one normal, uv(x, z)
  poly(P, n, col, uv, k, s, z) { if (P.length < 3) return; const o = this.p.length / 3; for (const p of P) { const [u, v] = uv(p[0], p[2]); this.p.push(...p); this.n.push(...n); this.c.push(...col); this.u.push(u, v); this.g.push(k, s, z); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[2])), [])) { const A = P[a], B = P[b], C = P[c], up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]); if (up > 0 === n[1] > 0) this.i.push(o + a, o + b, o + c); else this.i.push(o + a, o + c, o + b); } }
  // a ball or an egg
  ball(T, x, y, z, rx, ry, rz, col, k, n = 8, o = {}) { const U = Array.from({ length: n + 1 }, (_, i) => i / n), V = Array.from({ length: (n >> 1) + 2 }, (_, i) => i / ((n >> 1) + 1)); this.curve(T, U, V, (u, v) => { const a = u * 6.2832, b = (v - 0.5) * Math.PI; return [x + Math.cos(a) * Math.cos(b) * rx, y + Math.sin(b) * ry, z + Math.sin(a) * Math.cos(b) * rz]; }, col, (p) => [(p[0] - x) / rx, (p[1] - y) / ry, (p[2] - z) / rz], k, o); }
  done(mat, light, shadow = false) {
    if (!this.i.length) return null; const n = this.p.length / 3, L = new Float32Array(n * 3), o = [0, 0, 0], { p, n: N } = this; if (light) for (let i = 0; i < n; i++) { o[0] = o[1] = o[2] = 0; light(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], o, N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); L.set(o, i * 3); }
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(p, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aX', F(this.g, 3)); g.setAttribute('aLamp', new THREE.BufferAttribute(L, 3)); g.setIndex(this.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}

export function facadeMaterial(W) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: W.L.env * 0.8 }), nm = (W.noise ||= TX.noiseTexture()); if (W.Q.fine) m.defines = { ...m.defines, FINE: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.nT = { value: nm }; s.uniforms.uSn = { value: new THREE.Color(W.L.snowTint).multiplyScalar(0.92) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLamp,aX;flat varying vec3 vX;varying vec3 vLamp,vWN;varying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=aLamp;vX=aX;vWN=normal;vM=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vX;varying vec3 vLamp,vWN;varying vec2 vM;uniform sampler2D nT;uniform vec3 uSn;float fR,fG,fA;vec2 bm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float kd=floor(vX.x+.5);vec3 n0=texture2D(nT,vM*.061+vX.z*.37).rgb,n1=texture2D(nT,vM*.47+vX.z).rgb,n2=texture2D(nT,vec2(vM.x*.37,vM.y*.021)+vX.z).rgb;vec2 px=fwidth(vM);float fx=max(px.x,px.y),cl=smoothstep(.16,.03,fx);
          vec3 c=diffuseColor.rgb;fR=.92;fG=0.;bm=vec2(0.);fA=kd<1.5||kd>8.5?mix(.60,1.,smoothstep(-1.,8.,vM.y)):1.;
          if(kd<1.5){ // plaster, smooth or cut into blocks
            c*=.86+.16*n0.g+.12*n1.b;c*=1.-smoothstep(.52,.74,n2.g)*(.04+.17*vX.y)*smoothstep(.34,.60,n0.r);
            c=mix(c,c*vec3(.46,.42,.38)+.008,smoothstep(1.25+n0.r*.9,.05,vM.y)*.72); // splashed by the street
            c=mix(c,mix(vec3(.24,.185,.14),vec3(.27,.105,.060),step(.5,n1.r)),smoothstep(.655,.675,n0.b*.50+n1.g*.50-.05*vM.y)*step(.55,vX.y)*.8); // plaster gone near the ground, brick showing
            bm=(n1.rg-.5)*.22*cl;
            if(kd>.5){float r=vM.y/.41,q=vM.x/.92+.5*mod(floor(r),2.);vec2 f=abs(fract(vec2(q,r))-.5),j=smoothstep(vec2(.470,.435)-px/vec2(.92,.41),vec2(.5),f);c*=1.-.55*max(j.x,j.y)*cl-.08*(1.-cl);bm+=vec2(sign(.5-fract(q))*j.x,sign(.5-fract(r))*j.y)*.9*cl;}
          } else if(kd<2.5){ // tiles
            float r=vM.y/.29,q=vM.x/.21+.5*mod(floor(r),2.);vec2 id=vec2(floor(q),floor(r)),f=fract(vec2(q,r));float h=fract(sin(dot(id,vec2(12.98,78.2)))*43758.5),cf=smoothstep(.15,.04,fx);
            c*=mix(.92,(.68+.62*h)*(1.-.62*smoothstep(.20,.0,f.y))*(1.-.35*smoothstep(.34,.5,abs(f.x-.5))),cf);c*=.78+.44*n0.g;c=mix(c,vec3(.050,.052,.030),smoothstep(.56,.74,n0.b*.6+n1.r*.4)*.55);bm=vec2((.5-f.x)*.8,.30)*cf;fR=.82;
          } else if(kd<3.5){float q=vM.x/.58,j=smoothstep(.455-px.x/.58,.5,abs(fract(q)-.5));c*=(.76+.46*n0.g)*(1.-.38*j*cl);c=mix(c,c*vec3(.70,.78,.74),smoothstep(.50,.70,n1.g)*.4);bm.x=sign(.5-fract(q))*j*.9*cl;fR=.50;} // sheet metal with standing seams
          else if(kd<4.5){c=uSn*(.90+.12*n1.g);bm=(n1.rg-.5)*.5*cl;fR=.88;}
          else if(kd<5.5){c*=.70+.36*n0.g+.30*n1.b;c=mix(c,c*.55,smoothstep(.55,.72,n0.b)*.5);bm=(n1.rg-.5)*.6*cl;fR=.84;}
          else if(kd<6.5){c*=.84+.32*n1.g;fR=.58;}
          else if(kd<7.5){fG=vX.y;fR=.4;}
          else if(kd<8.5){vec2 q=vec2(vM.x+vM.y,vM.x-vM.y)*3.1;float cf=smoothstep(.10,.03,fx),l=max(smoothstep(.42,.48,abs(fract(q.x)-.5)),smoothstep(.42,.48,abs(fract(q.y)-.5)))*cf,h=fract(sin(dot(floor(q),vec2(12.98,78.2)))*43758.5);c*=mix(1.,.55+.9*h,cf);c=mix(c,vec3(.010),l);bm=(vec2(h,fract(h*7.3))-.5)*.16*cf;fG=vX.y*(1.-l);fR=mix(.12,.6,l);}
          else {c*=.88+.20*n0.g;c*=1.-smoothstep(.52,.74,n2.g)*.07;vec2 g=vec2(vM.x/2.9,vM.y/3.1),f=fract(g)-.5,p=px/vec2(2.9,3.1),e=vec2(.175,.27);float h=fract(sin(dot(floor(g)+vX.z,vec2(12.98,78.2)))*43758.5); // windows painted on, for walls nobody comes near
            vec2 o=1.-smoothstep(e+vec2(.05,.045)-p,e+vec2(.05,.045)+p,abs(f)),i=1.-smoothstep(e-p,e+p,abs(f));float su=o.x*o.y,wi=i.x*i.y*step(0.,vM.y);c=mix(c,c*1.25+.02,su*(1.-wi)*.6);
            c=mix(c,mix(vec3(.018,.023,.030),vec3(.55,.31,.11),step(.93,h)),wi*(1.-.5*smoothstep(.012+p.x,.004,abs(f.x))));fG=wi*step(.93,h)*.5;fR=mix(.92,.10,wi);}
          float lv=smoothstep(.62,.88,vWN.y+(n1.r-.5)*.25); // snow stays on whatever is level
          if(kd<1.5||(kd>4.5&&kd<6.5)){c=mix(c,uSn*(.90+.10*n1.g),lv*.95);fR=mix(fR,.88,lv);}
          if(kd>1.5&&kd<3.5){float sn=smoothstep(.45,.58,vX.y+(n0.r-.5)*.85+(n1.g-.5)*.28);c=mix(c,uSn*(.88+.13*n1.b),sn);fR=mix(fR,.88,sn);bm*=1.-sn*.85;}
          diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=fR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef FINE\n{ vec3 w=normalize(vWN),u=normalize(cross(vec3(0.,1.,0.),w)+vec3(1e-4,0.,0.)),v=cross(w,u);normal=normalize(normal-(viewMatrix*vec4(u*bm.x+v*bm.y,0.)).xyz*.55); }\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*fG;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=vLamp*diffuseColor.rgb*.318;reflectedLight.indirectDiffuse*=fA;');
  };
  return m;
}

// ---------- the opening: style 0 window, 1 shop front, 2 door. top: 0 plain, 1 straight hood, 2 pediment
export function openingGeometry() {
  const P = [], N = [], S = [], A = [], I = [], B = 0.14, F = 0.045, q = (pts, n, part, top = 0) => { const o = P.length / 3, at = ([sx, sy, x, y, z]) => [sx * 0.6 + x, sy * 1.7 + y, z < -0.5 ? -0.2 : z], [a, b, c] = pts.map(at), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (k[0] * n[0] + k[1] * n[1] + k[2] * n[2] < 0) pts = [...pts].reverse(); for (const [sx, sy, x, y, z] of pts) { S.push(sx, sy); P.push(x, y, z); N.push(...n); A.push(part, top); } for (let i = 1; i + 1 < pts.length; i++) I.push(o, o + i, o + i + 1); };
  const D = -1, box = (x0, x1, y0, y1, z0, z1, top, skip = '') => { const p = (a, b, z) => [a[0], b[0], a[1], b[1], z]; q([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], [0, 0, 1], 0, top); if (!skip.includes('Y')) q([p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0)], [0, 1, 0], 0, top); if (!skip.includes('y')) q([p(x0, y0, z1), p(x1, y0, z1), p(x1, y0, z0), p(x0, y0, z0)], [0, -1, 0], 0, top); if (!skip.includes('x')) for (const [x, s] of [[x0, -1], [x1, 1]]) q([p(x, y0, z0), p(x, y0, z1), p(x, y1, z1), p(x, y1, z0)], [s, 0, 0], 0, top); };
  for (const s of [-1, 1]) { q([[s, 0, 0, 0, D], [s, 0, 0, 0, F], [s, 1, 0, 0, F], [s, 1, 0, 0, D]], [-s, 0, 0], 1); q([[s, 0, 0, 0, F], [s, 0, s * B, 0, F], [s, 1, s * B, B, F], [s, 1, 0, 0, F]], [0, 0, 1], 0); q([[s, 0, s * B, 0, 0], [s, 0, s * B, 0, F], [s, 1, s * B, B, F], [s, 1, s * B, B, 0]], [s, 0, 0], 0); }
  q([[-1, 1, 0, 0, F], [1, 1, 0, 0, F], [1, 1, B, B, F], [-1, 1, -B, B, F]], [0, 0, 1], 0); q([[-1, 1, 0, 0, D], [1, 1, 0, 0, D], [1, 1, 0, 0, F], [-1, 1, 0, 0, F]], [0, -1, 0], 1); q([[-1, 0, 0, 0, D], [1, 0, 0, 0, D], [1, 0, 0, 0, F], [-1, 0, 0, 0, F]], [0, 1, 0], 1); q([[-1, 1, -B, B, 0], [1, 1, B, B, 0], [1, 1, B, B, F], [-1, 1, -B, B, F]], [0, 1, 0], 0);
  q([[-1, 0, 0, 0, D], [1, 0, 0, 0, D], [1, 1, 0, 0, D], [-1, 1, 0, 0, D]], [0, 0, 1], 2); // the pane
  const e = B + 0.07, g = B + 0.13; box([-1, -e], [1, e], [0, -0.11], [0, 0], 0, 0.16, 0);
  box([-1, -g], [1, g], [1, B + 0.09], [1, B + 0.22], 0, 0.20, 1); box([-1, -e], [1, e], [1, B + 0.01], [1, B + 0.09], 0, 0.10, 1, 'Y');
  box([-1, -g], [1, g], [1, B + 0.09], [1, B + 0.18], 0, 0.20, 2); q([[-1, 1, -g, B + 0.18, 0.09], [1, 1, g, B + 0.18, 0.09], [0, 1, 0, B + 0.62, 0.09]], [0, 0, 1], 0, 2); for (const s of [-1, 1]) { q([[s, 1, s * g, B + 0.18, 0], [s, 1, s * g, B + 0.18, 0.20], [0, 1, 0, B + 0.70, 0.20], [0, 1, 0, B + 0.70, 0]], [s * 0.45, 0.9, 0], 0, 2); q([[s, 1, s * g, B + 0.18, 0.20], [s, 1, s * (g - 0.14), B + 0.18, 0.20], [0, 1, 0, B + 0.61, 0.20], [0, 1, 0, B + 0.70, 0.20]], [0, 0, 1], 0, 2); }
  const G = new THREE.InstancedBufferGeometry(), T = (a, k) => new THREE.Float32BufferAttribute(a, k); G.setAttribute('position', T(P, 3)); G.setAttribute('normal', T(N, 3)); G.setAttribute('aS', T(S, 2)); G.setAttribute('aP', T(A, 2)); G.setIndex(I); return G;
}

// rooms behind the glass, 4 x 4 pictures: 0-3 net curtains, 4 5 blinds and nothing, 6 7 a lamp is on, 8-11 shops, 12 13 doors, 14 gate, 15 café
function rooms(S = 1024) {
  const c = TX.canvas(S, S), g = c.getContext('2d'), r = TX.rng(77), W = S / 4, cell = (k, f) => { g.save(); g.beginPath(); g.rect((k % 4) * W, (k >> 2) * W, W, W); g.clip(); g.translate((k % 4) * W, (k >> 2) * W); g.scale(W / 256, W / 256); f(); g.restore(); }, box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const wash = (a, b, d) => { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, a); l.addColorStop(0.55, b); l.addColorStop(1, d); g.fillStyle = l; g.fillRect(0, 0, 256, 256); };
  for (let k = 0; k < 8; k++) cell(k, () => { const lit = k > 5; lit ? wash('#ffe7b4', '#e59a45', '#7a4218') : wash('#1d2126', '#15181c', '#0c0e11'); if (!lit) { box(30 + r() * 120, 150, 60, 106, '#241d18'); box(170, 90, 40, 60, '#2c2a26'); } else { box(20, 170, 90, 86, '#6d3d1c'); box(150, 60, 60, 70, '#a5662f'); g.fillStyle = '#fff6da'; g.beginPath(); g.arc(128, 40, 22, 0, 7); g.fill(); }
    if (k < 4 || k === 6) for (const s of [0, 1]) for (let i = 0; i < 8; i++) { const w = 13, x = s ? 256 - w - i * w : i * w, a = (k === 2 ? 0.92 : 0.80) - (k === 1 ? 0 : i * 0.085); box(x, 0, w - 1, k === 3 ? 150 : 256, `rgba(${lit ? '255,226,176' : '196,192,180'},${Math.max(0, a - (i & 1) * 0.10)})`); } if (k === 4) for (let y = 0; y < 170; y += 9) box(0, y, 256, 6, '#a9a290'); if (k === 3) for (let i = 0; i < 9; i++) { g.fillStyle = ['#b9402e', '#d8c23c', '#e8e2d4'][i % 3]; g.beginPath(); g.arc(40 + i * 22, 214 + (i % 2) * 8, 9, 0, 7); g.fill(); box(36 + i * 22, 222, 8, 34, '#2e4a24'); } });
  const goods = [['#e9b45c', '#c98436', '#f3d79a', '#8a4f1e'], ['#8a2f2a', '#2f5f7c', '#d9a531', '#e8e2d2'], ['#e8f4ee', '#3fae6a', '#bfe3d0', '#ffffff'], ['#5a2f18', '#e8d9b8', '#a33a22', '#d9a860'], ['#f0e2c0', '#7c1f1f', '#c9a05a', '#35522f']];
  for (const [n, k] of [8, 9, 10, 11, 15].entries()) cell(k, () => { wash('#fff0cc', '#f3bd6c', '#8f5a28'); for (let s = 0; s < 3; s++) { const y = 96 + s * 52; box(0, y, 256, 5, '#5b3a20'); for (let x = 6; x < 244;) { const w = 8 + r() * 18, h = 12 + r() * 26; g.fillStyle = goods[n][r() * 4 | 0]; if (n === 0) { g.beginPath(); g.ellipse(x + w / 2, y - 7, w * 0.6, 7, 0, 0, 7); g.fill(); } else g.fillRect(x, y - h, w, h); x += w + 3 + r() * 6; } } for (let i = 0; i < 4; i++) { const x = 32 + i * 64, l = g.createRadialGradient(x, 16, 2, x, 20, 40); l.addColorStop(0, '#fffdf2'); l.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = l; g.fillRect(x - 40, 0, 80, 60); } });
  for (const k of [12, 13, 14]) cell(k, () => { const w = ['#4a2d1a', '#26382c', '#3b2616'][k - 12], e = ['#6d472b', '#3b5444', '#5a3c24'][k - 12]; box(0, 0, 256, 256, w); for (let x = 0; x < 256; x += 4) box(x, 0, 2, 256, `rgba(0,0,0,${r() * 0.14})`); const two = k !== 12; if (k !== 14) { box(18, 12, 220, 42, '#10151a'); for (const x of [72, 128, 184]) box(x - 2, 12, 4, 42, w); } for (const [x, W] of two ? [[14, 108], [134, 108]] : [[22, 212]]) for (const [y, h] of k === 14 ? [[20, 70], [104, 60], [178, 64]] : [[68, 84], [164, 78]]) { g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4; g.strokeRect(x + 8, y, W - 16, h); g.strokeStyle = e; g.lineWidth = 2; g.strokeRect(x + 11, y + 3, W - 22, h - 6); if (k === 13 && y < 100) box(x + 18, y + 8, W - 36, h - 16, '#12181d'); } if (two) box(126, 0, 4, 256, 'rgba(0,0,0,.7)'); box(two ? 138 : 214, 150, 7, 20, '#c9a54a'); });
  const t = TX.tex(c); t.anisotropy = 8; return t;
}

export function openingMaterial(W) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: W.L.env * 1.25 }), rT = rooms(W.Q.fine ? 1024 : 512); m.defines = { ...m.defines, SUNMASK: '' }; m.userData.rooms = rT; m.addEventListener('dispose', () => rT.dispose());
  m.onBeforeCompile = (s) => {
    s.uniforms.rT = { value: rT }; s.uniforms.uSun = { value: W.sun.clone() }; s.uniforms.uSn = { value: new THREE.Color(W.L.snowTint).multiplyScalar(0.92) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS,aP;attribute vec4 aW,aCa,aCb;uniform vec3 uSun;varying vec2 vQ;varying vec4 vW,vCa,vCb;varying vec3 vVd,vSL,vWN;varying float vPt;')
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position.x+aS.x*aW.x*.5,position.y+aS.y*aW.y,position.z<-.5?-aW.z:position.z);float top=mod(aW.w,10.);if(aP.y>.5&&abs(aP.y-top)>.5)transformed=vec3(0.,0.,-.4);
        vQ=vec2(aS.x*aW.x*.5,aS.y*aW.y);vW=aW;vCa=aCa;vCb=aCb;vPt=aP.x;{ mat3 R=mat3(instanceMatrix);vVd=transpose(R)*(cameraPosition-(instanceMatrix*vec4(transformed,1.)).xyz);vSL=transpose(R)*uSun;vWN=R*normal; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying vec4 vW,vCa,vCb;varying vec3 vVd,vSL,vWN;varying float vPt;uniform sampler2D rT;uniform vec3 uSn;float sunMask,gls,rgh;vec3 room;')
      .replace('#include <color_fragment>', `sunMask=1.;gls=0.;rgh=.9;room=vec3(0.);
        { vec3 c=vCa.rgb*(vPt>.5?.82:1.);float lv=smoothstep(.6,.85,vWN.y);c=mix(c,uSn,lv*(1.-step(.5,vPt)*.6));
          if(vPt>1.5){ vec2 q=vQ,hw=vec2(vW.x*.5,vW.y),aa=fwidth(q)*.75+1e-4;float st=floor(vW.w*.1+.01),ex=hw.x-abs(q.x),ey=min(q.y,hw.y-q.y),fr=max(1.-smoothstep(.055-aa.x,.055+aa.x,ex),1.-smoothstep(.055-aa.y,.055+aa.y,ey));
            if(st<.5)fr=max(fr,max(1.-smoothstep(.038-aa.x,.038+aa.x,abs(q.x)),1.-smoothstep(.032-aa.y,.032+aa.y,abs(q.y-hw.y*.68))));
            else if(st<1.5)fr=max(fr,max(1.-smoothstep(.44-aa.y,.44+aa.y,q.y),max(1.-smoothstep(.030-aa.y,.030+aa.y,abs(q.y-hw.y+.46)),(1.-smoothstep(.030-aa.x,.030+aa.x,abs(q.x)))*step(1.9,vW.x))));
            vec3 v=normalize(vVd);vec2 p=q-v.xy/max(v.z,.24)*(st<.5?.24:st<1.5?.60:0.),uv=clamp(vec2(p.x/vW.x+.5,p.y/vW.y),.012,.988);float ce=floor(vCb.w);vec3 t=texture2D(rT,(vec2(mod(ce,4.),3.-floor(ce*.25+.01))+uv)*.25).rgb;
            float dr=step(1.5,st);gls=(1.-fr)*(1.-dr);room=t*vCa.w*gls;c=mix(t*mix(.34,1.,dr),vCb.rgb,fr*(1.-dr));rgh=mix(mix(.05,.55,fr),.55,dr);
            if(vSL.z>.01){vec2 o=q+vSL.xy/vSL.z*vW.z;sunMask=smoothstep(.0,.05,hw.x-abs(o.x))*smoothstep(0.,.05,hw.y-o.y);} } // the recess keeps the low sun off part of the pane
          diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(gls>.5){vec3 u=(viewMatrix*vec4(0.,1.,0.,0.)).xyz,a=normalize(cross(u,normal));float h=fract(vCb.w)*17.+step(0.,vQ.x)*.37+step(vW.y*.68,vQ.y)*.71;normal=normalize(normal+a*(fract(h*3.7)-.5)*.055+u*(fract(h*7.9)-.5)*.045);} // old panes never hang quite straight')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=room;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n{float ry=(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).y;radiance*=mix(.16,1.,smoothstep(.06,.40,ry));}\n#endif // low down a pane mirrors the houses across the street, not the sky');
  };
  return m;
}

// ---------- shop signs, the clock, notices: one sheet. [text, background, lettering]
export const SIGNS = [['PIEKARNIA', '#4a1f16', '#f0dfb4'], ['KAWIARNIA', '#1f3b2e', '#f2e6c4'], ['APTEKA POD JELENIEM', '#123a2c', '#e9c978'], ['BAR MLECZNY', '#20456b', '#ffffff'], ['KSIĘGARNIA', '#33241a', '#e6cf9a'], ['CUKIERNIA', '#7a2743', '#fbe9d2'], ['KWIACIARNIA', '#2f4a26', '#f6f0da'], ['ZEGARMISTRZ', '#16181c', '#d9b257'], ['RESTAURACJA', '#5a1a1a', '#f3dba0'], ['ANTYKWARIAT', '#3b3222', '#e2cfa0'], ['HERBACIARNIA', '#5b3b1c', '#f4e4bd'], ['FRYZJER', '#e9e4d8', '#1f2d44'], ['WINIARNIA', '#3a1230', '#ecd6a4'], ['GALERIA', '#efece4', '#26221e'], ['OPTYK', '#17324d', '#f0f4f6'], ['ZABAWKI', '#b5381f', '#fff2cf']];
export function signSheet(S = 1024) {
  const c = TX.canvas(S, S), g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, S, S); const w = S / 2, h = S / 16; g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([t, b, f], k) => { const x = (k % 2) * w, y = (k >> 1) * h; g.fillStyle = b; g.fillRect(x, y, w, h); g.strokeStyle = f; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(x + 6, y + 6, w - 12, h - 12); g.globalAlpha = 1; g.fillStyle = f; let s = h * 0.62; do { g.font = `600 ${s}px Georgia, "Times New Roman", serif`; s -= 1; } while (g.measureText(t).width > w * 0.86); g.fillText(t, x + w / 2, y + h * 0.53); });
  { const x = S * 0.125, y = S * 0.625, R = S * 0.12; g.fillStyle = '#14171b'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.strokeStyle = '#d8b867'; g.lineWidth = S * 0.006; g.beginPath(); g.arc(x, y, R * 0.96, 0, 7); g.stroke(); g.fillStyle = '#e6c878'; g.font = `600 ${R * 0.26}px Georgia, serif`; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { const a = i * Math.PI / 6; g.save(); g.translate(x + Math.sin(a) * R * 0.76, y - Math.cos(a) * R * 0.76); g.rotate(a); g.fillText(t, 0, 0); g.restore(); }); g.strokeStyle = '#efd48a'; g.lineCap = 'round'; for (const [a, l, q] of [[4.42 / 12 * 6.2832, 0.48, 0.030], [25 / 60 * 6.2832, 0.72, 0.020]]) { g.lineWidth = S * q * 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * R * l, y - Math.cos(a) * R * l); g.stroke(); } } // twenty-five past four
  const t = TX.tex(c); t.anisotropy = 8; return t;
}
export const signUV = (k) => [(k % 2) / 2 + 0.002, 1 - ((k >> 1) + 1) / 16 + 0.002, (k % 2) / 2 + 0.498, 1 - (k >> 1) / 16 - 0.002], CLOCK = [0.005, 0.255, 0.245, 0.495];
