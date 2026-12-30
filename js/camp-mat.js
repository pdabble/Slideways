// How the camp's houses and everything standing around them get drawn: a builder that packs shapes tightly, and one material for all of them.
// Every face says what it is made of (one of the surfaces), what is painted or let into it (a cell of the two picture sheets) and which colour its shutters have.
import * as THREE from 'three';
import { wallSet, WALL_SIZE } from './surfaces.js';
import { openingSheet, signSheet } from './camp-tex.js';

// colours for doors, shutters, awnings: index = accent
export const PAINT = ['#2f7fb8', '#1f8a5a', '#b5352a', '#d9a22b', '#7b5aa6', '#e07a2f', '#3a9fb0', '#7a4a2a', '#8a9499', '#e6e0d0', '#264a78', '#9a2f55', '#5f8f3a', '#c98f5a', '#35383c', '#e3b7c4'];
export const NONE = 255, FAR = 250;

export class Mass {
  constructor(cap = 2048) { this.cap = cap; this.n = this.m = 0; this.icap = cap * 2; this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.U = new Float32Array(cap * 2); this.C = new Uint8Array(cap * 4); this.X = new Uint8Array(cap * 4); this.V = new Uint16Array(cap * 2); this.I = new Uint32Array(this.icap); this.r = 200; this.g = 200; this.b = 200; this.w = 60; this.l = 0; this.s = 0; this.k = NONE; this.a = 0; }
  #more() { const g = (A, n) => { const B = new A.constructor(n); B.set(A); return B; }, c = (this.cap *= 2); this.P = g(this.P, c * 3); this.N = g(this.N, c * 4); this.U = g(this.U, c * 2); this.C = g(this.C, c * 4); this.X = g(this.X, c * 4); this.V = g(this.V, c * 2); }
  // colour 0..1, surface, seed 0..255, wear 0..1
  ink(c, l = this.l, s = this.s, w = 0.25) { this.r = c[0] * 255; this.g = c[1] * 255; this.b = c[2] * 255; this.l = l; this.s = s; this.w = w * 255; this.k = NONE; this.a = 0; return this; }
  cell(k, a = 0) { this.k = k; this.a = a; return this; }
  put(x, y, z, nx, ny, nz, u, v, s = 0, t = 0) { if (this.n >= this.cap) this.#more(); const i = this.n++, a = i * 3, b = i * 4, c = i * 2; this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.N[b] = nx * 127; this.N[b + 1] = ny * 127; this.N[b + 2] = nz * 127; this.U[c] = u; this.U[c + 1] = v; this.C[b] = this.r; this.C[b + 1] = this.g; this.C[b + 2] = this.b; this.C[b + 3] = this.w; this.X[b] = this.l; this.X[b + 1] = this.s; this.X[b + 2] = this.k; this.X[b + 3] = this.a; this.V[c] = s * 65535; this.V[c + 1] = t * 65535; return i; }
  tri(a, b, c) { if (this.m + 3 > this.icap) { const B = new Uint32Array((this.icap *= 2)); B.set(this.I); this.I = B; } this.I[this.m++] = a; this.I[this.m++] = b; this.I[this.m++] = c; }
  // a b c d: round the face, seen from the front, starting at the lower left. u, v: metres of the pattern at a
  quad(a, b, c, d, u = 0, v = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], fx = d[0] - b[0], fy = d[1] - b[1], fz = d[2] - b[2]; let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; /* from the diagonals: two corners may coincide */ const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (l < 1e-9 || !(Math.abs(nx) + Math.abs(ny) + Math.abs(nz) > 0.5)) { nx = nz = 0; ny = 1; } const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz);
    const o = this.put(a[0], a[1], a[2], nx, ny, nz, u, v, 0, 0); this.put(b[0], b[1], b[2], nx, ny, nz, u + w, v, 1, 0); this.put(c[0], c[1], c[2], nx, ny, nz, u + w, v + h, 1, 1); this.put(d[0], d[1], d[2], nx, ny, nz, u, v + h, 0, 1); this.tri(o, o + 1, o + 2); this.tri(o, o + 2, o + 3); return this;
  }
  // F: a place on the ground and which way its front looks (frame below). A box in its coordinates: x to the right as seen from the front, y up, z out of the front. skip: faces nobody sees (letters l r b t n f)
  box(F, x0, y0, z0, x1, y1, z1, skip = '') {
    const p = (x, y, z) => F.at(x, y, z); if (!skip.includes('f')) this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), x0, y0); if (!skip.includes('n')) this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), -x1, y0); if (!skip.includes('r')) this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), -z1, y0); if (!skip.includes('l')) this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), z0, y0); if (!skip.includes('t')) this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), x0, -z1); if (!skip.includes('b')) this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), x0, z0); return this;
  }
  // a sheet with a thickness: a b c d round its upper side
  slab(a, b, c, d, t, u = 0, v = 0) { const L = (p) => [p[0], p[1] - t, p[2]]; this.quad(a, b, c, d, u, v); this.quad(L(d), L(c), L(b), L(a), u, v); for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) this.quad(L(p), L(q), q, p); return this; }
  // a pipe, a pole, a drum
  rod(a, b, r0, r1 = r0, n = 6, caps = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, k = d.map((v) => v / l), h = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let e = [k[1] * h[2] - k[2] * h[1], k[2] * h[0] - k[0] * h[2], k[0] * h[1] - k[1] * h[0]]; const m = Math.hypot(...e); e = e.map((v) => v / m); const f = [k[1] * e[2] - k[2] * e[1], k[2] * e[0] - k[0] * e[2], k[0] * e[1] - k[1] * e[0]], o = this.n;
    for (let i = 0; i <= n; i++) { const q = i / n * 6.28319, c = Math.cos(q), s = Math.sin(q), x = e[0] * c + f[0] * s, y = e[1] * c + f[1] * s, z = e[2] * c + f[2] * s; this.put(a[0] + x * r0, a[1] + y * r0, a[2] + z * r0, x, y, z, i / n * 6.28 * r0, 0); this.put(b[0] + x * r1, b[1] + y * r1, b[2] + z * r1, x, y, z, i / n * 6.28 * r0, l); if (i) { const j = o + i * 2; this.tri(j - 2, j, j + 1); this.tri(j - 2, j + 1, j - 1); } }
    for (const [on, p, r, s] of [[caps & 1, b, r1, 1], [caps & 2, a, r0, -1]]) if (on) { const c = this.put(p[0], p[1], p[2], k[0] * s, k[1] * s, k[2] * s, 0, 0); for (let i = 0; i <= n; i++) { const q = i / n * 6.28319, x = Math.cos(q), y = Math.sin(q); this.put(p[0] + (e[0] * x + f[0] * y) * r, p[1] + (e[1] * x + f[1] * y) * r, p[2] + (e[2] * x + f[2] * y) * r, k[0] * s, k[1] * s, k[2] * s, x * r, y * r); if (i) s > 0 ? this.tri(c, c + i, c + i + 1) : this.tri(c, c + i + 1, c + i); } } return this;
  }
  // something turned on a lathe, standing at x y z: Q = [[radius, height] ...] from the bottom up
  turn(x, y, z, Q, n = 10, a0 = 0, a1 = 6.28319) { const o = this.n, W = n + 1; let len = 0; Q.forEach(([r, h], j) => { const p = Q[Math.max(0, j - 1)], q = Q[Math.min(Q.length - 1, j + 1)]; let nr = q[1] - p[1], ny = p[0] - q[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (j) len += Math.hypot(r - p[0], h - p[1]); for (let i = 0; i <= n; i++) { const a = a0 + i / n * (a1 - a0), c = Math.cos(a), s = Math.sin(a); this.put(x + c * r, y + h, z + s * r, c * nr, ny, s * nr, i / n * 6.28 * Q[Q.length >> 1][0], len); if (i && j) { const k = o + j * W + i; this.tri(k, k - W - 1, k - 1); this.tri(k, k - W, k - W - 1); } } }); return this; }
  // a flat piece of ground plan at height y, looking up (or down)
  flat(P, y, up = true) { const T = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []), o = this.n; for (const p of P) this.put(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0], -p[1]); for (const [a, b, c] of T) { const A = P[a], B = P[b], C = P[c], q = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); (q < 0) === up ? this.tri(o + a, o + b, o + c) : this.tri(o + a, o + c, o + b); } return this; }
  done(mat, cast = true) {
    if (!this.m) return null; const n = this.n, g = new THREE.BufferGeometry(), B = (A, k, norm) => new THREE.BufferAttribute(A.slice(0, n * k), k, norm); g.setAttribute('position', B(this.P, 3, false)); g.setAttribute('normal', B(this.N, 4, true)); g.setAttribute('uv', B(this.U, 2, false)); g.setAttribute('aC', B(this.C, 4, true)); g.setAttribute('aX', B(this.X, 4, false)); g.setAttribute('aV', B(this.V, 2, true)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.I.subarray(0, this.m)) : this.I.slice(0, this.m), 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, mat); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; this.P = this.N = this.U = this.C = this.X = this.V = this.I = null; return o;
  }
}
// a place in the world and a front: (nx, nz) is where it looks
export const frame = (x, y, z, nx, nz) => ({ x, y, z, nx, nz, at(a, b, c) { return [x + nz * a + nx * c, y + b, z - nx * a + nz * c]; } });

const PARS = `
  precision highp sampler2DArray;uniform sampler2DArray waC,waN;uniform sampler2D opC,opN,sgT,nT;uniform vec3 pal[16];varying vec2 vM,vU;varying vec4 vC;flat varying vec4 vX;varying vec3 vP,vWN;float fR;vec2 bm;
  const float WS[8]=float[8](${WALL_SIZE.map((v) => (1 / v).toFixed(5)).join()}),WK[8]=float[8](1.56,2.15,1.93,1.93,1.52,2.2,1.49,1.49);
  float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  vec4 rect(float k){if(k<32.)return vec4(mod(k,8.)*.125,.875-floor(k/8.)*.125,.125,.125);if(k<40.){k-=32.;return vec4(mod(k,4.)*.25,.25-floor(k/4.)*.25,.25,.25);}
    if(k<96.){k-=64.;return vec4(mod(k,4.)*.25,.9375-floor(k/4.)*.0625,.25,.0625);}if(k<100.)return vec4((k-96.)*.25,.25,.25,.25);k-=100.;return vec4(mod(k,8.)*.125,.1875-floor(k/8.)*.0625,.125,.0625);}`;
const COLOR = `{
  int li=int(vX.x+.5);float ly=vX.x,sd=vX.y/255.,ce=floor(vX.z+.5),ac=mod(vX.w,16.),nf=floor(vX.w/16.+.01),wear=vC.a;vec3 N=normalize(vWN);float wall=1.-smoothstep(.45,.75,abs(N.y)),up=smoothstep(.6,.9,N.y);
  float gh=vP.y-(lgAt(vP,N).a*32.-10.);vec2 q=vM*WS[li]+vec2(sd*7.31,li==1||li==3||li==4?0.:sd*3.7);vec4 c0=texture(waC,vec3(q,ly)),n0=texture(waN,vec3(q,ly));
  vec3 big=texture2D(nT,vM*.041+sd*.71).rgb,mid=texture2D(nT,vM*.23+sd).rgb;vec3 bc=vC.rgb*vC.rgb,c=bc*c0.rgb*c0.rgb*WK[li];fR=n0.b;bm=n0.rg*2.-1.;float dt=length(vViewPosition),nr=smoothstep(60.,8.,dt);
  c*=mix(1.,.62+n0.a*.76,nr);c*=.82+.36*big.g;
  if(li==0&&wear>.30){float ex=smoothstep(.60,.66,big.b*.45+mid.g*.55-gh*.11+(wear-.45)*.22);if(ex>.0){vec4 b0=textureGrad(waC,vec3(vM*WS[1],1.),dFdx(vM)*WS[1],dFdy(vM)*WS[1]);c=mix(c,vec3(.40,.375,.335)*b0.rgb*b0.rgb*2.1,ex*.85);}} // low down, where damp gets into the wall, plaster comes off and the blocks show
  float sk=texture2D(nT,vec2(vM.x*.33,vM.y*.016)+sd).g;c*=1.-smoothstep(.48,.72,sk)*wall*(.06+.30*wear)*smoothstep(.25,.62,big.r); // rain has run down it
  if(li==3||li==7){float ru=smoothstep(.80-.42*wear,.90-.30*wear,big.r*.52+mid.b*.55);c=mix(c,vec3(.19,.085,.040)*(.6+.9*mid.g),ru*.85*step(.2,wear));fR=mix(fR,.92,ru);} // rust
  float spl=smoothstep(1.0,-.1,gh+(mid.r-.5)*1.1)*wall;c=mix(c,vec3(.40,.315,.21)*(.6+.6*mid.g)*.72,spl*.55);c*=mix(.66,1.,smoothstep(-.05,.30,gh)); // dust thrown up by the street
  c=mix(c,vec3(.43,.345,.235)*(.72+.5*mid.g),up*(.28+.42*smoothstep(.35,.65,big.r)));fR=mix(fR,.95,up*.6);
  if(li==1&&nf>0.&&wall>.5){vec2 gu=vec2(dFdx(vU.x),dFdy(vU.x)),gm=vec2(dFdx(vM.x),dFdy(vM.x));float wm=ce<250.||ce>251.?length(gm)/max(length(gu),1e-6):0.,px=length(vec2(dFdx(vM.y),dFdy(vM.y)))+length(gm),fy=(fract((vM.y-3.4)/3.1+.5)-.5)*3.1,ed=min(vU.x,1.-vU.x)*wm;
    float fk=max(smoothstep(-.24-px,-.24+px,fy)*smoothstep(.04+px,.04-px,fy)*step(1.,vM.y)*step(vM.y,3.6+3.1*(nf-1.)),wm>0.?smoothstep(.15+px,.15-px,ed):0.);c=mix(c,vec3(.335,.315,.275)*(.80+.40*mid.g)*(.86+.3*big.b),fk*.92);bm*=1.-fk*.8;fR=mix(fR,.92,fk);} // the concrete frame that the blocks were laid into
  vec2 lu=vU,gx=dFdx(vU),gy=dFdy(vU);
  if(ce>249.&&ce<251.){vec2 g=vec2(vM.x/3.1,(vM.y-.3)/3.1);gx=dFdx(g);gy=dFdy(g);vec2 id=floor(g);lu=g-id;float h=hs(id+vec2(vX.y*1.7,vX.y*.6+floor(N.x*3.)*5.)),h2=fract(h*37.7),h3=hs(vec2(vX.y,floor(N.z*3.)));ce=id.y<0.||id.y>=nf||h<.26?255.:id.y<.5?(h<.62?20.+floor(h2*8.):floor(h2*3.)):(h<.72?floor(h3*14.):h<.88?16.+floor(h2*4.):28.+floor(h2*4.));ac=mod(floor(h3*61.)+step(.8,h)*3.,16.);} // houses nobody comes near: the shader deals out the windows
  if(ce<40.){ vec4 r=rect(ce);
    #ifdef FINE
    if(dt<70.){vec3 V=normalize(cameraPosition-vP),T=normalize(cross(vec3(0.,1.,0.),N)+vec3(1e-5,0.,0.));float vn=max(dot(V,N),.46);vec2 pv=vec2(dot(V,T),V.y)/vn/(ce<32.?vec2(3.,3.1):vec2(4.,3.4))*smoothstep(70.,45.,dt);vec2 l0=lu;for(int i=0;i<2;i++){float h=textureLod(opN,r.xy+clamp(lu,.03,.97)*r.zw,3.3).a;lu=l0+pv*(h-.502)*.72;}} /* a blurred depth: thin bars would tear apart otherwise */ // openings lie behind the wall, sills and boxes in front of it
    #endif
    vec2 uv=r.xy+clamp(lu,.008,.992)*r.zw;vec4 o=textureGrad(opC,uv,gx*r.zw,gy*r.zw),on=textureGrad(opN,uv,gx*r.zw,gy*r.zw);float m0=max(0.,min(o.r,o.b)-o.g);o.rgb+=vec3(-m0,0.,-m0)+pal[int(ac+.5)]*m0*1.12;
    vec3 k=o.rgb/max(o.a,.02);k*=k;k*=.90+.22*mid.g;c=mix(c,k,o.a);fR=mix(fR,on.b,o.a);bm=mix(bm,(on.rg*2.-1.)*1.5,min(1.,o.a+.3));
  } else if(ce<133.){ vec4 r=rect(ce);float cl=ce<100.?.004:.016;vec3 s=textureGrad(sgT,r.xy+clamp(lu,cl,1.-cl)*r.zw,gx*r.zw,gy*r.zw).rgb;if(ce<96.){c=s*(.82+.2*big.g);fR=.42;bm*=.15;}else{float ch=smoothstep(.60,.66,big.b*.5+mid.g*.5+(c0.a-.5)*.25);c=mix(s*(.70+.42*c0.a)*(.86+.2*big.g),c,ch*.75*step(.1,wear));fR=.80;c=mix(c,vec3(.40,.315,.21)*.55,spl*.40);} }
  diffuseColor.rgb=c; }`;

export function campMaterial(W) {
  const Q = W.Q, [waC, waN] = wallSet(Q.fine ? 512 : 256), [opC, opN] = openingSheet(Q.fine ? 2048 : 1024), sgT = signSheet(Q.fine ? 2048 : 1024), m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: W.L.env * 0.9 }); m.defines = { ...m.defines }; if (Q.fine) m.defines.FINE = '';
  return W.lightUp(m, (s) => {
    Object.assign(s.uniforms, { waC: { value: waC }, waN: { value: waN }, opC: { value: opC }, opN: { value: opN }, sgT: { value: sgT }, nT: { value: W.noise }, pal: { value: PAINT.map((c) => { const q = new THREE.Color(c).convertLinearToSRGB(); return new THREE.Vector3(q.r, q.g, q.b); }) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC,aX;attribute vec2 aV;varying vec2 vM,vU;varying vec4 vC;flat varying vec4 vX;varying vec3 vP,vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vU=aV;vC=aC;vX=aX;vP=position;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + PARS).replace('#include <color_fragment>', COLOR + '\n#include <color_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(fR,.06,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef FINE\n{ vec3 w=normalize(vWN),u=abs(w.y)>.7?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),w)+vec3(1e-5,0.,0.)),v=cross(w,u);normal=normalize(normal+(viewMatrix*vec4(u*bm.x+v*bm.y,0.)).xyz*.85*smoothstep(70.,14.,length(vViewPosition))); }\n#endif');
  });
}
