// Builds the scenery around a Track: sky, mountains, snow, ice, walls, trees, crowd, lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BERM_H, fbm, vnoise } from './track.js';
import * as TX from './textures.js';
import { FOG, RIM, LAMP, detail } from './render.js';
import { Water, layStream } from './water.js';
import { BankView, COLS, colAt } from './bank-view.js';
import { Town } from './town.js';
import { Bielsko, landAt } from './bielsko.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const LOOKS = {
  day: {
    zenith: '#1d5fb8', mid: '#5d9fe0', horizon: '#cfe4f5', ground: '#dfe9f3', sunCol: '#fff3dc', sunI: 3.6, hemiSky: '#a8c6ea', hemiGround: '#dfe7f0', hemiI: 1.0,
    fog: '#c3daf0', fogD: 0.00075, env: 0.75, exposure: 0.86, clouds: 0.55, stars: 0, snowTint: '#ffffff', spray: '#ffffff', sprayDark: '#b9d2ee', bloom: 0.30, bloomAt: 2.6, shaft: 0.55, cone: 0, caustic: 0.34, rim: 0, lamps: 0, halo: 0.5, mist: 0.0016, fall: 0.16, glow: 0.55, soft: 0.030,
  },
  night: {
    zenith: '#04070f', mid: '#0a1424', horizon: '#1b2c46', ground: '#131c2b', sunCol: '#cfe0ff', sunI: 1.15, hemiSky: '#4a6799', hemiGround: '#2a3850', hemiI: 0.62,
    fog: '#101b2d', fogD: 0.0034, env: 0.5, exposure: 1.12, clouds: 0.2, stars: 1, snowTint: '#e9f0ff', spray: '#dfeaff', sprayDark: '#51688c', bloom: 0.40, bloomAt: 1.3, shaft: 0.9, cone: 3.2, caustic: 0.20, rim: 0.30, lamps: 1, halo: 0.12, mist: 0.0060, fall: 0.22, glow: 0.10, soft: 0.050,
  },
  noel: {
    zenith: '#050916', mid: '#0e1932', horizon: '#273a60', ground: '#151e30', sunCol: '#c6d8ff', sunI: 0.95, hemiSky: '#4a65a0', hemiGround: '#343a50', hemiI: 0.60,
    fog: '#121c32', fogD: 0.0024, env: 0.5, exposure: 1.14, clouds: 0.34, stars: 1, snowTint: '#e9f0ff', spray: '#e4ebff', sprayDark: '#5a6c90', bloom: 0.44, bloomAt: 1.3, shaft: 0.9, cone: 2.6, caustic: 0.20, rim: 0.26, lamps: 1, halo: 0.14, mist: 0.0046, fall: 0.20, glow: 0.10, soft: 0.050,
  },
  dusk: {
    zenith: '#27406f', mid: '#8a7fa6', horizon: '#ffb37a', ground: '#8e8fa8', sunCol: '#ff9a55', sunI: 4.0, hemiSky: '#8b9fd0', hemiGround: '#a08fa0', hemiI: 0.85,
    fog: '#dba48e', fogD: 0.00125, env: 0.8, exposure: 0.92, clouds: 0.9, stars: 0.12, snowTint: '#fff4ee', spray: '#ffd9bd', sprayDark: '#8d8fb4', bloom: 0.34, bloomAt: 2.3, shaft: 0.42, cone: 1.6, caustic: 0.26, rim: 0.10, lamps: 0.55, halo: 1, mist: 0.0052, fall: 0.17, glow: 0.30, soft: 0.055,
  },
  thaw: {
    zenith: '#2463b4', mid: '#6ea8dc', horizon: '#dfe8ea', ground: '#cdd8dc', sunCol: '#ffe9c6', sunI: 3.7, hemiSky: '#a9c6e6', hemiGround: '#cfd3cf', hemiI: 0.95,
    fog: '#c6d9e4', fogD: 0.00085, env: 0.75, exposure: 0.86, clouds: 0.85, stars: 0, snowTint: '#fffdf8', spray: '#ffffff', sprayDark: '#b4c8dc', bloom: 0.30, bloomAt: 2.6, shaft: 0.55, cone: 0, caustic: 0.34, rim: 0, lamps: 0, halo: 0.7, mist: 0.0022, fall: 0.14, glow: 0.55, soft: 0.034,
  },
  autumn: {
    zenith: '#3c6796', mid: '#8fabc4', horizon: '#ecdcc0', ground: '#b9b2a2', sunCol: '#ffd9a0', sunI: 3.6, hemiSky: '#9db4cf', hemiGround: '#a79c86', hemiI: 0.85,
    fog: '#d2cdbf', fogD: 0.00130, env: 0.75, exposure: 0.90, clouds: 1.0, stars: 0, snowTint: '#fffaf2', spray: '#fff6ea', sprayDark: '#a9b4c6', bloom: 0.30, bloomAt: 2.5, shaft: 0.50, cone: 0, caustic: 0.24, rim: 0.04, lamps: 0, halo: 0.9, mist: 0.0040, fall: 0.17, glow: 0.45, soft: 0.046,
  },
};
LOOKS.gold = { // the last hour of a clear February afternoon: the sun low in the south-west, honey on every wall it reaches, blue in the lanes it does not
  zenith: '#2b5f9e', mid: '#93b4cf', horizon: '#ffd896', ground: '#c2ab8c', sunCol: '#ffb155', sunI: 5.0, hemiSky: '#86a5dc', hemiGround: '#a98e72', hemiI: 1.04,
  fog: '#e6c191', fogD: 0.00120, env: 0.82, exposure: 0.90, clouds: 0.62, stars: 0, snowTint: '#fff8ee', spray: '#ffe9cb', sprayDark: '#8f97b4', mark: 0.74, markDim: [0.36, 0.62, 1.2], bloom: 0.34, bloomAt: 2.3, shaft: 0.46, cone: 0, caustic: 0.20, rim: 0.05, lamps: 0, halo: 1.1, mist: 0.0030, fall: 0.15, glow: 0.46, soft: 0.046,
};
// what kind of country a track lies in
const LAND = {
  glacier: { amp: 760, base: -46, dirt: 1, arch: ['#15171b', '#ffffff'], huts: 5, den: 0.62, far: 900, farDen: 0.6 },
  forest: { amp: 420, base: -46, dirt: 0.8, arch: ['#e4321b', '#ffffff'], huts: 7, den: 0.28, far: 3600, farDen: 0.36 },
  lake: { amp: 640, base: -46, dirt: 0.55, arch: ['#1a49c8', '#ffffff'], huts: 13, den: 0.35, far: 3600, farDen: 0.36 },
  cascade: { amp: 900, base: -120, dirt: 0.9, arch: ['#0f6a74', '#ffffff'], huts: 4, den: 0.46, far: 3000, farDen: 0.44, rock: [0.30, 0.44], snowy: 0.55 },
  town: { amp: 640, base: -60, dirt: 0.75, arch: ['#8c1f1a', '#ffffff'], huts: 15, den: 0.42, far: 3200, farDen: 0.40 },
  quarry: { amp: 330, base: -46, dirt: 1, arch: ['#e08a12', '#15171b'], huts: 3, den: 0.40, far: 3200, farDen: 0.40, rock: [0.30, 0.42], snowy: 0.12, low: 1, near: 20 },
  bielsko: { amp: 1, base: -34, dirt: 0.85, arch: ['#b01e23', '#ffffff'], huts: 0, den: 0.40, far: 2600, farDen: 0.45, rock: [2, 3], snowy: 0.30, near: 28, soil: true, hills: [[0, 26], [45, 60], [90, 170], [112, 245], [135, 330], [158, 180], [182, 300], [214, 430], [240, 395], [265, 250], [300, 90], [330, 40], [360, 26]] }, // the Beskids: height of the skyline by compass bearing
};

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}`;

// One spectator in winter clothes. aM: 1 jacket (the instance's colour), 2 hat, 3 scarf, 4 trousers; the shader picks those for each person.
export function personGeo(pose) {
  const P = [], put = (g, c, m = 0) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, C = new Float32Array(n * 3), A = new Float32Array(n).fill(m); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.BufferAttribute(A, 1)); g.deleteAttribute('uv'); P.push(g); };
  const limb = (a, b, r0, r1) => { const A = new V3(...a), B = new V3(...b), g = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 5, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize())); const m = A.add(B).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); };
  const jeans = [0.035, 0.042, 0.06], boot = [0.02, 0.018, 0.016], skin = [0.62, 0.36, 0.25], glove = [0.03, 0.03, 0.035], W = [1, 1, 1];
  for (const s of [-1, 1]) { put(limb([s * 0.13, 0.06, 0], [s * 0.085, 0.84, 0], 0.07, 0.095), jeans, 4); put(new THREE.BoxGeometry(0.12, 0.12, 0.27).translate(s * 0.135, 0.06, 0.05), boot); }
  put(new THREE.LatheGeometry([[0.222, 0.74], [0.206, 0.80], [0.196, 1.04], [0.212, 1.28], [0.175, 1.40], [0.09, 1.49]].map(([x, y]) => new THREE.Vector2(x, y)), 9).scale(1, 1, 0.74), W, 1);
  const arm = (s, el, ha) => { put(limb([s * 0.20, 1.35, 0], el, 0.072, 0.062), W, 1); put(limb(el, ha, 0.062, 0.048), W, 1); put(new THREE.OctahedronGeometry(0.062).translate(...ha), glove); };
  if (pose === 0) for (const s of [-1, 1]) arm(s, [s * 0.30, 1.08, -0.04], [s * 0.19, 0.93, 0.13]); // hands in pockets
  if (pose === 1) { arm(-1, [-0.33, 1.52, 0.04], [-0.27, 1.82, 0.08]); arm(1, [0.35, 1.50, 0.02], [0.33, 1.80, 0.06]); } // cheering
  if (pose === 2) { arm(-1, [-0.27, 1.14, 0.12], [-0.06, 1.40, 0.30]); arm(1, [0.27, 1.14, 0.12], [0.06, 1.40, 0.30]); put(new THREE.BoxGeometry(0.15, 0.08, 0.02).translate(0, 1.47, 0.32), [0.02, 0.02, 0.02]); } // filming
  put(new THREE.SphereGeometry(0.112, 7, 5).scale(0.92, 1.12, 1).translate(0, 1.61, 0.015), skin); put(new THREE.SphereGeometry(0.128, 7, 3, 0, 6.3, 0, 1.45).scale(0.96, 1.05, 1.02).translate(0, 1.645, 0), W, 2); put(new THREE.CylinderGeometry(0.128, 0.120, 0.045, 8, 1, true).translate(0, 1.652, 0), [0.72, 0.72, 0.72], 2); if (pose) put(new THREE.OctahedronGeometry(0.042).translate(0, 1.80, 0), W, 2); put(new THREE.CylinderGeometry(0.108, 0.122, 0.095, 8, 1, true).translate(0, 1.485, 0.006), W, 3);
  return mergeGeometries(P);
}

export function skyMesh(L, sun) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zen: { value: new THREE.Color(L.zenith) }, mid: { value: new THREE.Color(L.mid) }, hor: { value: new THREE.Color(L.horizon) }, gnd: { value: new THREE.Color(L.ground) }, sunC: { value: new THREE.Color(L.sunCol) }, sun: { value: sun.clone() }, cl: { value: L.clouds }, st: { value: L.stars }, halo: { value: L.halo }, t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 zen,mid,hor,gnd,sunC,sun;uniform float cl,st,halo,t;${NOISE}
    void main(){vec3 v=normalize(d);float h=v.y;vec3 c=mix(hor,mid,smoothstep(0.,.22,h));c=mix(c,zen,smoothstep(.12,.75,h));
    float s=max(dot(v,normalize(sun)),0.);c+=sunC*halo*(pow(s,6.)*.22+pow(s,60.)*.5);
    if(h>.0){vec2 u=v.xz/(h+.12);float n=fb(u*1.1+t*.004),w=fb(u*3.1-t*.006+n*2.);float k=smoothstep(.50,.86,n*.72+w*.34)*cl*smoothstep(.0,.16,h);vec3 cc=mix(mid*1.25,mix(vec3(1.),sunC,.45),.55+.45*pow(s,2.));c=mix(c,cc*(st>.5?.25:1.),k*.8);
      if(st>.05){vec2 q=v.xz/(1.+h)*230.;vec2 g=floor(q);float r=h21(g);vec2 f=fract(q)-.5;float tw=.7+.3*sin(t*2.+r*60.);c+=st*tw*step(.985,r)*smoothstep(.32,.0,length(f))*vec3(.9,.95,1.)*(1.-k)*smoothstep(.05,.4,h);} }
    c+=sunC*smoothstep(.99935,.9997,s)*(st>.5?2.:9.);
    c=mix(c,gnd,smoothstep(.0,-.06,h));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.scale.setScalar(100);
  return mesh;
}

// The snow of the fields and, with bank, of the walls along the road: three layers, crust, dirt, and bare ground where there is any.
export function snowMat(W, bank = false) {
  const key = bank ? 'bankMat' : 'snow'; if (W[key]) return W[key]; const nm = (W.noise ||= TX.noiseTexture()), sn = TX.snowNormal();
  const m = W[key] = new THREE.MeshStandardMaterial({ color: W.L.snowTint, roughness: 0.86, normalMap: sn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: W.L.env * 0.75 });
  m.defines = { USE_UV: '' }; const fine = !!W.Q.fine, ground = W.land.rock; if (ground) m.defines.GROUND = ''; if (W.land.soil) m.defines.SOIL = ''; if (W.Q.sss) m.defines.SCATTER = ''; if (fine) { m.defines.FINE = ''; m.normalMap = null; sn.dispose(); if (W.Q.pom) m.defines.POM = ''; } if (bank) m.defines.BANK = '';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.nT = { value: nm }; if (fine) sh.uniforms.cT = { value: TX.detailMap('crust') }; sh.uniforms.uDirt = { value: W.land.dirt }; if (ground) { sh.uniforms.gT = { value: TX.stoneTile() }; sh.uniforms.uRk = { value: new THREE.Vector2(...ground) }; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLamp;attribute float aE;varying vec3 vLamp;varying vec3 wP;varying float vE;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef FINE\nwN=normal;\n#elif defined(MOVED)\nvNormalMapUv=(modelMatrix*vec4(position,1.)).xz*.21;\n#else\nvNormalMapUv=position.xz*.21;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=aLamp;\n#ifdef MOVED\nwP=(modelMatrix*vec4(position,1.)).xyz;\n#else\nwP=position;\n#endif\nvE=aE;').replace('varying float vE;', 'varying float vE;\n#ifdef FINE\nvarying vec3 wN;\n#endif\n#ifdef GROUND\nattribute vec2 aG;varying vec2 vG;varying vec3 wG;\n#endif\n#ifdef BANK\nattribute vec4 aK;attribute vec2 aO;varying vec4 vK;varying vec2 vO;\n#endif').replace('vE=aE;', 'vE=aE;\n#ifdef GROUND\nvG=aG;wG=normal;\n#endif\n#ifdef BANK\nvK=aK;vO=aO;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLamp;varying vec3 wP;varying float vE;uniform sampler2D nT;uniform float uDirt;float sssThin,crH,pmH,gK,gR,hdK,luK;vec3 qP,gB;
#ifdef BANK
varying vec4 vK;varying vec2 vO;
#define UNF(p) ((p).xz+vO*((p).y-wP.y+vK.w*1.7)) // plan view with the height folded out sideways: no smearing on steep faces
#endif
#ifdef GROUND
varying vec2 vG;varying vec3 wG;uniform sampler2D gT;uniform vec2 uRk;
#endif
#ifdef FINE
varying vec3 wN;uniform sampler2D cT;
#ifdef BANK
vec4 unf(vec2 u,vec3 n){vec3 c=texture2D(cT,u).xyz;c.xy=c.xy*2.-1.;vec3 g=vec3(c.x,dot(c.xy,vO),c.y);return vec4(g-n*dot(g,n),c.z);}
#endif
vec4 tri(vec3 p,vec3 b){vec4 o=vec4(0.);vec3 c=texture2D(cT,p.xz).xyz;c.xy=c.xy*2.-1.;o+=vec4(c.x,0.,c.y,c.z)*b.y;if(b.x>.04){c=texture2D(cT,p.zy).xyz;c.xy=c.xy*2.-1.;o+=vec4(0.,c.y,c.x,c.z)*b.x;}if(b.z>.04){c=texture2D(cT,p.xy).xyz;c.xy=c.xy*2.-1.;o+=vec4(c.x,c.y,0.,c.z)*b.z;}return o;}
#endif`)
      .replace('#include <color_fragment>', `qP=wP;pmH=1.;
        #ifdef POM
        { vec3 gN=normalize(wN),ab=abs(gN),V=normalize(cameraPosition-wP);bool ay=ab.y>ab.x&&ab.y>ab.z,ax=!ay&&ab.x>ab.z; // walk the view ray down into the crust until it meets the snow
          #ifdef BANK
          #define PUV(p) (UNF(p)*.36)
          #else
          #define PUV(p) ((ay?(p).xz:ax?(p).zy:(p).xy)*.55)
          #endif
          vec2 gx=dFdx(PUV(wP)),gy=dFdy(PUV(wP));float pf=smoothstep(22.,6.,length(vViewPosition));
          if(pf>0.){float nv=max(dot(gN,V),.20),lay=0.,h=1.,od=0.;vec3 stp=(V-gN*dot(V,gN))/nv*.095*pf/14.,pp=wP,op=wP;
            for(int i=0;i<14;i++){h=clamp((textureGrad(cT,PUV(pp),gx,gy).z-.28)*2.3,0.,1.);if(1.-h<=lay)break;od=1.-h-lay;op=pp;pp-=stp;lay+=1./14.;}
            float ov=max(lay-(1.-h),0.);qP=mix(pp,op,ov/(ov+od+1e-4));pmH=mix(1.,h,pf); } }
        #endif
        #ifdef BANK
        vec2 uf=UNF(qP);vec3 nn=texture2D(nT,qP.xz*.013).rgb,n3=texture2D(nT,uf*.11).rgb;
        #else
        vec3 nn=texture2D(nT,qP.xz*.013).rgb,n3=texture2D(nT,qP.xz*.11+qP.y*.17).rgb;
        #endif
        diffuseColor.rgb*=mix(vec3(.80,.87,.97),vec3(1.),smoothstep(.25,.7,nn.r*.6+n3.g*.4));
        #ifdef BANK
        vec3 n4=texture2D(nT,uf*.33+.2).rgb,n5=texture2D(nT,vec2(uf.x-uf.y*.7,uf.y+uf.x*.5)*1.05).rgb;
        #else
        vec3 n4=texture2D(nT,vec2(qP.x+qP.z,qP.y*1.6+qP.x*.4)*.31).rgb,n5=texture2D(nT,vec2(qP.x-qP.z*.7,qP.y*2.+qP.z*.5)*1.13).rgb;
        #endif
        float mot=n4.r*.55+n5.g*.45;hdK=luK=0.;
        #ifdef BANK
        float lo=smoothstep(.10,.50,vK.x+(n5.g-.5)*.34),cu=smoothstep(.12,.65,vK.z+(n5.r-.5)*.22),face=1.-lo;hdK=face*smoothstep(.35,.80,vK.y+(n4.g-.5)*.45);luK=lo*cu; // loose on top, packed snow, bare core; cu: freshly dug
        float hh=vK.w*1.7,sl=hh*6.5+texture2D(nT,qP.xz*.10).g*1.8+texture2D(nT,qP.xz*.42).r*.55,fr=fract(sl),ln=smoothstep(.26,.48,fr)*smoothstep(.70,.50,fr)*(.35+.65*smoothstep(.36,.60,n4.b*.6+n3.r*.4)),bed=fract(sin(floor(sl)*12.9898)*43758.5453); // a bed for every snowfall, a dirty line here and there between them
        vec3 pk=mix(vec3(.60,.69,.80),vec3(.93,.96,1.),smoothstep(.10,.80,bed*.55+n5.g*.45));pk*=1.-ln*mix(.26,.42,uDirt);
        vec3 old=mix(vec3(.46,.45,.43),vec3(.88,.90,.93),smoothstep(.30,.60,mot));old=mix(mix(vec3(1.),old,uDirt*.75)*pk*1.05,pk,cu*.8);
        float vein=1.-abs(n4.r-n5.r)*5.;vec3 ic=mix(vec3(.12,.24,.34),vec3(.36,.55,.68),smoothstep(.28,.66,n4.g*.5+n5.b*.5));ic=mix(ic,vec3(.72,.82,.88),smoothstep(.55,1.,vein)*.45);ic=mix(ic,vec3(.12,.115,.11),smoothstep(.58,.72,n5.g*.7+n3.b*.3)*.55); // old ice with white veins and grit frozen in
        diffuseColor.rgb=mix(diffuseColor.rgb,old,face*(1.-hdK));diffuseColor.rgb=mix(diffuseColor.rgb,ic,hdK*.92);diffuseColor.rgb*=1.-luK*.10*smoothstep(.62,.40,n5.g);
        #else
        float face=smoothstep(-.02,.10,vE)*smoothstep(.62,.44,vE+(n4.g-.5)*.34); // the cut face: grey old ice with grit in it
        vec3 old=mix(vec3(.30,.29,.27),vec3(.80,.83,.86),smoothstep(.30,.66,mot));old=mix(old,vec3(.62,.74,.84),smoothstep(.55,.75,n4.b)*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*old,face*uDirt);diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.89,.95),face*(1.-uDirt));
        #endif
        sssThin=mix(.22,1.,smoothstep(.25,.6,vE)*smoothstep(1.5,.85,vE)); // the crest of a wall is thin enough to glow
        #ifdef FINE
        vec3 bw=abs(normalize(wN));bw=bw*bw*bw;bw/=bw.x+bw.y+bw.z;float vz=length(vViewPosition),f1=smoothstep(150.,30.,vz),f2=smoothstep(26.,5.,vz);
        #ifdef BANK
        #define CRUST(k,o) unf(uf*k*.654+o,normalize(wN))
        #else
        #define CRUST(k,o) tri(qP*k+o,bw)
        #endif
        vec4 c1=CRUST(.19,0.)*f1,
        #ifdef POM
        c2=f2>0.?CRUST(.55,0.)*f2*1.25:vec4(0.);
        #ifdef BANK
        diffuseColor.rgb*=mix(mix(vec3(.80,.87,.95),vec3(.66,.77,.88),face),vec3(1.),smoothstep(.05,.55,pmH));
        #else
        diffuseColor.rgb*=mix(vec3(.60,.72,.86),vec3(1.),smoothstep(.05,.55,pmH));
        #endif
        #else
        c2=f2>0.?CRUST(1.13,.37)*f2:vec4(0.);
        #endif
        crH=c1.w*.65+c2.w*.35+(1.-f1)*.33+(1.-f2)*.175;diffuseColor.rgb*=mix(vec3(.84,.90,.97),vec3(1.03),smoothstep(.2,.6,crH));
        #endif
        gK=0.;gR=.9;gB=vec3(0.);
        #ifdef GROUND
        { vec3 gn=normalize(wG);float st=1.-gn.y,n6=texture2D(nT,qP.xz*.045+.3).g,far=smoothstep(60.,14.,length(vViewPosition));
          #ifdef BANK
          vec4 s1=texture2D(gT,uf*1.25);
          #else
          vec4 s1=texture2D(gT,qP.xz*1.25+qP.y*.4);
          #endif
         
          float rock=smoothstep(uRk.x,uRk.y,st+(n3.r-.5)*.26+(nn.g-.5)*.20)*smoothstep(1.7,2.8,vE);
          float ly=texture2D(nT,vec2(qP.y*.12+nn.g*.45,(qP.x+qP.z)*.010+.4)).r,ck=texture2D(nT,vec2((qP.x-qP.z)*.16,qP.y*.045+n3.g*.12)).g; // beds of stone, and the cracks across them
          vec3 rc=mix(vec3(.105,.100,.098),vec3(.40,.37,.33),clamp(ly*1.05+n4.r*.35-.30,0.,1.));rc=mix(rc,vec3(.33,.25,.17),smoothstep(.56,.72,n6)*.45);rc*=(.55+.75*n5.g)*mix(.42,1.,smoothstep(.02,.10,abs(ck-.5)));
          float bare=smoothstep(.34,.62,abs(vG.x)+(n3.g-.5)*.60+(nn.r-.5)*.55+(n4.b-.5)*.22);
          vec3 gr=mix(vec3(.175,.150,.075),vec3(.35,.30,.165),n4.g*.7+n5.b*.4);gr=mix(gr,vec3(.10,.125,.05),smoothstep(.48,.66,n6)*.75);gr*=.70+.5*n5.r;
          vec3 di=mix(vec3(.135,.115,.092),vec3(.37,.325,.27),s1.w)*mix(.75,.45+.8*s1.z,far);
          #ifdef BANK
          di=mix(di,mix(vec3(.13,.098,.066),vec3(.29,.225,.155),smoothstep(.10,.85,bed*.5+n5.g*.5))*(1.-ln*.40)*(.62+.55*s1.z),face*(1.-hdK)*.85);di=mix(di,rc*(.75+.3*n5.r),hdK); // loose gravel, rammed earth in layers, rock
          #endif
          #ifdef SOIL
          gr=mix(vec3(.078,.092,.030),vec3(.270,.240,.108),n4.g*.6+n5.b*.4);gr=mix(gr,vec3(.330,.275,.155),smoothstep(.50,.68,n6)*.55);gr*=.62+.42*n5.r+.34*texture2D(nT,qP.xz*vec2(2.7,8.3)).r*far; // winter grass: dull green with a lot of straw in it
          di=mix(vec3(.068,.044,.027),vec3(.245,.165,.098),clamp(s1.w*.75+n5.g*.35-.05,0.,1.))*mix(.8,.45+.75*s1.z,far);
          #ifdef BANK
          di=mix(di,mix(vec3(.080,.052,.032),vec3(.215,.148,.090),smoothstep(.10,.85,bed*.5+n5.g*.5))*(1.-ln*.3)*(.66+.5*s1.z),face*(1.-hdK)*.85);
          #endif
          #endif
          vec3 ea=mix(di,gr,smoothstep(1.4,3.4,vE+(n4.r-.5)*2.4));
          #ifdef SOIL
          if(vG.x<0.){vec2 pq=qP.xz*vec2(1.9,3.4);pq.x+=.5*mod(floor(pq.y),2.);vec2 pf=abs(fract(pq)-.5),pi=floor(pq);float jn=max(smoothstep(.44,.49,pf.x),smoothstep(.41,.48,pf.y))*far,sd=fract(sin(dot(pi,vec2(12.98,78.2)))*43758.5);
            ea=mix(vec3(.150,.146,.140),vec3(.290,.275,.250),sd*.6+n5.g*.45)*(1.-.45*jn);} // granite slabs
          #endif
          float ledge=smoothstep(uRk.x+.10,uRk.x-.04,st+(n4.g-.5)*.2); // snow keeps lying on the ledges
          diffuseColor.rgb=mix(diffuseColor.rgb,ea,bare);diffuseColor.rgb=mix(diffuseColor.rgb,rc,rock*(1.-ledge*.6*(1.-bare)));gK=max(bare,rock);
          float wt=vG.y*smoothstep(.9,.35,n4.r*.5+n3.g*.5);
          #if defined( BANK ) && defined( SOIL )
          { float spl=vG.y*smoothstep(.85,.10,hh+(n5.g-.5)*.8+(n4.b-.5)*.7);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.066,.042,.026),vec3(.205,.138,.084),n5.r)*(.65+.5*s1.z),spl*.92);gK=max(gK,spl);wt*=.12; } // what the cars throw against the foot of the snow
          #endif
          diffuseColor.rgb*=mix(1.,.46,wt*gK);gR=mix(mix(.93,.74,rock),.24,wt);sssThin*=1.-gK;
          gB=vec3(s1.x*2.-1.,0.,s1.y*2.-1.)*far*bare*smoothstep(3.4,1.4,vE)*.9*step(0.,vG.x);
          #ifdef BANK
          gB.y=dot(gB.xz,vO);gB*=1.-face*.45;
          #endif
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float glaze=smoothstep(.50,.72,nn.g*.55+n3.b*.12+n4.b*.33); // wind crust and old wet ice shine, fresh snow does not
        roughnessFactor=clamp(mix(mix(.95,.58,glaze),mix(.80,.42,mot),face*.8)+(.5-crH)*.25,.25,1.);
        roughnessFactor=mix(mix(roughnessFactor,.16+.26*n5.g,hdK),gR,gK);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef BANK
        #define BUMP (.62+.10*face-hdK*.30+luK*.55)
        #else
        #define BUMP 1.
        #endif
        #ifdef FINE
        normal=normalize(normal+(viewMatrix*vec4((c1.xyz*(.75+.55*face)+c2.xyz*(.55+.35*face))*BUMP,0.)).xyz);
        #endif
        #ifdef GROUND
        normal=normalize(normal+(viewMatrix*vec4(gB,0.)).xyz);
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse+=vLamp*diffuseColor.rgb*.318*(.55+.45*normalize(vNormal).y+.2);
        float gl=texture2D(nT,qP.xz*1.9+qP.y).b;vec3 vd=normalize(vViewPosition);float sp=fract(gl*37.+dot(vd,vec3(7.3,11.9,5.1)));reflectedLight.directSpecular+=(1.-gK)*step(.985,sp)*step(.72,gl)*directionalLights[0].color*.35*smoothstep(26.,4.,length(vViewPosition));`);
  };
  return m;
}

export function treeGeo(tiers, seg, trunk, snowy = 1, leaf = [0.022, 0.075, 0.052]) {
  const parts = [], col = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i), i); c.set(v, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  if (trunk) parts.push(col(new THREE.CylinderGeometry(0.10, 0.19, 1.6, 5).toNonIndexed().translate(0, 0.6, 0), () => [0.10, 0.07, 0.05]));
  const r = TX.rng(3);
  for (let k = 0; k < tiers; k++) { const u = k / tiers, R = lerp(1.75, 0.42, u ** 0.85), y = lerp(1.0, 6.4, u), h = lerp(1.9, 1.35, u), P = []; const ring = []; for (let i = 0; i < seg * 2; i++) { const a = i / (seg * 2) * 6.283 + k * 0.5, q = R * (i % 2 ? 0.62 : 1) * (0.86 + r() * 0.28); ring.push([Math.cos(a) * q, y - (i % 2 ? 0.0 : 0.34) - r() * 0.12, Math.sin(a) * q, i % 2]); }
    for (let i = 0; i < ring.length; i++) { const A = ring[i], B = ring[(i + 1) % ring.length]; P.push(0, y + h, 0, B[0], B[1], B[2], A[0], A[1], A[2]); if (trunk) P.push(0, y + 0.25, 0, A[0], A[1], A[2], B[0], B[1], B[2]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
    parts.push(col(g, (x, yy, z, i) => { const tri = (i / 3) | 0, under = trunk && tri % 2 === 1, rr = Math.hypot(x, z) / R; if (under) return [0.012, 0.030, 0.026]; const s = clamp((rr - 0.30) * 0.85 + (((tri * 7) % 5) / 5 - 0.5) * 0.75, 0, 0.92) * snowy, sh = 0.75 + ((tri * 5) % 7) / 14; return [lerp(leaf[0] * sh, 0.80, s), lerp(leaf[1] * sh, 0.87, s), lerp(leaf[2] * sh, 0.95, s)]; })); }
  for (const p of parts) { if (!p.attributes.uv) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.attributes.position.count * 2), 2)); }
  return mergeGeometries(parts);
}

// Spectators at [x, y, z, yaw], drawn in patches of 55 m. Everyone gets a jacket, hat, scarf and one of three poses.
export function crowdOf(W, people, std, r) {
  const town = W.town, M = new THREE.Matrix4(), cc = new THREE.Color();
  const N = Math.floor(people.length * clamp(W.Q.density + 0.3, 0, 1)), jackets = ['#b3202a', '#1d3f8f', '#d9a514', '#1b1e24', '#e9e7df', '#0e6b52', '#22262e', '#c75a1c', '#2a7fa3', '#33404f', '#5b6470', '#2b2f3a', '#7d2440'];
  const uT = { value: 0 }; W.anim.push((tt) => { uT.value = tt; }); const mt = std('#fff', 0.92); mt.vertexColors = true; mt.defines.RIM = ''; mt.defines.CROWD = ''; if (town) mt.defines.LAMPED = ''; mt.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;attribute float aM;\n#ifdef LAMPED\nattribute vec3 aLm;varying vec3 vLm;\n#endif').replace('#include <color_vertex>', 'vColor=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\n{ float h=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.2)))*43758.5),k=fract(h*17.31+aM*.37);vec3 kn=k<.17?vec3(.42,.025,.030):k<.32?vec3(.70,.67,.60):k<.46?vec3(.025,.05,.17):k<.58?vec3(.60,.34,.03):k<.70?vec3(.045,.20,.15):k<.82?vec3(.17,.17,.18):vec3(.03);vColor=aM<.5?color.xyz:aM<1.5?instanceColor.xyz*color.xyz:aM<3.5?mix(kn,instanceColor.xyz,step(.72,fract(h*5.7+aM*.41)))*color.xyz:color.xyz*(.6+2.4*fract(h*7.7))*mix(vec3(1.),vec3(1.5,1.1,.75),step(.62,fract(h*31.7))); }\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*5.7;transformed.y+=max(0.,sin(uT*(5.+fract(ph)*3.)+ph))*.05*step(.6,fract(ph*.37));transformed.x+=sin(uT*1.3+ph)*.018*position.y;\n#ifdef LAMPED\nvLm=aLm;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#ifdef LAMPED\nvarying vec3 vLm;\n#endif').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#ifdef LAMPED\nreflectedLight.directDiffuse+=vLm*diffuseColor.rgb*.318*(.62+.38*dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));\n#endif'); };
  const rows = people.slice(0, N), Q = new THREE.Quaternion(), up = new V3(0, 1, 0); const geos = [0, 1, 2].map(personGeo), cells = new Map(); rows.forEach((p, i) => { const k = `${Math.floor(p[0] / 55)},${Math.floor(p[2] / 55)},${(i * 7) % 5 % 3}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }); for (const [k, L] of cells) { let geo = geos[+k.at(-1)]; if (town) { const g = new THREE.BufferGeometry(), a = new Float32Array(L.length * 3), o = [0, 0, 0]; for (const q in geo.attributes) g.setAttribute(q, geo.attributes[q]); g.setIndex(geo.index); L.forEach((p, i) => { W.lampAt(p[0], p[1] + 1.2, p[2], o); a.set(o, i * 3); }); g.setAttribute('aLm', new THREE.InstancedBufferAttribute(a, 3)); geo = g; } const A = new THREE.InstancedMesh(geo, mt, L.length); L.forEach((p, i) => { Q.setFromAxisAngle(up, p[3] + (r() - .5) * .8); const s = 0.9 + r() * 0.16; M.compose(new V3(p[0], p[1], p[2]), Q, new V3(s * (0.95 + r() * 0.12), s, s)); A.setMatrixAt(i, M); A.setColorAt(i, cc.set(jackets[r() * jackets.length | 0])); }); A.castShadow = W.Q.density > 0.5; A.computeBoundingSphere(); W.add(A); }
}

export class World {
  // can a camera at c see a car at p? walls, boards, trees, stands and buildings count
  sees(c, p, th = 0.75) {
    const dx = p.x - c[0], dy = p.y + th - c[1], dz = p.z - c[2], L = Math.hypot(dx, dz); if (L < 1) return true;
    for (const [x, z, r, top, low = -1e9] of this.solid) { const u = ((x - c[0]) * dx + (z - c[2]) * dz) / (L * L); if (u < -0.02 || u > 1) continue; const y = c[1] + dy * u; if (y < top && y > low && Math.hypot(c[0] + dx * u - x, c[2] + dz * u - z) < r) return false; }
    for (let k = 1, n = Math.ceil(L / 2.2); k < n; k++) { const u = k / n, x = c[0] + dx * u, z = c[2] + dz * u, y = c[1] + dy * u; if (y > c[1] + 3) continue; const q = this.near(x, z); if (q.e > 0.3 && y < this.outside(x, z, q) + (q.e > 0.9 && q.e < 1.6 ? 0.78 : 0.05)) return false; }
    return true;
  }
  // room for a camera at c: m metres from walls and big things, less from a trunk or a post, and not inside a crown
  room(c, m) { return !this.solid.some(([x, z, r, top, low]) => { const d = Math.hypot(x - c[0], z - c[2]); return low === undefined ? d < r + (r < 0.6 ? Math.min(m, 1.4) : m) : d < r + 0.4 && c[1] > low - 0.5 && c[1] < top + 0.4; }); }
  constructor(track, renderer, Q) {
    this.track = track; this.Q = Q; this.look = track.def.look; this.L = LOOKS[this.look.sky]; this.land = LAND[this.look.props];
    this.group = new THREE.Group(); this.disposables = []; this.anim = []; this.lamps = [];
    this.sun = new V3(...this.look.sun).normalize(); this.renderer = renderer; this.rand = TX.rng(track.def.seed);
  }
  // Generator so the loading bar can move between the heavy steps.
  *build() {
    this.#fields(); yield 'Sky';
    this.#sky(); yield 'Mountains';
    this.#mountains(); yield 'Terrain';
    this.#lampPosts(); this.#terrain(); yield 'Ice';
    this.#ice(); yield 'Snow walls';
    this.#banks(); if (this.track.water.length) { yield 'Water'; this.water = new Water(this); } yield 'Crowd';
    yield* this.#props(); yield 'Trees';
    this.#trees(); yield 'Weather';
    this.#snowfall();
  }
  add(...o) { this.group.add(...o); return o[0]; }
  // Bake what surrounds the start straight into the environment map the cars reflect: mountains, trees, snow walls, banners.
  probe(scene) {
    const p = this.track.pointAt(12, 0), y = p.y + 0.9, g = this.group, pm = new THREE.PMREMGenerator(this.renderer), box = new THREE.BoxGeometry(1, 1, 1), extra = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c4').multiplyScalar(this.L.stars > 0.5 ? 30 : 12), fog: false });
    if (this.town && this.L.stars) for (const l of this.town.lamps) { const b = new THREE.Mesh(box, mat); b.position.set(l.x - p.x, l.y + 3.8 - y, l.z - p.z); b.scale.setScalar(0.55); extra.add(b); }
    else if (this.L.lamps) for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.3, e = i % 3 === 0 ? 0.95 : 0.42, b = new THREE.Mesh(box, mat); b.position.set(Math.cos(a) * Math.cos(e) * 20, Math.sin(e) * 20, Math.sin(a) * Math.cos(e) * 20); b.scale.set(4.2, 1.1, 0.2); b.lookAt(0, 0, 0); extra.add(b); }
    this.focus(p.x, p.y, p.z); this.sky.position.set(p.x, y, p.z); const cam = { position: new V3(p.x, y, p.z), fov: 90 }; for (const f of this.anim) f(0, cam, 256); FOG.A.x = 0.9; FOG.D.x = p.x; FOG.D.y = p.z;
    g.position.set(-p.x, -y, -p.z); scene.add(extra); scene.updateMatrixWorld(true); const rt = pm.fromScene(scene, 0.008, 0.1, 5200); g.position.set(0, 0, 0); extra.removeFromParent(); g.updateMatrixWorld(true); pm.dispose(); box.dispose(); mat.dispose(); this.carRT?.dispose(); this.carRT = rt; this.carEnv = rt.texture;
  }
  // The ice is hilly, so the mirror is a plane laid on the ice around the car.
  // rime grows with time, mud with the metres driven through it
  grime(t, prog) { const M = this.track.mudRun; if (!M) return Math.min(0.95, 0.25 + t * 0.004); const n = this.track.n, p = Math.max(0, prog); return 0.06 + 0.84 * (1 - Math.exp(-(Math.floor(p / n) * M[n] + M[Math.floor(p % n)]) / 300)); }
  get mud() { return this.look.props === 'bielsko' ? [0.150, 0.092, 0.050] : this.look.props === 'quarry' ? [0.34, 0.285, 0.225] : this.look.props === 'cascade' ? [0.66, 0.70, 0.73] : [0.86, 0.91, 0.97]; }
  icePlane(i, out) {
    const t = this.track, n = t.n, k = Math.max(2, Math.round(5 / t.ds)), a = (i + n - k) % n, b = (i + k) % n, H = (q) => (t.wl ? Math.max(t.py[q], t.wl[q]) : t.py[q]), gs = (H(b) - H(a)) / (2 * k * t.ds), gd = t.bank[i], N = (this.pn ||= new V3()).set(-(gs * t.tx[i] + gd * t.tz[i]), 1, -(gs * t.tz[i] - gd * t.tx[i])).normalize(), P = (this.pp ||= new V3()).set(t.px[i], H(i), t.pz[i]);
    if (!out.set) { out.set = true; out.n.copy(N); out.p.copy(P); return; } const gap = out.n.dot(out.p) - out.n.dot(P); out.n.lerp(N, 0.12).normalize(); out.p.copy(P).addScaledVector(out.n, Math.abs(gap) > 1.5 ? 0 : gap * 0.8); // ease, so crests do not make it jump
  }

  // ---------- height fields
  #fields() {
    this.solid = []; // what a trackside camera cannot see through: [x, z, radius, top], and the underside for the crown of a tree
    const t = this.track, n = t.n, st = 2;
    this.S = []; for (let i = 0; i < n; i += st) this.S.push([t.px[i], t.pz[i], t.py[i], t.w[i], i]);
    this.R = Math.hypot(t.bounds.maxX - t.bounds.minX, t.bounds.maxZ - t.bounds.minZ) / 2;
    this.seed = t.def.seed * 13.7; layStream(this); // the stream cuts into the ground, so it comes first
    this.town = t.def.town ? new (t.def.town.kind === 'bielsko' ? Bielsko : Town)(this) : null; // so do the houses: the street in front of them is level
  }
  near(x, z) { // distance past the edge of the nearest lane, blended lane height, nearest index
    let e = 1e9, idx = 0, sw = 0, sh = 0;
    for (const s of this.S) { const d = Math.hypot(x - s[0], z - s[1]) - s[3]; if (d < e) { e = d; idx = s[4]; } if (d < 60) { const q = 1 / (Math.max(d, 0.05) ** 4 + 0.001); sw += q; sh += q * s[2]; } }
    return { e, i: idx, h: sw > 0 ? sh / sw : this.S[0][2] };
  }
  natural(x, z) { return this.carve(x, z, this.lie(x, z)); }
  // the stream bed, its banks and the pond, cut into whatever ground is there
  carve(x, z, y) {
    const f = this.flow && this.flowAt(x, z); if (f) { const o = f.d - f.hw; if (o < 0) y = f.y - f.deep * (1 - (f.d / f.hw) ** 2); else { y = Math.min(y, f.y + 0.10 + o * f.bank + (vnoise(x * 0.7, z * 0.7) - 0.3) * Math.min(1.1, o * 0.6)); y = Math.max(y, f.y + 0.10 - Math.max(0, o - 1.4) * 0.8); } }
    for (const p of this.ponds) { const d = Math.hypot(x - p.x, z - p.z), R = p.edge(Math.atan2(z - p.z, x - p.x)), o = d - R; if (o < 0) y = p.y - 1.1 * (1 - (d / R) ** 2) - 0.04; else if (o < 40) { y = Math.min(y, p.y + 0.08 + o * 0.30); y = Math.max(y, p.y + 0.10 - Math.max(0, o - 2) * 0.6); } }
    return y;
  }
  lie(x, z) {
    const b = this.track.bounds, k = this.look.props, dx = (x - b.cx), dz = (z - b.cz), r = Math.hypot(dx, dz), s = this.seed;
    const roll = fbm(x * 0.012 + s, z * 0.012, 4);
    if (k === 'lake') return -0.28 + smooth(this.R + 60, this.R + 330, r + roll * 90) * (30 + roll * 34) + Math.max(0, r - 300) * 0.05;
    if (k === 'cascade') { // one side of a mountain: a ridge above, the valley below
      const up = Math.max(0, -12 - z), dn = Math.max(0, z - 124); let y = 26.6 - 0.178 * z + up * 0.27 - dn * 0.17 + roll * (7 + up * 0.10) + (vnoise(x * 0.05 + 3, z * 0.05) - 0.5) * Math.min(10, up * 0.16 + dn * 0.1); y = y > -70 ? y : -70 - (1 - Math.exp((y + 70) / 40)) * 40;
      return lerp(y, -60, smooth(430, 720, r));
    }
    if (k === 'town') { // the hill the church stands on, the high street at its foot, the valley below
      let y = 2.4 + x * 0.017 + clamp(13.8 + x * 0.066, 2, 25) * smooth(10, 76, z) + Math.max(0, z - 116) * 0.27 + roll * (2.5 + 5 * smooth(20, 90, z)) - Math.max(0, -26 - z) * 0.17; y = y > -20 ? y : -20 - (1 - Math.exp((y + 20) / 30)) * 14;
      return y + smooth(this.R, this.R + 430, r) * ((34 + roll * 60) * smooth(-90, 160, z) + roll * 10);
    }
    if (k === 'quarry') { let y = 3.2 + roll * 9 + clamp(dz * 0.07, -5, 7) + smooth(this.R, this.R + 420, r) * (24 + roll * 46); const u = (x - b.maxX - 20 + roll * 16 + (vnoise(z * 0.05, 4) - 0.5) * 12) / 14, f = Math.floor(u), q = u - f; if (u > 0) y += 8.5 * Math.min(4, f + smooth(0, 0.15, q)) * smooth(-10, 26, z) * smooth(210, 160, z); return y; } // worked in steps
    if (k === 'bielsko') return landAt(x, z) + (roll - 0.5) * 1.6 * smooth(20, 70, r);
    if (k === 'forest') return 4 + roll * 13 + dz * 0.045 + smooth(this.R, this.R + 420, r) * (46 + roll * 60);
    return 2.4 + roll * 8 + smooth(this.R, this.R + 420, r) * (38 + roll * 70) + dz * 0.02;
  }
  outside(x, z, q = this.near(x, z)) { // ground beyond the wall
    const top = q.h + BERM_H * this.track.wall[q.i] * (1 - 0.30 * smooth(2.4, 6, q.e)) + (vnoise(x * 0.9 + 5, z * 0.9) - 0.5) * 0.34 * smooth(0.7, 1.6, q.e);
    const y = lerp(top, this.lie(x, z), smooth(5, this.land.near ?? (this.look.props === 'lake' ? 16 : 46), q.e)); return this.carve(x, z, this.town ? this.town.ground(x, z, q, y) : y);
  }

  // ---------- sky, light
  #sky() {
    const L = this.L; this.sky = this.add(skyMesh(L, this.sun)); this.anim.push((t) => { this.sky.material.uniforms.t.value = t; });
    this.fog = new THREE.FogExp2(L.fog, L.fogD); const gc = new THREE.Color(L.sunCol); FOG.A.y = this.Q.mist ? L.mist : 0; FOG.A.z = L.fall; Object.assign(FOG.B, { x: this.sun.x, y: this.sun.y, z: this.sun.z, w: L.glow }); Object.assign(LAMP, { x: 0, y: 0, z: 0 }); Object.assign(RIM, { x: L.rim, y: L.rim * 0.88, z: L.rim * 0.68 }); Object.assign(FOG.C, { x: gc.r, y: gc.g, z: gc.b });
    const es = new THREE.Scene(), sk = skyMesh(L, this.sun); es.add(sk);
    const pm = new THREE.PMREMGenerator(this.renderer); this.envRT = pm.fromScene(es, 0.015, 0.1, 200); this.env = this.envRT.texture; this.carEnv = this.env;
    if (L.lamps) { // cars reflect the floodlights
      const pl = new THREE.BoxGeometry(1, 1, 1), pc = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c4').multiplyScalar(L.stars > 0.5 ? 34 : 14), fog: false }); for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.3, e = i % 3 === 0 ? 0.95 : 0.42, b = new THREE.Mesh(pl, pc); b.position.set(Math.cos(a) * Math.cos(e) * 20, Math.sin(e) * 20, Math.sin(a) * Math.cos(e) * 20); b.scale.set(4.2, 1.1, 0.2); b.lookAt(0, 0, 0); es.add(b); }
      const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: L.stars > 0.5 ? '#33435c' : '#a08a94' })); es.add(fl); this.carRT = pm.fromScene(es, 0.02, 0.1, 200); this.carEnv = this.carRT.texture; pl.dispose(); pc.dispose(); fl.geometry.dispose(); fl.material.dispose(); }
    pm.dispose(); sk.geometry.dispose(); sk.material.dispose();
    this.hemi = this.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI));
    const d = this.sunLight = new THREE.DirectionalLight(L.sunCol, L.sunI); d.castShadow = this.Q.shadow > 0;
    if (d.castShadow) { d.shadow.mapSize.set(this.Q.shadow, this.Q.shadow); const s = this.Q.shadowSpan, c = d.shadow.camera; c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 260; d.shadow.bias = -0.00025; d.shadow.normalBias = 0.035; d.shadow.radius = this.Q.soft ? (c.far - c.near) * L.soft / (2 * s) : 2.2; } // with soft shadows: blur per metre between caster and ground
    this.add(d, d.target);
  }
  focus(x, y, z, fx = 0, fz = 0) { // keep the shadow box around the action, snapped to texels
    this.gy = y; this.at = [x, y, z];
    const s = this.Q.shadowSpan, c = this.sunLight; const tx = x + fx * s * 0.5, tz = z + fz * s * 0.5, g = (2 * s) / Math.max(this.Q.shadow, 512) * 4;
    c.target.position.set(Math.round(tx / g) * g, Math.round(y * 2) / 2, Math.round(tz / g) * g);
    c.position.copy(c.target.position).addScaledVector(this.sun, 130);
  }

  // ---------- far mountains (polar ring)
  #mountains() {
    const A = 720, R = 58, pos = [], idx = [], b = this.track.bounds, s = this.seed, k = this.look.props;
    const { amp, base } = this.land;
    for (let j = 0; j <= R; j++) for (let i = 0; i < A; i++) {
      const a = i / A * Math.PI * 2, r = 430 + 2500 * (j / R) ** 1.35, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const wx = x * 0.0011 + s, wz = z * 0.0011; const w = fbm(wx * 1.7, wz * 1.7, 3) * 0.5;
      let h = 0, am = 0.55, f = 1; for (let o = 0, pv = 1; o < 7; o++) { const v = 1 - Math.abs(vnoise(wx * f + w + o * 9, wz * f - w) * 2 - 1); h += am * v * v * pv; pv = 0.35 + v * 0.75; am *= 0.5; f *= 2.05; }
      const env = smooth(0.02, 0.55, j / R) * (0.55 + 0.75 * vnoise(Math.cos(a) * 1.7 + s, Math.sin(a) * 1.7));
      if (this.land.hills) { const T = this.land.hills, c = (Math.atan2(x, -z) * 180 / Math.PI + 360) % 360, q = Math.max(1, T.findIndex((v) => v[0] >= c)), A = lerp(T[q - 1][1], T[q][1], smooth(T[q - 1][0], T[q][0], c)), n1 = fbm(x * 0.0021 + s, z * 0.0021, 4), n2 = fbm(x * 0.0055 + 7, z * 0.0055 + s, 3); // rounded, wooded: foothills first, the ridge behind
        pos.push(b.cx + x, base + A * (0.34 * smooth(0.16, 0.36, j / R) * (0.35 + 1.1 * n2) + smooth(0.40, 0.74, j / R) * (0.52 + 0.62 * n1 + 0.10 * n2)) + smooth(0, 0.3, j / R) * 14, b.cz + z); }
      else pos.push(b.cx + x, base + h * amp * env * 1.5 + smooth(0, 0.3, j / R) * 30, b.cz + z);
      if (j < R) { const i2 = (i + 1) % A, p = j * A; idx.push(p + i, p + i2, p + A + i, p + i2, p + A + i2, p + A + i); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(A * 3) < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95, envMapIntensity: 0.6 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec3 wN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=position;wN=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wP;varying vec3 wN;${NOISE}\nconst float cx=${b.cx.toFixed(1)},cz=${b.cz.toFixed(1)};`)
        .replace('#include <color_fragment>', `vec3 gN=normalize(wN);float along=atan(wP.z-cz,wP.x-cx)*1500.;
          float n1=fb(wP.xz*.012),gul=fb(vec2(along*.016+n1*1.2,wP.y*.0035)),n2=fb(vec2(along*.05+wP.y*.02,wP.y*.045)),n3=fb(wP.xz*.09+wP.y*.05);
          float steep=1.-gN.y+(gul-.5)*.62+(n3-.5)*.22;float rock=smoothstep(.36,.47,steep)*smoothstep(.30,.50,n2+.15*steep+(gul-.5)*.6);
          float pine=smoothstep(110.,30.,wP.y+(n1-.5)*170.)*smoothstep(.47,.53,fb(wP.xz*.05+9.)*.6+n1*.4);
          vec3 rc=mix(vec3(.075,.085,.105),vec3(.24,.235,.24),n2*n2*1.7);rc*=.7+.6*fb(vec2(wP.y*.05,along*.02));
          diffuseColor.rgb=mix(vec3(.90,.94,1.),rc,rock);${this.land.low ? 'diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.24,.21,.13),vec3(.36,.33,.24),n2),smoothstep(105.,45.,wP.y+(n1-.5)*120.+(n3-.5)*40.)*.92);' : ''}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.085,.08),pine*.85);${this.land.hills ? 'float wd=smoothstep(.30,.42,n1*.55+n2*.30+n3*.22+.04)*smoothstep(-20.,25.,wP.y);diffuseColor.rgb=mix(vec3(.86,.90,.96),mix(mix(vec3(.050,.066,.052),vec3(.150,.110,.080),smoothstep(.42,.62,n2*.6+n3*.45)),vec3(.62,.66,.72),smoothstep(.55,.85,n3)*.35),wd);' : ''}`)
        .replace('#include <normal_fragment_maps>', 'float e1=fb(wP.xz*.03),ex=fb(wP.xz*.03+vec2(.12,0.)),ez=fb(wP.xz*.03+vec2(0.,.12));normal=normalize(normal+(viewMatrix*vec4(e1-ex,0.,e1-ez,0.)).xyz*(1.8+3.*rock));');
    };
    const mesh = this.add(new THREE.Mesh(g, m)); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
  }

  // ---------- floodlights (positions first: the ground bakes their light)
  #lampPosts() {
    if (!this.L.lamps) return; const t = this.track, gap = this.L.stars > 0.5 ? 34 : 62;
    for (let s = 12; s < t.length; s += gap) {
      const i = Math.round(s / t.ds) % t.n; if (t.low[i] > 0.1) continue; const side = t.k[i] > 0.004 ? -1 : t.k[i] < -0.004 ? 1 : (this.lamps.length % 2 ? 1 : -1);
      for (const q of [side, -side]) { const d = q * (t.w[i] + 2.7), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, k = this.near(x, z); if (k.e > 2.4) { this.lamps.push({ x, z, y: this.outside(x, z, k), i, tx: -t.tz[i] * q, tz: t.tx[i] * q }); break; } }
    }
  }
  lampAt(x, y, z, out) { // light of the floodlights and of the town, baked per vertex
    let r = 0; for (const l of this.lamps) { const dx = x - l.x - l.tx * 2.5, dz = z - l.z - l.tz * 2.5, q = dx * dx + dz * dz; if (q > 1400) continue; const h = l.y + 9.5 - y, d2 = q + h * h; r += 62 * (h / Math.sqrt(d2)) ** 2 / d2; }
    r *= this.L.lamps; out[0] = r; out[1] = r * 0.965; out[2] = r * 0.86; return this.town ? this.town.light(x, y, z, out) : out;
  }

  // ---------- snowfield
  #terrain() {
    const b = this.track.bounds, line = (lo, hi) => { const a = []; for (let v = lo - 46; v <= hi + 46; v += 2) a.push(v); let s = 2, v = a[a.length - 1]; const up = []; while (v < hi + 720) { s *= 1.09; v += s; up.push(v); } s = 2; v = a[0]; const dn = []; while (v > lo - 720) { s *= 1.09; v -= s; dn.unshift(v); } return [...dn, ...a, ...up]; };
    const X = line(b.minX, b.maxX), Z = line(b.minZ, b.maxZ), W = X.length, H = Z.length;
    const pos = new Float32Array(W * H * 3), lamp = new Float32Array(W * H * 3), dye = new Float32Array(W * H), c = [0, 0, 0], idx = [], aG = this.land.rock ? new Float32Array(W * H * 2) : null, cut = this.flow?.gorge;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = X[i], z = Z[j], p = (j * W + i) * 3, inb = x > b.minX - 60 && x < b.maxX + 60 && z > b.minZ - 60 && z < b.maxZ + 60;
      let y; if (inb) { const q = this.near(x, z); y = this.floor(x, z, q); if (aG) this.dress(x, z, q, aG, p / 3 * 2); if (cut && x > cut[0] + 3 && x < cut[1] - 3 && z > cut[2] + 3 && z < cut[3] - 3) y -= 2.5; } else { y = this.natural(x, z); if (aG) this.dress(x, z, null, aG, p / 3 * 2); }
      pos[p] = x; pos[p + 1] = y; pos[p + 2] = z; if (this.lamps.length && inb) { this.lampAt(x, y, z, c); lamp[p] = c[0]; lamp[p + 1] = c[1]; lamp[p + 2] = c[2]; } dye[p / 3] = 9;
      if (i < W - 1 && j < H - 1) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 3)); g.setAttribute('aE', new THREE.BufferAttribute(dye, 1)); if (aG) g.setAttribute('aG', new THREE.BufferAttribute(aG, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = this.add(new THREE.Mesh(g, snowMat(this))); m.receiveShadow = true; m.frustumCulled = false; if (cut) { m.castShadow = true; this.#gorge(cut); }
  }
  dry(x, z, m = 0) { const f = this.flow && this.flowAt(x, z); if (f && f.d < f.hw + m) return false; for (const p of this.ponds) if (Math.hypot(x - p.x, z - p.z) < p.r * 1.12 + m) return false; return !this.fall || Math.hypot(x - this.fall.x, z - this.fall.z - 5) > 9 + m; }
  stand(x, z, q) { let y = this.outside(x, z, q); const f = this.flow && this.flowAt(x, z); if (f && f.d < f.hw + 0.3) y = Math.max(y, f.y + 0.5); for (const p of this.ponds) if (Math.hypot(x - p.x, z - p.z) < p.r * 1.12) y = Math.max(y, p.y + 0.5); return y; } // where a tripod can stand: not under water
  floor(x, z, q) { const y = q.e > 60 ? this.natural(x, z) : this.outside(x, z, q); return lerp(y, q.h - 0.7, smooth(4.4, 2.6, q.e)); }
  // the cliff the stream falls over, in four times the detail, with ledges and cracks
  #gorge([x0, x1, z0, z1]) {
    const st = 0.5, W = Math.round((x1 - x0) / st) + 1, H = Math.round((z1 - z0) / st) + 1, pos = [], aG = new Float32Array(W * H * 2), idx = [], h = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * st, z = z0 + j * st; h[j * W + i] = this.floor(x, z, this.near(x, z)); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * st, z = z0 + j * st, k = j * W + i, gx = (h[j * W + Math.min(W - 1, i + 1)] - h[j * W + Math.max(0, i - 1)]) / (2 * st), gz = (h[Math.min(H - 1, j + 1) * W + i] - h[Math.max(0, j - 1) * W + i]) / (2 * st), g = Math.hypot(gx, gz), e = smooth(0.7, 1.8, g) * smooth(0, 2, Math.min(i, W - 1 - i, j, H - 1 - j)), y = h[k], n = fbm(x * 0.55 + 9, y * 0.42 + z * 0.3, 3) + (Math.abs(((y * 0.62 + vnoise(x * 0.35, z * 0.35) * 1.6) % 1 + 1) % 1 - 0.5) - 0.25) * 1.5, f = this.flowAt(x, z), dry = f ? smooth(-0.4, 1.2, f.d - f.hw) : 1, o = e * n * 0.75 * dry / Math.max(g, 0.1);
      pos.push(x - gx * o, y + 0.03 + (fbm(x * 0.9, z * 0.9, 2)) * 0.25 * e * dry, z - gz * o); this.dress(x, z, null, aG, k * 2); if (i < W - 1 && j < H - 1) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLamp', new THREE.BufferAttribute(new Float32Array(W * H * 3), 3)); g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(W * H).fill(9), 1)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = this.add(new THREE.Mesh(g, snowMat(this))); m.receiveShadow = m.castShadow = true; m.frustumCulled = false;
  }
  // how bare the ground is (0 snow, 1 earth) and how wet
  dress(x, z, q, A, o, i = -1) {
    const f = this.flow && this.flowAt(x, z), t = this.track, k = i < 0 ? q?.i : i; let b = 0, w = 0; if (f) { const e = f.d - f.hw; w = smooth(2.6, 0, e); b = smooth(2.2, 0.2, e) * 0.9; }
    for (const p of this.ponds) { const e = Math.hypot(x - p.x, z - p.z) - p.r; w = Math.max(w, smooth(3, 0, e)); b = Math.max(b, smooth(7, 2, e)); }
    if (this.look.props === 'quarry') { const far = 0.74 + (vnoise(x * 0.018, z * 0.018 + 5) - 0.5) * 0.5, here = k == null ? far : t.weight.gravel[k] * 0.95 + t.weight.tarmac[k] * 0.82 + t.weight.snow[k] * 0.08; b = Math.max(b, k == null ? far : lerp(here, far, smooth(10, 46, q ? q.e : 0))); } else if (k != null && t.weight) b = Math.max(b, t.weight.slush[k] * 0.42 * smooth(7, 2, q ? q.e : 0));
    if (this.land.soil) { const e = q ? q.e : 99, lw = k == null ? 0 : t.low[k], m = k == null ? 0 : t.weight.mud[k] * smooth(16, 2.5, e), n = vnoise(x * 0.07 + 3, z * 0.07 + 8), a = this.town.paved(x, z, e, lw); // below zero: paving instead of grass
      b = a > 0.5 && m < 0.25 ? -clamp(0.02 + n * 0.62, 0, 0.6) : Math.max(m, 0.16 + 0.52 * n); w = Math.max(m * smooth(5, 0.4, e) * 0.7, 0.12);
      if (i >= 0) { const E = q.x ?? 5.2, u = smooth(Math.min(2.3, E - 1.8), Math.min(4.6, E - 0.1), e); b = lerp(Math.max(m * 0.40, (0.08 + 0.26 * n) * (1 - lw)), b, u); w = lerp(m, w, u); } } // on the banks w says how much mud has hit them; their outer edge runs into the lawn
    A[o] = b; A[o + 1] = w;
  }
  // ---------- racing surface
  #ice() {
    const t = this.track, n = t.n, C = 20, pos = [], uv = [], aE = [], aL = [], lamp = [], idx = [], c = [0, 0, 0], aS = [], aW = [], aC = [], aM = [], mix = t.mix, sett = mix && t.weight.cobble.some((v) => v > 0), mud = mix && t.weight.mud.some((v) => v > 0);
    for (let i = 0; i <= n; i++) { const k = i % n, w = t.w[k] + 0.12; let wet = 0; for (const q of t.water) { let o = Math.abs(k - q.i); o = Math.min(o, n - o) * t.ds; wet = Math.max(wet, smooth(q.half + 11, q.half + 1, o)); }
      for (let j = 0; j <= C; j++) { const d = lerp(-w, w, j / C), x = t.px[k] + t.tz[k] * d, z = t.pz[k] - t.tx[k] * d, y = t.baseHeight(k, 0, d) + t.bumps(x, z, k); if (mix) { const q = t.weight; aS.push(q.snow[k], q.slush[k], q.gravel[k], q.tarmac[k]); aW.push(wet); if (sett) aC.push(t.tx[k], t.tz[k], q.cobble[k]); if (mud) aM.push(t.tx[k], t.tz[k], q.mud[k]); }
        pos.push(x, y, z); uv.push(i * t.ds / 8, d / 8); aE.push(t.w[k] - Math.abs(d)); aL.push(d - t.line[k]); this.lampAt(x, y, z, c); lamp.push(...c);
        if (i < n && j < C) { const a = i * (C + 1) + j; idx.push(a, a + C + 1, a + 1, a + 1, a + C + 1, a + C + 2); } } }
    const g = new THREE.BufferGeometry(); const F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(pos, 3)); g.setAttribute('uv', F(uv, 2)); g.setAttribute('aE', F(aE, 1)); g.setAttribute('aL', F(aL, 1)); g.setAttribute('aLamp', F(lamp, 3)); if (mix) { g.setAttribute('aS', F(aS, 4)); g.setAttribute('aW', F(aW, 1)); } if (sett) g.setAttribute('aC', F(aC, 3)); if (mud) g.setAttribute('aM', F(aM, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(30) < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    const T = this.iceT = TX.iceTextures(this.Q.tex), nm = (this.noise ||= TX.noiseTexture());
    const m = new THREE.MeshStandardMaterial({ ...T, roughness: 1, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: this.L.env * 1.35 }); m.defines = {}; if (this.Q.post) m.defines.SMOOTHOUT = ''; if (this.Q.sss) m.defines.SCATTER = ''; if (this.Q.fine) m.defines.FINE = ''; if (this.Q.pom) m.defines.POM = ''; if (mix) m.defines.MIXED = ''; if (sett) m.defines.COBBLE = ''; if (mud) m.defines.MUD = ''; const uC = { value: new THREE.Vector2(this.L.caustic * (this.look.props === 'lake' ? 1.7 : 1), 0) }; this.anim.push((q) => { uC.value.y = q; });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.nT = { value: nm }; sh.uniforms.uC = uC; if (this.Q.fine) sh.uniforms.cT = { value: TX.causticTile() }; if (mix) { sh.uniforms.gT = { value: TX.stoneTile() }; sh.uniforms.uW = { value: t.w[0] }; } if (sett) { sh.uniforms.sT = { value: TX.settTile(this.Q.fine ? 1024 : 512) }; sh.uniforms.uGl = { value: this.town.near }; sh.uniforms.uGc = { value: this.town.nearC }; }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLamp;attribute float aE,aL;varying vec3 vLamp;varying vec3 wP;varying float vE,vL;\n#ifdef MIXED\nattribute vec4 aS;attribute float aW;varying vec4 vS;varying float vW;\n#endif\n#ifdef COBBLE\nattribute vec3 aC;varying vec3 vC;\n#endif\n#ifdef MUD\nattribute vec3 aM;varying vec3 vM;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=aLamp;vE=aE;vL=aL;wP=position;\n#ifdef MIXED\nvS=aS;vW=aW;\n#endif\n#ifdef COBBLE\nvC=aC;\n#endif\n#ifdef MUD\nvM=aM;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLamp;varying vec3 wP;varying float vE,vL;uniform sampler2D nT;uniform vec2 uC;float snowK,grv,sssThin,causK;vec2 iUv;\n#ifdef FINE\nuniform sampler2D cT;\n#endif\n#ifdef MIXED\nvarying vec4 vS;varying float vW;uniform sampler2D gT;uniform float uW;float kAll,mxR;vec2 mxN;\n#endif\n#ifdef COBBLE\nvarying vec3 vC;uniform sampler2D sT;uniform vec4 uGl[8];uniform vec3 uGc[8];\n#endif\n#ifdef MUD\nvarying vec3 vM;\n#define GRV(u) smoothstep(.30,.07,abs(abs(u)-.80))\n#endif')
        .replace('#include <map_fragment>', `iUv=vMapUv;
          #ifdef POM
          { vec3 a=dFdx(wP),b=dFdy(wP),V=normalize(cameraPosition-wP);vec2 ua=dFdx(vMapUv),ub=dFdy(vMapUv);float dt=a.x*b.z-a.z*b.x,pf=smoothstep(11.,3.,length(vViewPosition)); // stud grooves have depth close to the car
            if(pf>0.&&abs(dt)>1e-9){vec2 w=V.xz/max(V.y,.18)*.020*pf/8.,sv=(w.x*b.z-w.y*b.x)/dt*ua+(a.x*w.y-a.z*w.x)/dt*ub;float lay=0.,h=1.,od=0.;vec2 q=iUv,o=iUv;
              for(int i=0;i<8;i++){h=textureGrad(roughnessMap,q,ua,ub).r;if(1.-h<=lay)break;od=1.-h-lay;o=q;q-=sv;lay+=.125;}float ov=max(lay-(1.-h),0.);iUv=mix(q,o,ov/(ov+od+1e-4)); } }
          #endif
          ` + THREE.ShaderChunk.map_fragment.replaceAll('vMapUv', 'iUv'))
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'iUv') + '\n#ifdef MIXED\nnormal=normalize(mix(normal,nonPerturbedNormal,kAll)+(viewMatrix*vec4(mxN.x,0.,mxN.y,0.)).xyz*kAll);\n#endif')
        .replace('#include <color_fragment>', `vec3 a1=texture2D(nT,wP.xz*.017).rgb,a2=texture2D(nT,wP.xz*.14).rgb;
          grv=smoothstep(3.0,.3,abs(vL+(a1.g-.5)*2.));snowK=smoothstep(1.15,.0,vE+(a2.r-.5)*1.7+(a1.r-.5)*1.6);
          diffuseColor.rgb*=mix(vec3(1.10),vec3(.70,.80,.88),grv*.75);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.86,.96),smoothstep(.45,.7,a1.r)*.8);
          diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2)))*vec3(.93,1.,1.06),diffuseColor.rgb,.52);float dust=smoothstep(.52,.74,a2.g*.55+a1.g*.5)*(1.-grv*.7);snowK=max(snowK,dust*.62);sssThin=mix(.30,.18,snowK);
          #ifdef FINE
          { vec3 V=normalize(cameraPosition-wP);vec2 par=V.xz/max(V.y,.22);float nr=smoothstep(42.,7.,length(vViewPosition))*(1.-snowK); // cracks and bubbles frozen in below the surface: they shift as you move
            float k1=texture2D(nT,(wP.xz-par*.10)*.085).g,k2=texture2D(nT,(wP.xz-par*.24)*.05+.31).r,bb=texture2D(nT,(wP.xz-par*.06)*.62).b;
            diffuseColor.rgb+=nr*(smoothstep(.020,.0,abs(k1-.5))*vec3(.26,.34,.38)+smoothstep(.030,.0,abs(k2-.52))*vec3(.05,.13,.19)+smoothstep(.80,.93,bb)*vec3(.16,.21,.24));
            vec2 cp=wP.xz-par*.20;float ca=min(texture2D(cT,cp*.23+uC.y*vec2(.004,.003)).r,texture2D(cT,mat2(.8,-.6,.6,.8)*cp*.29-uC.y*vec2(.003,.005)).r);causK=smoothstep(.16,.62,ca)*nr*(1.-grv*.35); }
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.93,.98),snowK);
          #ifdef MIXED
          { vec2 p=wP.xz;float vz=length(vViewPosition),nr=smoothstep(60.,8.,vz),n2=smoothstep(18.,3.,vz);vec4 g1=texture2D(gT,p*1.05),g3=texture2D(gT,mat2(.8,-.6,.6,.8)*p*2.6);vec3 a3=texture2D(nT,p*.045+.21).rgb,a4=texture2D(nT,p*.47).rgb;
            float rag=(a2.g-.5)*.65+(a3.r-.5)*.5+(a4.r-.5)*.25,lane=smoothstep(2.7,.5,abs(vL+(a1.g-.5)*1.4)),rut=smoothstep(.75,.12,abs(abs(vL+(a1.b-.5)*.8)-.78));
            vec4 K=vec4(smoothstep(.36,.60,vS.x*1.2-.1+rag*.8),smoothstep(.36,.60,vS.y*1.1-.05+rag*.9),smoothstep(.40,.58,vS.z*1.4-.2+rag*.7+(g1.z-.5)*.25),smoothstep(.42,.56,vS.w*1.5-.25+rag*.8));
            vec3 c=diffuseColor.rgb;mxR=.9;mxN=vec2(0.);vec2 g1n=(g1.xy*2.-1.)*nr,g3n=(g3.xy*2.-1.)*n2;
            vec3 cS=mix(vec3(.83,.88,.94),vec3(.56,.60,.64),clamp(lane*(.15+.55*a4.g)+rut*.30,0.,1.))*(.84+.26*a4.b); // packed snow, dirty where the cars run
            c=mix(c,cS,K.x);mxR=mix(mxR,.84,K.x);mxN=mix(mxN,(texture2D(nT,p*.9).rg-.5)*.7*nr+g3n*.15,K.x);
            float pud=smoothstep(.49,.59,a2.g*.55+a3.g*.45+rut*.10-.01),lump=a4.g*.75+texture2D(nT,p*1.3).b*.55-.15; // slush: grey lumps with melt water standing between them
            vec3 cL=mix(mix(vec3(.27,.285,.29),vec3(.64,.68,.71),clamp(lump,0.,1.)),vec3(.075,.092,.098),pud);
            c=mix(c,cL,K.y);mxR=mix(mxR,mix(.48,.05,pud),K.y);mxN=mix(mxN,((texture2D(nT,p*.55).rg-.5)*1.1*nr+(texture2D(nT,p*1.7).rg-.5)*.7*n2)*(1.-pud),K.y);
            vec3 cG=mix(vec3(.130,.114,.095),vec3(.43,.385,.32),g1.w*.6+g3.w*.4)*mix(.80,.40+.85*g1.z,nr);cG=mix(cG,vec3(.235,.205,.17)*(.7+.6*a4.g),clamp(lane*.30+rut*.50,0.,1.));
            cG=mix(cG,vec3(.82,.86,.91),smoothstep(.60,.70,a3.r*.6+a2.g*.4+(1.-lane)*.05)*.85*(1.-rut)); // last night's snow in the hollows
            c=mix(c,cG,K.z);mxR=mix(mxR,.93,K.z);mxN=mix(mxN,g1n*(1.05-.5*lane)+g3n*.35,K.z);
            float dmp=smoothstep(.50,.62,a1.b*.6+a3.g*.4),ck=smoothstep(.020,.004,abs(a2.r-.5))*step(.47,a3.b),m=vMapUv.x*8.;
            vec3 cT=vec3(.050,.051,.055)*(.55+.9*mix(.5,g3.w,n2)+.35*a4.g);cT=mix(cT,vec3(.090,.089,.087),lane*.45);cT*=(1.-.6*ck)*mix(1.,.55,dmp);
            float paint=max(smoothstep(.085,.055,abs(vE-.62)),smoothstep(.085,.055,abs(vE-uW))*step(fract(m/9.),.34))*smoothstep(.22,.46,a4.r*.6+a2.b*.25+a4.b*.2);cT=mix(cT,vec3(.60,.60,.57),paint*.9);
            cT=mix(cT,mix(vec3(.24,.21,.17),vec3(.74,.77,.80),smoothstep(.4,.6,a3.r)),smoothstep(.75,.0,vE+rag*.9)*.85);
            c=mix(c,cT,K.w);mxR=mix(mxR,mix(.80,.22,dmp),K.w);mxN=mix(mxN,g3n*.30*(1.-dmp*.7),K.w);
            float kC=0.;
            #ifdef COBBLE
            { kC=smoothstep(.36,.60,vC.z*1.4-.2+rag*.55);vec2 al=normalize(vC.xy),ac=vec2(al.y,-al.x),q=vMapUv.yx*3.2;vec3 V=normalize(cameraPosition-wP); // stone setts in arcs, frost on the tops, ice in the joints
              #ifdef FINE
              q-=vec2(dot(V.xz,ac),dot(V.xz,al))/max(V.y,.24)*(1.-texture2D(sT,q).z)*.012*nr;
              #endif
              vec4 s=texture2D(sT,q);float jo=1.-smoothstep(.14,.46,s.z),gz=smoothstep(.50,.62,a1.b*.55+a3.g*.45),fr=smoothstep(.46,.68,a1.r*.35+a3.r*.40+a2.b*.25)*(1.-.7*lane),sn=smoothstep(.95,.05,vE+rag*1.2),ij=jo*smoothstep(.30,.55,a3.g*.6+a4.r*.4);
              vec3 cC=mix(vec3(.070,.074,.082),vec3(.26,.255,.25),s.w);cC=mix(cC,vec3(.235,.175,.125)*(.6+.7*s.w),step(.74,fract(s.w*9.7))*.7);cC*=mix(.30,1.,smoothstep(.10,.60,s.z));cC=mix(cC,cC*vec3(.62,.66,.72),gz*(1.-ij));
              cC=mix(cC,vec3(.58,.65,.74),ij*.72);cC=mix(cC,vec3(.62,.68,.76),fr*(.30+.35*a4.g));cC=mix(cC,vec3(.84,.89,.95),sn);
              c=mix(c,cC,kC);float rC=mix(mix(.50-.16*s.z,.10,gz*(1.-jo*.6)),.86,max(sn,fr*.6));mxR=mix(mxR,rC,kC);vec2 sl=(s.xy*2.-1.)*nr*(1.-.55*gz)*(1.-sn*.8)*(1.-fr*.3);mxN=mix(mxN,(ac*sl.x+al*sl.y)*1.15,kC); }
            #endif
            float kM=0.;
            #ifdef MUD
            { kM=smoothstep(.34,.60,vM.z*1.4-.2+rag*.8);vec2 al=normalize(vM.xy),ac=vec2(al.y,-al.x);float m=vMapUv.x*8.; // a lawn after the first cars: wheel tracks, clods, standing water, what is left of the grass and the snow
              vec3 u=vL+vec3((a1.r-a1.g)*1.5+(a2.b-.5)*.10,1.15+(a1.g-.5)*2.4+(a2.r-.5)*.5,-1.3+(a1.r-.5)*2.6+(a2.g-.5)*.5),q0=vec3(GRV(u.x),GRV(u.y)*.8,GRV(u.z)*.75),u1=u+.05,q1=vec3(GRV(u1.x),GRV(u1.y)*.8,GRV(u1.z)*.75);
              vec3 a5=texture2D(nT,p*1.9+.4).rgb,a6=texture2D(nT,mat2(.8,-.6,.6,.8)*p*4.3).rgb;float dp=max(q0.x,max(q0.y,q0.z)),sl=(max(q1.x,max(q1.y,q1.z))-dp)*20.,ch=a5.r*.45+a6.g*.25+a4.r*.35,lug=(abs(fract(m*5.2+abs(u.x)*2.6)-.5)*2.-.5)*q0.x*n2;
              vec3 cM=mix(vec3(.088,.056,.033),vec3(.275,.183,.107),clamp(ch*1.15-.20-dp*.32,0.,1.))*(.82+.36*a4.g);cM*=mix(1.,.62+.76*(a5.g*.6+a6.r*.4),nr*.8)*(1.+lug*.35);
              float gs=smoothstep(.52,.68,a4.g*.32+a3.g*.30+a2.r*.26+(1.-lane)*.26-dp*.55),bl=texture2D(nT,p*vec2(2.7,8.3)).r;vec3 cg=mix(vec3(.075,.088,.028),vec3(.275,.240,.108),a4.b*.5+g3.w*.5)*(.55+.9*bl);cM=mix(cM,cg,gs*.92);
              float sp=smoothstep(.565,.660,a3.r*.52+a1.r*.20+a4.r*.20+a2.b*.08+(1.-lane)*.07+(bl-.5)*.16*nr)*(1.-dp);cM=mix(cM,vec3(.80,.83,.87)*(.80+.28*a4.b),sp*(.72+.24*a4.b));
              float pv=(a3.g-.5)*1.15+(a1.g-.5)*.55+(a2.r-.5)*.30+dp*.15+.385,wm=smoothstep(.47,.565,pv)*(1.-gs)*(1.-sp),pd=smoothstep(.555,.605,pv)*(1.-gs)*(1.-sp);cM*=1.-.30*wm;cM=mix(cM,vec3(.066,.045,.029),pd*.9); // standing water with a wet rim
              c=mix(c,cM,kM);mxR=mix(mxR,mix(mix(mix(mix(.78,.56,dp),.34,wm),.92,max(gs,sp)),.06,pd),kM);
              mxN=mix(mxN,(ac*(sl*.085*nr)+al*(lug*.30)+((texture2D(nT,p*.73+.4).rg-.5)*1.5*nr+((a5.rg-.5)*1.15+(a6.rg-.5)*.80)*n2)*(1.-.5*dp)+g3n*.05)*(1.-pd)*(1.-.6*sp),kM); } // lumps, not pebbles
            #endif
            float wt=vW*smoothstep(.70,.35,a4.g*.5+a2.r*.5);c*=mix(1.,.50,wt*max(K.z,max(K.w,K.y*.5)));mxR=mix(mxR,.14,wt*.85);
            kAll=max(max(max(K.x,K.y),max(K.z,K.w)),max(kC,kM));diffuseColor.rgb=c;snowK*=1.-kAll;sssThin*=1.-max(max(K.z,K.w),max(kC,kM));causK*=1.-kAll; }
          #endif`)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef SMOOTHOUT\ngl_FragColor.a=1.-(1.-snowK)*clamp(1.08-roughnessFactor*1.45,0.,1.); // smoothness, read by the reflection pass\n#endif')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor*1.15,roughnessFactor*.72,grv),.92,snowK);'.replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replaceAll('vRoughnessMapUv', 'iUv')) + '\n#ifdef MIXED\nroughnessFactor=mix(roughnessFactor,mxR,kAll);\n#endif')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.directDiffuse+=vLamp*diffuseColor.rgb*.318;reflectedLight.directSpecular+=vLamp*(1.-roughnessFactor)*(1.-roughnessFactor)*.10;
          #ifdef COBBLE
          { vec3 VV=normalize(vViewPosition),sp=vec3(0.);float al=max(roughnessFactor*roughnessFactor,.035),nv=max(dot(normal,VV),.06); // the street lamps mirrored in wet stone and ice
            for(int i=0;i<8;i++){if(uGl[i].w<=0.)continue;vec3 L=(viewMatrix*vec4(uGl[i].xyz,1.)).xyz+vViewPosition;float d2=dot(L,L);L*=inversesqrt(d2);vec3 H=normalize(L+VV);float nh=max(dot(normal,H),0.),nl=max(dot(normal,L),0.),k=nh*nh*(al*al-1.)+1.;
              sp+=uGc[i]*uGl[i].w/(d2+2.)*al*al/(3.14159*k*k)*(.03+.97*pow(1.-max(dot(VV,H),0.),5.))*nl/(4.*max(nl,.08)*nv+.02);}
            reflectedLight.directSpecular+=min(sp,vec3(2.2)); }
          #endif
          #ifdef FINE
          { vec3 cl=vLamp*.30; // caustics: only where sun or floodlights actually land
            #if defined( SCATTER ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            cl+=sssOpen*sssS*max(dot(geometryNormal,directLight.direction),0.)*.30;
            #endif
            reflectedLight.directDiffuse+=cl*causK*uC.x*vec3(.55,.82,1.); }
          #endif`);
    };
    const mesh = this.add(new THREE.Mesh(g, m)); mesh.receiveShadow = true; mesh.frustumCulled = false; this.iceMesh = mesh; mesh.renderOrder = 1; // after the cars, so hidden ice is never shaded
  }

  // ---------- snow banks: soft, packed and icy layers that cars can dig into (snowbank.js, bank-view.js)
  #banks() { const v = this.banks = new BankView(this, snowMat(this, true)); this.add(v.group); this.wallTop = v.top; }

  // ---------- trees
  #trees() {
    const b = this.track.bounds, r = this.rand, N = this.look.trees, k = this.look.props, near = [], far = [];
    const tries = N * 9; for (let q = 0; q < tries && near.length < N; q++) {
      const a = r() * 6.283, rad = (k === 'lake' ? this.R + 95 + r() * 190 : r() ** 0.7 * (this.R + 150)); const x = b.cx + Math.cos(a) * rad, z = b.cz + Math.sin(a) * rad; const q2 = this.near(x, z); if (q2.e < 7.5) continue;
      const den = vnoise(x * 0.02 + 7, z * 0.02 + this.seed); if (den < this.land.den || !this.dry(x, z, 1.5)) continue;
      if (this.keep?.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2])) continue; if (this.town && z > 14 && z < 62 && x > -120 && x < 100 && r() < 0.72) continue; // keep the view from the curves onto the roofs
      if (k === 'bielsko') break; near.push([x, q2.e > 60 ? this.natural(x, z) : this.outside(x, z, q2), z, 0.75 + r() * 0.95]);
    }
    for (const [x, y, z, k] of near) this.solid.push([x, z, 1.35 * k, y + 7 * k]);
    const F = Math.round(this.land.far * this.Q.density); for (let q = 0; q < F * 4 && far.length < F; q++) { const a = r() * 6.283, rad = this.R + 110 + r() ** 0.8 * 520, x = b.cx + Math.cos(a) * rad, z = b.cz + Math.sin(a) * rad; if ((k === 'lake' && rad < this.R + 150) || (k === 'bielsko' && (rad < this.R + 215 || this.town.inside(x, z)))) continue; if (vnoise(x * 0.011 + 31, z * 0.011) < this.land.farDen || !this.dry(x, z, 2)) continue; far.push([x, this.natural(x, z), z, 0.9 + r() * 1.1]); }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: this.L.env * 0.6, side: THREE.DoubleSide }); if (this.Q.fine) detail(mat, TX.detailMap('crust'), { scale: 0.75, k: 0.75, rough: 0.25, far: 70 });
    const put = (geo, list, shadow) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), c = new THREE.Color(); list.forEach((p, i) => { Q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06)); M.compose(new V3(p[0], p[1] - 0.25, p[2]), Q, new V3(p[3] * (0.85 + r() * 0.3), p[3] * (0.9 + r() * 0.5), p[3] * (0.85 + r() * 0.3))); m.setMatrixAt(i, M); const g = 0.72 + r() * 0.35; m.setColorAt(i, c.setRGB(g, g, g)); }); m.castShadow = shadow; m.receiveShadow = shadow; m.computeBoundingSphere(); this.add(m); };
    const sn = this.land.snowy ?? 1, gold = k === 'quarry' ? [0.30, 0.135, 0.018] : null; if (!gold) { put(treeGeo(6, 7, true, sn), near, true); put(treeGeo(3, 4, false, sn), far, false); } // larches turn before they drop their needles
    else { const pick = (L, w) => L.filter((q, i) => ((i * 7) % 10 < 4) === w); put(treeGeo(6, 7, true, sn), pick(near, false), true); put(treeGeo(6, 7, true, sn, gold), pick(near, true), true); put(treeGeo(3, 4, false, sn), pick(far, false), false); put(treeGeo(3, 4, false, sn, gold), pick(far, true), false); }
  }

  // ---------- everything people built
  *#props() {
    const t = this.track, r = this.rand, town = this.town, inTown = (i) => town && t.low[(i + t.n) % t.n] > 0.05, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const std = (c, ro = 0.7, me = 0, ex = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: ro, metalness: me, envMapIntensity: this.L.env, ...ex }), fine = (m, kind = 'crease', o) => (this.Q.fine ? detail(m, TX.detailMap(kind), { scale: 0.45, k: 0.35, rough: 0.3, far: 60, ...o }) : m), bump = (t, k, o) => (this.Q.fine ? { normalMap: TX.bumpFrom(t.image, k, o) } : {});
    const alu = fine(std('#c9cdd2', 0.35, 0.9), 'crease', { scale: 1.1, k: 0.08, rough: 0.35, far: 40 }), dark = fine(std('#1a1c20', 0.65), 'grain', { scale: 1.6, k: 0.2, far: 25 }), night = this.L.lamps > 0;
    const at = (s, d) => { const p = t.pointAt(s, d); p.y = this.outside(p.x, p.z); return p; };
    // --- banner boards standing on the outside wall
    const bt = TX.bannerTexture(), bm = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: this.L.env, emissive: '#fff', emissiveMap: bt, emissiveIntensity: night ? 0.16 : 0 }); bm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing){float pl=vMapUv.y*30.;diffuseColor.rgb=vec3(.23,.19,.15)*(.75+.5*fract(sin(floor(pl)*12.9+floor(vMapUv.x*7.)*4.1)*43758.5))*(1.-.6*smoothstep(.42,.5,abs(fract(pl)-.5)));}').replace('#include <emissivemap_fragment>', 'if(gl_FrontFacing){\n#include <emissivemap_fragment>\n}else totalEmissiveRadiance=vec3(0.);'); }; fine(bm, 'crease', { scale: 0.42, k: 0.5, rough: 0.35, far: 80 }); const P = [], U = [], I = [], LM = []; let ad = 0;
    const board = (sd, i0, len) => { const cell = ad++ % 12, u0 = (cell % 2) / 2, v0 = 1 - ((cell / 2 | 0) + 1) / 6, m = len; for (let k = 0; k <= m; k++) if (!this.wallTop[sd][(i0 + k) % t.n]) return; const base = P.length / 3; for (let k = 0; k <= m; k++) { const i = (i0 + Math.round(k / m * len)) % t.n, w = this.wallTop[sd][i]; if (!w) return; const y0 = w[1] - 0.12; P.push(w[0], y0, w[2], w[0], y0 + 0.86, w[2]); const fu = sd > 0 ? k / m : 1 - k / m, u = u0 + (0.003 + fu * 0.994) / 2; U.push(u, v0 + 0.002, u, v0 + 1 / 6 - 0.002); if (k < m) { const a = base + k * 2; if (sd > 0) I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } };
    for (let i = 6; i < t.n - 10; i += 5) { if (inTown(i) || inTown(i + 5)) continue; const k = (t.k[i] + t.k[(i + 5) % t.n]) / 2, str = Math.abs(k) < 0.012, sd = k > 0 ? -1 : 1; if (str && (i % 25)) { if (i < 95 || r() < 0.35) { board(1, i, 4); if (i < 95) board(-1, i, 4); i += 0; } continue; } if (!str && r() < 0.9) board(sd, i, 4); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); bg.setIndex(I); bg.computeVertexNormals(); const bmesh = this.add(new THREE.Mesh(bg, bm)); bmesh.castShadow = true; bmesh.receiveShadow = true;
    // --- apex markers: striped foam poles on the inside of every bend
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6).translate(0, 0.7, 0), pts = []; for (let i = 0; i < t.n; i += 5) if (Math.abs(t.k[i]) > 0.03) { const w = this.wallTop[t.k[i] > 0 ? 1 : -1][i]; if (w) pts.push([w, (i / 5) & 1]); }
    const pm = new THREE.InstancedMesh(pole, std('#fff', 0.5), pts.length), M = new THREE.Matrix4(), cc = new THREE.Color(); pts.forEach(([w, c], i) => { M.makeTranslation(w[0], w[1] - 0.2, w[2]); pm.setMatrixAt(i, M); pm.setColorAt(i, cc.set(c ? '#e4321b' : '#1a49c8')); }); pm.castShadow = true; this.add(pm);
    // --- sprayed corner marks: a bar where the inside wall starts, arrows along both walls
    { const V = [], U = [], I = [], J = [0.15, 0.3, 0.45, 0.6, 0.75].map(colAt); const strip = (sd, i0, len, u0, u1) => { const base = U.length / 2; for (let k = 0; k <= len * 2; k++) { const r = (i0 * 2 + k + t.n * 2) % (t.n * 2); V.push({ g: sd, r, v: U.length / 2 }); J.forEach((j, q) => U.push(u0 + (u1 - u0) * k / (len * 2), q / (J.length - 1))); if (k < len * 2) for (let q = 0; q < J.length - 1; q++) { const a = base + k * J.length + q, b = a + J.length; if (sd > 0) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); } } };
      for (let i = 0; i < t.n; i++) { const k = t.k[i], p = t.k[(i + t.n - 1) % t.n]; if (Math.abs(k) > 0.03 && Math.abs(p) <= 0.03) { const s = k > 0 ? 1 : -1; strip(s, i, 2, 0, 0.5); strip(s, i + 3, 2, 0.5, 1); strip(-s, i + 5, 2, 0.5, 1); strip(-s, i + 9, 2, 0.5, 1); } }
      const g = new THREE.BufferGeometry(), N = U.length / 2; g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(N * 4).fill(1), 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); this.banks.setPaint(g, V, J); g.computeVertexNormals(); const st = TX.sprayTexture(); const m = this.add(new THREE.Mesh(g, std('#fff', 0.95, 0, { map: st, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, emissive: '#ff4a08', emissiveMap: st, emissiveIntensity: night ? 0.25 : 0.05 }))); m.receiveShadow = true; }
    // --- an inflatable arch and a footbridge, where the track is straight enough and no other lane is in the way
    const people = [], tr = this.track, clear = (f, half, reach) => { for (let q = 0; q < t.n / 3; q += 4) for (const s of [1, -1]) { const i = (Math.round(f * t.n) + s * q + t.n) % t.n; if (i < 118 || i > t.n - 25 || inTown(i)) continue; let ok = true; for (let e = -half; e <= half && ok; e += 2) if (Math.abs(t.k[(i + e + t.n) % t.n]) > 0.016) ok = false; for (const sd of [1, -1]) for (const d of [1.2, reach]) { if (!ok) break; const w = sd * (t.w[i] + d), c = this.near(t.px[i] + t.tz[i] * w, t.pz[i] - t.tx[i] * w); let di = Math.abs(c.i - i); di = Math.min(di, t.n - di); if (di > 12 || c.e < d - 0.5) ok = false; } if (ok) return i; } return -1; };
    const put = (g, i) => { g.position.set(t.px[i], tr.baseHeight(i, 0, 0), t.pz[i]); g.rotation.y = Math.atan2(t.tx[i], t.tz[i]); this.add(g); };
    const iA = this.land.soil ? -1 : clear(0.42, 6, 2.6); if (iA >= 0) { const R = t.w[iA] + 1.7, g = new THREE.Group(), c = this.land.arch, at2 = TX.archTexture('SLIDEWAYS', c[0], c[1]); const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.72, 18, 60, Math.PI), fine(std('#fff', 0.5, 0, { map: at2, emissive: '#fff', emissiveMap: at2, emissiveIntensity: night ? 0.12 : 0 }), 'crease', { scale: 0.5, k: 0.4 })); m.position.y = 0.35; m.castShadow = m.receiveShadow = true; g.add(m); for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 1.6, 18), std(c[0], 0.6)); q.position.set(s * R, -0.3, 0); g.add(q); } put(g, iA); for (const s of [1, -1]) this.solid.push([t.px[iA] + t.tz[iA] * s * R, t.pz[iA] - t.tx[iA] * s * R, 1.0, tr.baseHeight(iA, 0, 0) + 5]); this.keepAt = [t.px[iA], t.pz[iA], R + 3]; }
    const iB = this.land.soil ? -1 : clear(0.74, 5, 5.2); if (iB >= 0 && Math.min(Math.abs(iB - iA), t.n - Math.abs(iB - iA)) > 40) { const W = t.w[iB] + 2.0, H = 4.9, g = new THREE.Group(), q = []; q.push(box(W * 2 + 3.2, 0.16, 1.9, 0, H, 0)); for (const z of [-0.95, 0.95]) { q.push(box(W * 2 + 3.2, 0.07, 0.07, 0, H + 1.12, z), box(W * 2 + 3.2, 0.12, 0.12, 0, H - 0.5, z)); for (let x = -W - 1.5; x <= W + 1.5; x += 1.5) q.push(box(0.05, 1.7, 0.05, x, H + 0.3, z)); } for (const s of [-1, 1]) for (const x of [0.2, 1.5]) for (const z of [-0.95, 0.95]) q.push(box(0.09, H + 1, 0.09, s * (W + x), H / 2 - 0.45, z)); for (const s of [-1, 1]) for (let k = 0; k < 11; k++) q.push(box(0.9, 0.05, 0.34, s * (W + 0.85), H - 0.25 - k * 0.44, s * (1.15 + k * 0.34))); const m = new THREE.Mesh(mergeGeometries(q), alu); m.castShadow = m.receiveShadow = true; g.add(m);
      const bt2 = TX.archTexture(null, '#f6f6f2', '#e4321b'), bm2 = fine(std('#fff', 0.6, 0, { map: bt2, emissive: '#fff', emissiveMap: bt2, emissiveIntensity: night ? 0.2 : 0 })); for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 2.4, 1.0), bm2); b.position.set(0, H + 0.5, s * 1.02); if (s < 0) b.rotation.y = Math.PI; b.castShadow = true; g.add(b); } put(g, iB); for (const s of [1, -1]) for (const q of [-3.4, 0, 3.4]) { const d = s * (W + 0.85); this.solid.push([t.px[iB] + t.tz[iB] * d + t.tx[iB] * q, t.pz[iB] - t.tx[iB] * d + t.tz[iB] * q, 1.3, g.position.y + H + 1]); } const y0 = g.position.y + H + 0.1, a = g.rotation.y; for (let x = -W + 1; x < W - 0.6; x += 0.62) if (r() < 0.75) { const z = r() < 0.5 ? -0.55 : 0.55; people.push([g.position.x + Math.cos(a) * x + Math.sin(a) * z, y0, g.position.z - Math.sin(a) * x + Math.cos(a) * z, a + (z > 0 ? 0 : Math.PI)]); } this.keepBr = [t.px[iB], t.pz[iB], W + 6]; }
    // --- start gantry
    { const p = t.pointAt(2.5, 0), g = new THREE.Group(), W = t.w[0] + 1.9, parts = []; for (const s of [-1, 1]) { for (const [a, b] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) parts.push(box(0.07, 6.6, 0.07, s * W + a, 3.3, b)); for (let y = 0.4; y < 6.4; y += 0.6) { parts.push(box(0.6, 0.045, 0.045, s * W, y, -0.3), box(0.6, 0.045, 0.045, s * W, y, 0.3), box(0.045, 0.045, 0.6, s * W - .3, y + .3, 0), box(0.045, 0.045, 0.6, s * W + .3, y + .3, 0)); } } parts.push(box(W * 2, 0.09, 0.09, 0, 6.5, -0.3), box(W * 2, 0.09, 0.09, 0, 6.5, 0.3), box(W * 2, 0.09, 0.09, 0, 5.1, 0.3), box(W * 2, 0.09, 0.09, 0, 5.1, -0.3));
      const f = new THREE.Mesh(mergeGeometries(parts), alu); f.castShadow = true; g.add(f); const gt = TX.gantryTexture(t.def.name), gm = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.6, emissive: '#fff', emissiveMap: gt, emissiveIntensity: night ? 0.35 : 0.04 }); for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 0.8, 1.36), gm); q.position.set(0, 5.8, s * 0.36); if (s < 0) q.rotation.y = Math.PI; q.castShadow = true; g.add(q); }
      // start lights
      this.startLamps = []; const hs = new THREE.Mesh(box(2.9, 0.62, 0.2, 0, 4.62, -0.35), dark); g.add(hs); for (let i = 0; i < 5; i++) { const m = new THREE.MeshStandardMaterial({ color: '#1a0504', emissive: '#ff2a10', emissiveIntensity: 0, roughness: 0.4 }); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20).rotateX(Math.PI / 2), m); l.position.set(-1.12 + i * 0.56, 4.62, -0.47); g.add(l); this.startLamps.push(m); }
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.add(g); // checker line
      const ck = TX.canvas(256, 32), q = ck.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { q.fillStyle = (i + j) % 2 ? '#c5281a' : '#f6f6f2'; q.fillRect(i * 8, j * 8, 8, 8); } const lp = new THREE.Mesh(new THREE.PlaneGeometry(t.w[0] * 2, 1.2, 24, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: TX.tex(ck), roughness: 0.6, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); const a = lp.geometry.attributes.position, s0 = t.pointAt(0, 0), sy = Math.sin(s0.yaw), cy = Math.cos(s0.yaw); for (let i = 0; i < a.count; i++) { const lx = a.getX(i), lz = a.getZ(i), x = s0.x + sy * lz + cy * lx, z = s0.z + cy * lz - sy * lx; a.setXYZ(i, x, t.height(x, z, -1) + 0.012, z); } lp.receiveShadow = true; this.add(lp); }
    // --- grandstands with a crowd
    this.keep = [...(this.keep || []), this.keepAt, this.keepBr].filter(Boolean); const standAt = (s, side, len) => { const i = Math.round(s / t.ds) % t.n, d = side * (t.w[i] + 9), p = t.pointAt(s, d); if (this.near(p.x, p.z).e < 7.5 || !this.dry(p.x, p.z, len / 2)) return; const y0 = this.outside(p.x, p.z) - 0.3, g = [], yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // faces the track
      for (let k = 0; k < 6; k++) g.push(box(len, 0.5 + k * 0.62, 0.95, 0, (0.5 + k * 0.62) / 2, -k * 0.95)); g.push(box(len, 0.12, 6.4, 0, 6.5, -2.4)); for (const x of [-len / 2 + .2, 0, len / 2 - .2]) g.push(box(0.14, 6.6, 0.14, x, 3.3, -5.3), box(0.1, 6.5, 0.1, x, 3.25, 0.7)); const m = new THREE.Mesh(mergeGeometries(g), fine(std('#8d959f', 0.55, 0.4), 'crease', { scale: 0.8, k: 0.12, rough: 0.4 })); m.position.set(p.x, y0, p.z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; this.add(m); for (let q = -1.5; q <= 1.5; q++) this.solid.push([p.x + Math.cos(yaw) * q * len / 4 - Math.sin(yaw) * 2.4, p.z - Math.sin(yaw) * q * len / 4 - Math.cos(yaw) * 2.4, 3.6, y0 + 7]); const sn = new THREE.Mesh(box(len + .3, 0.34, 6.7, 0, 6.72, -2.4), fine(std('#f4f8fd', 0.9), 'crust', { scale: 0.35, k: 0.8, rough: 0.2 })); sn.position.copy(m.position); sn.rotation.y = yaw; sn.castShadow = true; this.add(sn); const bd = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.7), new THREE.MeshStandardMaterial({ color: '#e4321b', roughness: 0.6 })); bd.position.set(0, 0.55, 0.5); m.add(bd);
      for (let k = 0; k < 6; k++) for (let x = -len / 2 + 0.4; x < len / 2 - 0.3; x += 0.56) if (r() < 0.86) { const lx = x + (r() - .5) * .15, lz = -k * 0.95 + 0.05, sy = Math.sin(yaw), cy = Math.cos(yaw); people.push([p.x + cy * lx + sy * lz, y0 + 0.5 + k * 0.62, p.z - sy * lx + cy * lz, yaw]); } this.keep.push([p.x, p.z, len * 0.7 + 3]); };
    if (!town) { standAt(26, 1, 22); standAt(56, 1, 22); standAt(26, -1, 22); standAt(56, -1, 22); }
    else { // the whole town stands along the pavement
      for (let i = 0; i < t.n; i++) if (t.low[i] > 0.6) for (const sd of [1, -1]) for (const e of [2.05, 2.75]) if (r() < (e < 2.5 ? 0.62 : 0.34)) { const s = i * t.ds + r() * 0.8, p = t.pointAt(s, sd * (t.w[i] + e + r() * 0.35)); if (town.firs.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 0.9) || town.lamps.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 0.4)) continue; people.push([p.x, this.outside(p.x, p.z) - 0.02, p.z, Math.atan2(t.px[i] - p.x, t.pz[i] - p.z)]); }
      for (const _ of town.build(people, (a, b) => treeGeo(a, b, true, 0.55))) yield 'Town'; }
    for (let i = 0; i < t.n; i += 2) for (const sd of [1, -1]) { const k = t.k[i] * sd; if (k < 0.012 && !inTown(i) && r() < 0.42) { const e = 3.2 + r() * 2.4, d = sd * (t.w[i] + e), x = t.px[i] + t.tz[i] * d, z = t.pz[i] - t.tx[i] * d, q = this.near(x, z); if (q.e > 3 && this.dry(x, z, 0.8) && !town?.inside?.(x, z) && !this.keep.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2])) people.push([x, this.outside(x, z, q) - 0.05, z, Math.atan2(t.px[i] - x, t.pz[i] - z)]); } }
    crowdOf(this, people, std, r);
    // --- flags along the straight
    if (!town) { const fg = new THREE.PlaneGeometry(1.0, 2.6, 6, 10).translate(0.55, 3.5, 0), uT = { value: 0 }; this.anim.push((tt) => { uT.value = tt; }); const fl = []; for (let s = 10; s < 100; s += 11) for (const sd of [1, -1]) { const p = at(s, sd * (t.w[0] + 3.4)); if (this.near(p.x, p.z).e > 3) { fl.push(p); this.solid.push([p.x + Math.sin(p.yaw + 2.07) * 0.55, p.z + Math.cos(p.yaw + 2.07) * 0.55, 0.75, p.y + 5]); } }
      const poleG = new THREE.CylinderGeometry(0.03, 0.04, 5, 6).translate(0, 2.4, 0), A = new THREE.InstancedMesh(poleG, alu, fl.length); const fm = std('#fff', 0.8, 0, { side: THREE.DoubleSide }); fm.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x;transformed.z+=sin(q*5.-uT*7.+instanceMatrix[3].x+position.y*1.3)*.13*q;'); }; const B = new THREE.InstancedMesh(fg, fm, fl.length); fl.forEach((p, i) => { M.makeRotationY(p.yaw + 0.5); M.setPosition(p.x, p.y, p.z); A.setMatrixAt(i, M); B.setMatrixAt(i, M); B.setColorAt(i, cc.set(['#e4321b', '#f6f6f2', '#1a49c8'][i % 3])); }); A.castShadow = B.castShadow = true; this.add(A, B); }
    // --- floodlight masts
    if (this.lamps.length) { const mast = new THREE.CylinderGeometry(0.07, 0.12, 9.6, 7).translate(0, 4.8, 0), head = mergeGeometries([box(1.5, 0.5, 0.18, 0, 9.5, 0.12)]), lensG = mergeGeometries([-0.5, 0, 0.5].map((x) => new THREE.PlaneGeometry(0.4, 0.36).translate(x, 9.47, 0.22))); const n = this.lamps.length, A = new THREE.InstancedMesh(mast, dark, n), H = new THREE.InstancedMesh(head, dark, n), Lm = new THREE.InstancedMesh(lensG, new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d4').multiplyScalar(this.L.stars > 0.5 ? 5 : 3) }), n); this.lamps.forEach((l, i) => { M.makeRotationY(Math.atan2(l.tx, l.tz)); M.setPosition(l.x, l.y - 0.2, l.z); A.setMatrixAt(i, M); H.setMatrixAt(i, M); Lm.setMatrixAt(i, M); }); A.castShadow = true; this.add(A, H, Lm);
      const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(this.lamps.flatMap((l) => [l.x + l.tx * 0.3, l.y + 9.3, l.z + l.tz * 0.3]), 3)); const glow = new THREE.Points(gp, new THREE.PointsMaterial({ map: TX.softDot(128, 2.6), size: this.L.stars > 0.5 ? 13 : 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe3b0', opacity: this.L.stars > 0.5 ? 0.42 : 0.3, fog: false })); glow.frustumCulled = false; this.add(glow); }
    // --- chalets
    { const logT = TX.logTexture(); logT.repeat.set(2, 1); const wall = std('#fff', 0.82, 0, { map: logT, ...bump(logT, 4) }), roof = fine(std('#f3f7fc', 0.9), 'crust', { scale: 0.35, k: 0.8, rough: 0.2 }), stone = fine(std('#77797c', 0.92), 'crust', { scale: 0.7, k: 0.9, rough: 0.35 }), win = new THREE.MeshStandardMaterial({ map: TX.windowTexture(), emissive: '#ffb45e', emissiveMap: TX.windowTexture(), emissiveIntensity: night ? 3.6 : 0.15 }); const ws = [], rs = [], st = [], wn = []; const N = this.land.huts, b = t.bounds; let made = 0;
      for (let q = 0; q < 400 && made < N; q++) { const a = r() * 6.28, rad = this.look.props === 'lake' ? this.R + 85 + r() * 60 : this.R * 0.5 + r() * (this.R * 0.75), x = b.cx + Math.cos(a) * rad, z = b.cz + Math.sin(a) * rad, k = this.near(x, z); if (k.e < 17 || !this.dry(x, z, 9) || this.keep.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + 10)) continue; made++; this.keep.push([x, z, 9]); this.solid.push([x, z, 6, 1e3]); const y = (k.e > 60 ? this.natural(x, z) : this.outside(x, z, k)) - 0.6, w = 7 + r() * 3, d = 8 + r() * 4, h = 4.6 + r() * 1.4; M.makeRotationY((town ? Math.PI * (z > 30 ? 1 : 0) : Math.atan2(b.cx - x, b.cz - z)) + (r() - .5) * .6); M.setPosition(x, y, z); (this.huts ||= []).push({ M: M.clone(), w, d, h }); const T = (g) => g.applyMatrix4(M);
        st.push(T(box(w + .1, 1.6, d + .1, 0, 0.8, 0))); ws.push(T(box(w, h - 1.6, d, 0, 1.6 + (h - 1.6) / 2, 0))); const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, w * 0.36)]); ws.push(T(new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }).translate(0, h, -d / 2))); const sl = Math.atan(0.72), rl = w / 2 / Math.cos(sl) + 1.1; for (const s of [-1, 1]) rs.push(T(new THREE.BoxGeometry(rl, 0.5, d + 2).translate(s * (rl / 2 - 0.0), 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(-s * sl)).translate(0, h + w * 0.36 + 0.28, 0))); for (const wx of [-w * .28, 0, w * .28]) for (const wy of [2.5, 4.2]) if (wy < h) wn.push(T(new THREE.PlaneGeometry(1.0, 1.0).translate(wx, wy, d / 2 + 0.04))); for (const wz of [-d * .25, d * .2]) for (const s of [-1, 1]) wn.push(T(new THREE.PlaneGeometry(1.0, 1.0).rotateY(s * Math.PI / 2).translate(s * (w / 2 + .04), 2.9, wz))); }
      const toN = (a) => a.map((g) => (g.index ? g.toNonIndexed() : g)); for (const [g, m] of [[ws, wall], [rs, roof], [st, stone], [wn, win]]) if (g.length) { const q = new THREE.Mesh(mergeGeometries(toN(g)), m); q.castShadow = m !== win; q.receiveShadow = true; this.add(q); } }
    // --- service trucks behind the start
    for (let k = 0, made = 0; k < 30 && made < 5 && !town; k++) { const p = at(t.length - 8 - k * 7, (k % 2 ? 1 : -1) * (t.w[0] + 11)); if (this.near(p.x, p.z).e < 9.5 || !this.dry(p.x, p.z, 4) || this.keep.some((o) => Math.hypot(o[0] - p.x, o[1] - p.z) < o[2] + 3)) continue; made++; const c = ['#e4321b', '#f4f4ef', '#1f56d8', '#f2b705', '#16181d'][made % 5], g = new THREE.Group(), bx = new THREE.Mesh(box(2.5, 2.7, 6.2, 0, 2.1, -0.6), fine(std(c, 0.42), 'crease', { scale: 0.7, k: 0.10, rough: 0.35 })), cb = new THREE.Mesh(box(2.4, 2.1, 1.8, 0, 1.7, 3.5), std('#eef0f2', 0.4)), gl = new THREE.Mesh(box(2.2, 0.8, 0.1, 0, 2.2, 4.42), std('#0b0f14', 0.1, 0.3)); g.add(bx, cb, gl, new THREE.Mesh(box(2.2, 0.5, 7.5, 0, 0.6, 0.2), dark), new THREE.Mesh(box(2.6, 0.22, 6.3, 0, 3.55, -0.6), fine(std('#f5f8fc', 0.9), 'crust', { scale: 0.35, k: 0.8, rough: 0.2 }))); g.traverse((o) => { o.castShadow = o.isMesh; }); g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw + (k % 2 ? 0.2 : -0.2); this.add(g); this.keep.push([p.x, p.z, 6]); this.solid.push([p.x, p.z, 3.4, p.y + 4]); }
    if (!['forest', 'quarry', 'bielsko'].includes(this.look.props)) this.#lift();
    if (this.look.props === 'quarry') this.#quarry(fine);
    town?.lights();
  }
  // heaps of gravel by size, cut blocks, and a loading conveyor
  #quarry(fine) {
    const b = this.track.bounds, r = this.rand, geo = [], col = new THREE.Color(), belt = [], spot = (x0, z0, e, R) => { for (let k = 0; k < 60; k++) { const x = x0 + (r() - 0.5) * 40, z = z0 + (r() - 0.5) * 60, q = this.near(x, z); if (q.e > e && !this.keep.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + R)) { this.keep.push([x, z, R]); return { x, z, y: q.e > 60 ? this.natural(x, z) : this.outside(x, z, q) }; } } return null; };
    const heap = (p, R, h, c) => { const g = new THREE.ConeGeometry(R, h, 40, 14, true), a = g.attributes.position, C = new Float32Array(a.count * 3); col.set(c); for (let i = 0; i < a.count; i++) { let x = a.getX(i), y = a.getY(i) + h / 2, z = a.getZ(i); const d = Math.hypot(x, z) / R, n = fbm((x + p.x) * 0.5, (z + p.z) * 0.5, 3); y = h * Math.max(0, 1 - d) ** 1.08 - 0.12 * h * Math.exp(-((d * 5) ** 2)) + n * 0.35 * d; a.setXYZ(i, x * (1 + n * 0.16) + p.x, y + p.y - 0.4, z * (1 + n * 0.16) + p.z); const k = 0.8 + n * 0.5; C.set([col.r * k, col.g * k, col.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); geo.push(g); this.solid.push([p.x, p.z, R * 0.7, p.y + h * 0.6]); };
    for (const [x, z, R, h, c] of [[b.maxX + 6, 62, 9, 6.2, '#b3a48c'], [b.maxX + 8, 40, 7, 4.8, '#8d8272'], [b.maxX + 10, 86, 6, 4.0, '#6f6a62'], [52, 30, 5, 3.4, '#a59782'], [-70, 100, 6, 4.2, '#9a8c76']]) { const p = spot(x, z, 9 + R * 0.7, R + 1); if (!p) continue; heap(p, R, h, c); if (R > 8) { const top = new V3(p.x, p.y + h + 1.6, p.z), dir = new V3(0.94, 0, 0.34), end = top.clone().addScaledVector(dir, 20); end.y = this.near(end.x, end.z).e > 60 ? this.natural(end.x, end.z) : this.outside(end.x, end.z); const mid = top.clone().add(end).multiplyScalar(0.5), L = top.distanceTo(end), M = new THREE.Matrix4().lookAt(end, top, new V3(0, 1, 0)); M.setPosition(mid); belt.push(new THREE.BoxGeometry(1.1, 0.16, L).applyMatrix4(M)); for (const s of [-0.6, 0.6]) belt.push(new THREE.BoxGeometry(0.12, 0.5, L).translate(s, -0.1, 0).applyMatrix4(M)); for (const u of [0.3, 0.55]) { const q = top.clone().lerp(end, u), g = this.natural(q.x, q.z), hh = q.y - g + 0.5; for (const s of [-0.9, 0.9]) belt.push(new THREE.BoxGeometry(0.16, hh, 0.16).translate(q.x - dir.z * s, g + hh / 2 - 0.4, q.z + dir.x * s)); } } }
    if (geo.length) { const m = this.add(new THREE.Mesh(mergeGeometries(geo), fine(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: this.L.env * 0.6 }), 'crust', { scale: 1.6, k: 1.1, rough: 0.2, far: 60 }))); m.castShadow = m.receiveShadow = true; }
    if (belt.length) { const m = this.add(new THREE.Mesh(mergeGeometries(belt), new THREE.MeshStandardMaterial({ color: '#c98a1b', roughness: 0.55, metalness: 0.3, envMapIntensity: this.L.env }))); m.castShadow = m.receiveShadow = true; }
    const N = 34, blk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), fine(new THREE.MeshStandardMaterial({ color: '#8c857a', roughness: 0.9, envMapIntensity: this.L.env * 0.7 }), 'crust', { scale: 0.7, k: 0.9, rough: 0.25, far: 50 }), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new V3(0, 1, 0); let made = 0; for (let k = 0; k < 14 && made < N; k++) { const p = spot(b.cx + (r() - 0.5) * 200, b.cz + (r() - 0.5) * 90, 11, 4); if (!p) continue; const a = r() * 3.1; for (let j = 0; j < 3 && made < N; j++) { Q.setFromAxisAngle(up, a + (r() - 0.5) * 0.3); const w = 1.4 + r() * 1.1, h = 0.9 + r() * 0.4; M.compose(new V3(p.x + Math.cos(a) * j * 2.3 - (j === 2 ? Math.cos(a) * 3.4 : 0), p.y + h / 2 - 0.15 + (j === 2 ? h * 0.95 : 0), p.z - Math.sin(a) * j * 2.3 + (j === 2 ? Math.sin(a) * 3.4 : 0)), Q, new V3(w, h, 1.2 + r() * 0.5)); blk.setMatrixAt(made++, M); } } blk.count = made; blk.castShadow = blk.receiveShadow = true; blk.frustumCulled = false; this.add(blk);
  }
  // chairlift running past the circuit
  #lift() {
    const b = this.track.bounds, x0 = b.maxX + 34, z0 = b.minZ - 60, z1 = b.maxZ + 170, N = 7, mat = new THREE.MeshStandardMaterial({ color: '#3a424c', roughness: 0.5, metalness: 0.6 }), top = []; const pyl = [];
    for (let i = 0; i < N; i++) { const z = lerp(z0, z1, i / (N - 1)), x = x0 + i * 6, q = this.near(x, z), y = q.e > 60 ? this.natural(x, z) : this.outside(x, z, q); pyl.push(new THREE.CylinderGeometry(0.22, 0.4, 13, 9).translate(x, y + 6, z), new THREE.BoxGeometry(5, 0.3, 0.4).translate(x, y + 12.4, z)); top.push(new V3(x, y + 12.2, z)); }
    const m = new THREE.Mesh(mergeGeometries(pyl), mat); m.castShadow = true; this.add(m); const cab = []; const cable = (off) => { const pt = []; for (let i = 0; i < N - 1; i++) for (let k = 0; k < 10; k++) { const u = k / 10, p = top[i].clone().lerp(top[i + 1], u); p.y -= Math.sin(u * Math.PI) * 1.3; p.x += off; pt.push(p); } pt.push(top[N - 1].clone().add(new V3(off, 0, 0))); return new THREE.CatmullRomCurve3(pt); };
    const cs = [cable(2.2), cable(-2.2)], cg = mergeGeometries([new THREE.BoxGeometry(1.5, 1.5, 1.7).translate(0, -2.9, 0).toNonIndexed(), new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5).translate(0, -1.1, 0).toNonIndexed()]); for (const c of cs) this.add(new THREE.Mesh(new THREE.TubeGeometry(c, 90, 0.035, 4), mat));
    const n = 26, im = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.3, metalness: 0.1 }), n), M = new THREE.Matrix4(), cc = new THREE.Color(), v = new V3(); for (let i = 0; i < n; i++) im.setColorAt(i, cc.set(['#e4321b', '#f4f4ef', '#1a49c8'][i % 3])); im.frustumCulled = false; im.castShadow = true; this.add(im);
    this.anim.push((t) => { for (let i = 0; i < n; i++) { const s = i & 1, u = ((i / n) + t * 0.006) % 1; cs[s].getPoint(s ? 1 - u : u, v); M.makeTranslation(v.x, v.y, v.z); im.setMatrixAt(i, M); } im.instanceMatrix.needsUpdate = true; });
  }

  // ---------- falling snow, wrapped round the camera
  #snowfall() {
    const k = this.look.snowfall, n = Math.round((k ? 9000 * k : 500) * (0.4 + this.Q.density * 0.6)), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, cam: { value: new V3() }, px: { value: 1 }, col: { value: new THREE.Color(this.L.spray) }, al: { value: k ? 0.8 : 0.35 }, wind: { value: new THREE.Vector2(k ? 1.6 : 0.5, k ? 0.8 : 0.3) } },
      vertexShader: 'uniform float t,px;uniform vec3 cam;uniform vec2 wind;varying float a;void main(){vec3 B=vec3(34.,18.,34.);vec3 p=position*B;p.y-=t*(1.1+position.x*.9);p.xz+=t*wind+vec2(sin(t*1.3+position.z*40.),cos(t*1.1+position.x*40.))*.35;p=mod(p-cam,B)-B*.5+cam;vec4 q=viewMatrix*vec4(p,1.);float d=-q.z;a=smoothstep(17.,9.,d)*smoothstep(.4,1.6,d);gl_PointSize=min(px*(.028+.03*position.y)/max(d,.1),18.);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'uniform vec3 col;uniform float al;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,a*al*smoothstep(.5,.15,d));}' });
    const o = this.snowPts = this.add(new THREE.Points(g, m)); o.frustumCulled = false; this.flakes = m; this.anim.push((t, cam, hpx) => { m.uniforms.t.value = t; m.uniforms.cam.value.copy(cam.position); m.uniforms.px.value = hpx / Math.tan(cam.fov * Math.PI / 360) / 2 * 2; });
  }

  lights(n, green) { if (this.startLamps) this.startLamps.forEach((m, i) => { m.emissive.set(green ? '#12e05a' : '#ff2a10'); m.emissiveIntensity = green || i < n ? 6 : 0; }); }
  update(t, cam, hpx) { if (this.town && this.at) { const o = this.town.light(this.at[0], this.at[1] + 1.1, this.at[2], [0, 0, 0]); LAMP.x += (o[0] - LAMP.x) * 0.35; LAMP.y += (o[1] - LAMP.y) * 0.35; LAMP.z += (o[2] - LAMP.z) * 0.35; } this.sky.position.copy(cam.position); FOG.A.x = cam.position.y - (this.gy ?? 0); FOG.A.w = t; FOG.D.x = cam.position.x; FOG.D.y = cam.position.z; for (const f of this.anim) f(t, cam, hpx); }
  dispose() { this.water?.dispose(); this.shade?.dispose(); this.group.traverse((o) => { o.geometry?.dispose(); const m = o.material; for (const q of Array.isArray(m) ? m : m ? [m] : []) { for (const k in q) if (q[k]?.isTexture && !q[k].userData.keep) q[k].dispose(); q.dispose(); } }); this.noise?.dispose(); this.envRT?.dispose(); this.carRT?.dispose(); this.sunLight?.shadow?.map?.dispose(); }
}
