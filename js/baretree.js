// Trees in winter. Broadleaved ones: trunk and boughs as tubes, the fine twigs as pictures on small cards; spruces: a bough picture on
// every branch and a curtain of hanging twigs under it. One geometry, one material, instanced. The same branching, drawn flat, gives the picture for the long shadows (shade.js) and for trees far away.
import * as THREE from 'three';
import * as TX from './textures.js';

const lerp = (a, b, k) => a + (b - a) * k, CUT = 0.32;
const BARK = `float bh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y);}
  float bark(vec3 n,float h){float a=atan(n.x,n.z);return bn(vec2(a*3.4,h*52.))*.55+bn(vec2(a*9.,h*120.))*.45;}`;

// Thin twigs average away in smaller copies of a picture. Here each copy is made so that the same share of it stays solid.
function copies(c, faint) {
  const S = c.width, M = [c], share = (d, k) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > CUT * 255) n++; return n / (d.length / 4); }, S0 = share(c.getContext('2d').getImageData(0, 0, S, S).data, 1);
  for (let s = S >> 1; s >= 1; s >>= 1) { const q = TX.canvas(s, s), h = q.getContext('2d'); h.drawImage(M.at(-1), 0, 0, s, s); const im = h.getImageData(0, 0, s, s), d = im.data; let a = 0.2, b = 16; for (let i = 0; i < 12; i++) { const k = (a + b) / 2; if (share(d, k) > S0 * (s < 48 ? 0.8 : 1)) b = k; else a = k; } for (let i = 0; i < d.length; i += 4) { d[i + 3] = Math.min(255, d[i + 3] * a); if (d[i + 3] && d[i + 3] < 90) { d[i] = faint[0]; d[i + 1] = faint[1]; d[i + 2] = faint[2]; } } h.putImageData(im, 0, 0); M.push(q); }
  const t = TX.tex(c); t.anisotropy = 4; t.generateMipmaps = false; t.mipmaps = M; return t;
}

// a twig fan growing from the middle of the lower edge; the lower right corner is solid, for the bark
function twigTexture(S = 512) {
  const c = TX.canvas(S, S), g = c.getContext('2d'), r = TX.rng(91); g.clearRect(0, 0, S, S); g.lineCap = 'round';
  const grow = (x, y, a, l, w, n) => { const k = 4; let px = x, py = y, b = a; for (let i = 0; i < k; i++) { b += (r() - 0.5) * 0.34; const qx = px + Math.sin(b) * l / k, qy = py - Math.cos(b) * l / k, v = 60 + r() * 26; g.strokeStyle = `rgb(${v * 1.18 | 0},${v * 0.98 | 0},${v * 0.86 | 0})`; g.lineWidth = Math.max(1.5, w * (1 - i / k * 0.45)); g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); px = qx; py = qy; if (n > 0 && i) for (const s of [-1, 1]) if (r() < 0.88) grow(px, py, b + s * (0.42 + r() * 0.42), l * (0.46 + r() * 0.18), w * 0.55, n - 1); } };
  g.save(); g.beginPath(); g.rect(0, 0, S, S - 2); g.clip(); grow(S * 0.46, S, 0.02, S * 0.80, S * 0.017, 3); for (const s of [-1, 1]) grow(S * 0.46, S * 0.92, s * 0.62, S * 0.56, S * 0.012, 3); g.restore();
  g.fillStyle = '#ffffff'; g.fillRect(S * 0.94, S * 0.94, S * 0.06, S * 0.06); return copies(c, [78, 64, 56]);
}

// the whole tree, flat and dark: for shadows and distant trees
export function treePicture(seed = 5, S = 256, spruce = false) {
  const c = TX.canvas(S, S), g = c.getContext('2d'), r = TX.rng(seed); g.clearRect(0, 0, S, S); g.lineCap = 'round'; g.fillStyle = g.strokeStyle = '#2b241f';
  if (spruce) { for (let k = 0; k < 9; k++) { const u = k / 9, w = S * 0.30 * (1 - u) + 4, y = S * (0.90 - u * 0.86); g.beginPath(); g.moveTo(S / 2 - w, y); g.lineTo(S / 2, y - S * 0.20); g.lineTo(S / 2 + w, y); g.fill(); } g.fillRect(S * 0.485, S * 0.85, S * 0.03, S * 0.15); return c; }
  const grow = (x, y, a, l, w, n) => { const qx = x + Math.sin(a) * l, qy = y - Math.cos(a) * l; g.lineWidth = Math.max(0.55, w); g.globalAlpha = w < 1 ? 0.75 : 1; g.beginPath(); g.moveTo(x, y); g.lineTo(qx, qy); g.stroke(); if (n <= 0) return; const m = n > 3 ? 3 : 2 + (r() < 0.6 ? 1 : 0); for (let i = 0; i < m; i++) grow(qx, qy, a * 0.82 + (i - (m - 1) / 2) * (0.52 + r() * 0.18) + (r() - 0.5) * 0.25, l * (0.70 + r() * 0.12), w * 0.62, n - 1); };
  grow(S / 2, S, 0, S * 0.25, S * 0.040, 6); g.globalAlpha = 1; return c;
}

// seg: sides of the trunk. Height 1, foot at 0.
export function bareGeometry(seed = 3, seg = 6) {
  const r = TX.rng(seed), P = [], N = [], U = [], C = [], I = [], V = THREE.Vector3, up = new V(0, 1, 0), solid = [0.97, 0.03];
  const tube = (A, B, r0, r1, n, tone) => { const d = B.clone().sub(A).normalize(), e = new V().crossVectors(d, Math.abs(d.y) > 0.9 ? new V(1, 0, 0) : up).normalize(), f = new V().crossVectors(d, e), o = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)), p = (j ? B : A).clone().addScaledVector(q, j ? r1 : r0); P.push(p.x, p.y, p.z); N.push(q.x, q.y, q.z); U.push(...solid); C.push(...tone); } for (let i = 0; i < n; i++) { const k = (i + 1) % n; I.push(o + i, o + n + i, o + k, o + k, o + n + i, o + n + k); } };
  const card = (A, d, l, w, roll) => { const e = new V().crossVectors(d, up).normalize().applyAxisAngle(d, roll), n = new V().crossVectors(e, d).normalize(), o = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = A.clone().addScaledVector(e, (u - 0.46) * w).addScaledVector(d, v * l); P.push(p.x, p.y, p.z); const q = n.clone().multiplyScalar(0.35).add(p.clone().setY(p.y - 0.55).normalize()).normalize(); N.push(q.x, q.y, q.z); U.push(u * 0.93, v * 0.93 + 0.07); C.push(1, 1, 1); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const bark = [0.135, 0.110, 0.092], limb = [0.120, 0.095, 0.078], tip = (d, k) => d.clone().addScaledVector(up, k).normalize(), bend = (d, m) => d.clone().add(new V((r() - 0.5) * m, (r() - 0.5) * m, (r() - 0.5) * m)).normalize();
  let p = new V(0, -0.03, 0), d = new V((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize(), w = 0.026; const H = [0.17, 0.10, 0.09, 0.10, 0.11, 0.12], a0 = r() * 6.28; let turn = a0;
  H.forEach((h, k) => { const q = p.clone().addScaledVector(d, h), w1 = w * (k ? 0.76 : 0.80); tube(p, q, k ? w : w * 1.35, w1, k < 3 ? seg : 4, bark); p = q; w = w1; d = bend(d, 0.22);
    const m = k === 0 ? 0 : k < 4 ? 2 : 3; for (let i = 0; i < m; i++) { turn += 2.4 + (r() - 0.5) * 0.7; const el = lerp(0.95, 0.42, k / 5) + (r() - 0.5) * 0.2, D = new V(Math.sin(turn) * Math.sin(el), Math.cos(el), Math.cos(turn) * Math.sin(el)), L = lerp(0.40, 0.24, k / 5) * (0.85 + r() * 0.3), lw = w * 0.62; let a = p.clone(), dd = D; const S = 3;
      for (let s = 0; s < S; s++) { const b = a.clone().addScaledVector(dd, L / S); tube(a, b, lerp(lw, lw * 0.28, s / S), lerp(lw, lw * 0.28, (s + 1) / S), s ? 3 : 4, limb); for (const sd of [-1, 1]) { const o = new V().crossVectors(dd, up).normalize().applyAxisAngle(dd, r() * 6.28), t = tip(dd.clone().addScaledVector(o, sd * (0.7 + r() * 0.5)).normalize(), 0.22), l = L * (0.52 - s * 0.08) * (0.8 + r() * 0.4), e = b.clone().addScaledVector(t, l * 0.42); tube(b, e, lw * 0.30, lw * 0.13, 3, limb); card(b.clone().addScaledVector(t, l * 0.10), t, l * 1.25, l * 1.05, r() * 3.14); if (r() < 0.6) card(e, bend(t, 0.5), l * 0.95, l * 0.85, r() * 3.14); } a = b; dd = tip(bend(dd, 0.30), 0.16); }
      card(a.clone().addScaledVector(dd, -0.02), dd, L * 0.52, L * 0.46, r() * 3.14); card(a.clone().addScaledVector(dd, -0.02), dd, L * 0.50, L * 0.44, r() * 3.14 + 1.57); } });
  card(p, d, 0.17, 0.15, 0); card(p, d, 0.17, 0.15, 1.57);
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); g.setAttribute('color', F(C, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

export function bareMaterial(env, snow = 0.25) {
  const m = new THREE.MeshStandardMaterial({ map: twigTexture(), vertexColors: true, roughness: 0.9, alphaTest: CUT, side: THREE.DoubleSide, envMapIntensity: env * 0.6 }), uT = { value: 0 }; m.userData.time = uT;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;varying vec3 bN;varying float bH;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float h=max(position.y,0.),a=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;transformed.xz+=vec2(sin(uT*1.1+a+position.y*3.),cos(uT*.83+a*1.7+position.x*4.))*.0045*h*h;bN=normal;bH=position.y; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bN;varying float bH;' + BARK)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat tw=step(vMapUv.x,.935);diffuseColor.rgb*=mix(.45+1.1*bark(normalize(bN),bH),.92,tw);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),smoothstep(.45,.95,bN.y*mix(1.,gl_FrontFacing?1.:-1.,1.-tw))*mix(${snow.toFixed(2)},${(snow * 0.7).toFixed(2)},tw));`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse+=tw*directionalLights[0].color*townS*diffuseColor.rgb*(.12+1.5*pow(max(-dot(geometryViewDir,directionalLights[0].direction),0.),8.)); // twigs against the sun light up\n#endif');
  };
  return m;
}

// ---------- spruce
// left half: a bough seen from above, its foot at the lower edge; right half: the twigs hanging from it; the lower right corner is solid, for the trunk
function boughTexture(S = 512) {
  const c = TX.canvas(S, S), g = c.getContext('2d'), r = TX.rng(23), H = S / 2; g.clearRect(0, 0, S, S); g.lineCap = 'round';
  const twig = (x0, y0, x1, y1, len, w) => { const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(x1 - x0, y0 - y1), m = Math.max(3, l / 3.1 | 0); g.strokeStyle = '#4a3a2b'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    for (let i = 0; i <= m; i++) { const t = i / m, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (const s of [-1, 1]) { const b = a + s * (0.62 + r() * 0.35), q = len * (0.75 + r() * 0.5) * (1 - 0.45 * t * t), v = 0.70 + r() * 0.55; g.strokeStyle = `rgb(${46 * v | 0},${72 * v | 0},${44 * v | 0})`; g.lineWidth = S * 0.0042; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(b) * q, y - Math.cos(b) * q); g.stroke(); } } };
  g.save(); g.beginPath(); g.rect(0, 0, H - 2, S); g.clip(); for (let i = 0; i < 25; i++) { const t = i / 25, y = S * (0.985 - t * 0.90), l = H * 0.52 * Math.min(1, (1 - t) * 1.55 + 0.10) * (0.72 + 0.28 * Math.min(1, t * 5)) * (0.86 + r() * 0.2); for (const s of [-1, 1]) { const a = s * (0.98 - t * 0.35 + r() * 0.12); twig(H / 2, y, H / 2 + Math.sin(a) * l, y - Math.cos(a) * l, S * 0.026, S * 0.005); } } twig(H / 2, S, H / 2, S * 0.03, S * 0.028, S * 0.010); g.restore();
  g.save(); g.beginPath(); g.rect(H + 2, 0, H - 2, S * 0.93); g.clip(); for (let i = 0; i < 17; i++) { const t = (i + 0.5) / 17, x = H + H * t, l = S * (0.34 + r() * 0.42) * (0.62 + 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05))), dx = (r() - 0.5) * H * 0.10; twig(x, S * 0.012, x + dx, S * 0.012 + l, S * 0.027, S * 0.005); if (r() < 0.8) twig(x + dx * 0.4, S * 0.012 + l * 0.35, x + dx * 0.4 + (r() < 0.5 ? -1 : 1) * H * 0.055, S * 0.012 + l * 0.80, S * 0.022, S * 0.004); } g.fillStyle = '#33422c'; g.fillRect(H, 0, H, S * 0.016); g.restore();
  g.fillStyle = '#ffffff'; g.fillRect(S * 0.94, S * 0.94, S * 0.06, S * 0.06); return copies(c, [40, 60, 38]);
}

// Height 1, foot at 0. aT: how light the bough is, and what it is (0 trunk, 1 bough from above, 2 hanging twigs)
export function spruceGeometry(seed = 4, rows = 15) {
  const r = TX.rng(seed), P = [], N = [], U = [], T = [], I = [], V = THREE.Vector3, up = new V(0, 1, 0), put = (p, n, u, v, a, b) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); U.push(u, v); T.push(a, b); return P.length / 3 - 1; };
  for (let i = 0; i < 6; i++) { const q = [0, 1].map((k) => { const a = (i + k) * 1.0472, n = new V(Math.sin(a), 0, Math.cos(a)); return [put(n.clone().multiplyScalar(0.017).setY(-0.04), n, 0.97, 0.03, 1, 0), put(n.clone().multiplyScalar(0.0025).setY(0.97), n, 0.97, 0.03, 1, 0)]; }); I.push(q[0][0], q[1][0], q[1][1], q[0][0], q[1][1], q[0][1]); }
  for (let k = 0; k < rows; k++) { const u = k / (rows - 1), y0 = 0.075 + 0.885 * u ** 0.95, R = 0.225 * (1 - u) ** 0.88 + 0.016, n = Math.round(lerp(8, 4, u)), pitch = lerp(-0.34, 0.62, u ** 1.3), turn = k * 2.4;
    for (let i = 0; i < n; i++) { const a = turn + i / n * 6.2832 + (r() - 0.5) * 0.4, L = R * (0.82 + r() * 0.34), y = y0 + (r() - 0.5) * 0.030, out = new V(Math.sin(a), 0, Math.cos(a)), side = new V(Math.cos(a), 0, -Math.sin(a)), dir = (p) => out.clone().multiplyScalar(Math.cos(p)).addScaledVector(up, Math.sin(p)), A = new V(0, y, 0), B = A.clone().addScaledVector(dir(pitch), L * 0.55), D = B.clone().addScaledVector(dir(pitch - 0.26), L * 0.45), tone = 0.72 + r() * 0.5, w = L * 0.36 + 0.010, S = [A, B, D], v = [0.02, 0.55, 0.99];
      const nf = out.clone().multiplyScalar(0.55).addScaledVector(up, 0.80).normalize(), nc = out.clone().multiplyScalar(0.92).addScaledVector(up, 0.30).normalize(), roll = (r() - 0.5) * 0.30, F = S.map((p, j) => [put(p.clone().addScaledVector(side, -w).addScaledVector(up, -w * roll), nf, 0.005, v[j], tone, 1), put(p.clone().addScaledVector(side, w).addScaledVector(up, w * roll), nf, 0.49, v[j], tone, 1)]);
      for (let j = 0; j < 2; j++) I.push(F[j][0], F[j][1], F[j + 1][1], F[j][0], F[j + 1][1], F[j + 1][0]);
      const h = 0.045 + 0.075 * (1 - u) * (0.7 + r() * 0.5), sw = (r() - 0.5) * 0.03, K = S.map((p, j) => { const e = 0.525 + 0.47 * j / 2; return [put(p.clone(), nc, e, 0.99, tone, 2), put(p.clone().addScaledVector(up, -h).addScaledVector(side, sw), nc, e, 0.075, tone, 2)]; });
      for (let j = 0; j < 2; j++) I.push(K[j][0], K[j][1], K[j + 1][1], K[j][0], K[j + 1][1], K[j + 1][0]); } }
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); g.setAttribute('aT', F(T, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

export function spruceMaterial(env, snow = 0.5) {
  const m = new THREE.MeshStandardMaterial({ map: boughTexture(), roughness: 0.92, alphaTest: CUT, side: THREE.DoubleSide, envMapIntensity: env * 0.55 }), uT = { value: 0 }; m.userData.time = uT;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;attribute vec2 aT;varying vec2 sT;varying vec3 bN,sP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float h=max(position.y,0.),a=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;transformed.xz+=vec2(sin(uT*.9+a),cos(uT*.7+a*1.7))*.004*h*h;transformed.y+=sin(uT*1.6+a+position.x*30.)*.0012*step(.5,aT.y);bN=normal;sT=aT;sP=position+vec3(a); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 sT;varying vec3 bN,sP;' + BARK)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tk=step(.5,sT.y),hang=step(1.5,sT.y);diffuseColor.rgb=mix(vec3(.115,.082,.060)*(.45+1.1*bark(normalize(bN),sP.y)),diffuseColor.rgb*sT.x*mix(1.,.72,hang),tk);
        float sn=tk*smoothstep(.40,.60,bn(vMapUv*vec2(15.,12.)+sP.xz*21.)*.7+bn(vMapUv*vec2(44.,37.)+sP.zx*9.)*.3+${(snow * 0.36 - 0.10).toFixed(3)});sn*=mix(gl_FrontFacing?1.:0.,smoothstep(.80,.97,vMapUv.y),hang);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),sn*.95);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);') // needles are lit like the cone they stand on, from whichever side you see them
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse+=tk*(1.-sn)*directionalLights[0].color*townS*diffuseColor.rgb*(.05+.8*pow(max(-dot(geometryViewDir,directionalLights[0].direction),0.),8.));\n#endif');
  };
  return m;
}
