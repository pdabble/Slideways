// Lighting and screen effects on top of three.js.
//  - patchShaders(): height fog with sun glow, shadows that soften with distance, light scattering inside snow.
//    These are edits to three's shader chunks, so every built-in material gets them.
//  - ScenePass: draws the scene, then ambient occlusion and ice reflections from its depth.
// ACES tone mapping and bloom live in main.js.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Plain objects, not Vector4: three copies vectors per material but shares plain objects, so one write reaches them all.
export const FOG = {
  A: { x: 0, y: 0, z: 0.2, w: 0 },   // camera height above the track, mist density, falloff per metre, time
  B: { x: 0, y: 1, z: 0, w: 0 },     // sun direction, glow strength
  C: { x: 1, y: 1, z: 1 },           // glow colour
  D: { x: 0, y: 0 },                 // camera x, z
  E: { x: 0, y: 0, z: 0.05, w: 0 },  // a layer of cloud: density in its middle (0: none), height of the middle, 1 / half thickness, height of the camera
  K: { x: 1, y: 1, z: 1, w: 0 },     // its colour, and how much thicker it looks with every metre of distance
};

// Light that catches the edge of cars, gloves and spectators from the floodlights. The sun's share is worked out in the shader.
export const RIM = { x: 0, y: 0, z: 0 };
export const OPEN = { x: 1, y: 0 }; // x: how much of the sky the cars can see; between houses it is less
// light added on top of the picture. Unlike AdditiveBlending it leaves alpha alone, where the ground keeps its smoothness for the reflections
export const GLOWS = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const LAMP = { x: 0, y: 0, z: 0 }; // street light falling on the cars right now; the town changes it as you drive
// How high the shadows of a town reach (shade.js). A: towards the sun, and the map's corner; B: scale, slope of the light, and how far in front of itself a wall looks (metres; 0: no map in use).
// The map must not call itself a texture, or three would copy it per material; as a plain thing it is shared, so one change reaches them all.
export const SHADE = { map: new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType), A: { x: 1, y: 0, z: 0, w: 0 }, B: { x: 1, y: 1, z: 1, w: 0 }, owner: null };
SHADE.map.isTexture = false; SHADE.map.magFilter = SHADE.map.minFilter = THREE.LinearFilter; SHADE.map.needsUpdate = true;
// A tunnel, for the one track that has one: inside there is no sun but what falls through the holes in its roof, and little light from the sky.
// A: where it starts (x, z) and which way it runs; B: length (0: none), half its width, height of the road at the start, and its gradient; H: the holes, x y z and radius each.
export const CAVE = { A: { x: 0, y: 0, z: 0, w: 1 }, B: { x: 0, y: 0, z: 0, w: 0 }, H: new Float32Array(20) };
export const reachUniforms = () => ({ shT: { value: SHADE.map }, shA: { value: SHADE.A }, shB: { value: SHADE.B }, cvA: { value: CAVE.A }, cvB: { value: CAVE.B }, cvH: { value: CAVE.H } });
export const OPT = { fine: true }; // surface detail maps on or off, set per quality level

// how much of the sun gets past houses and trees to a point w with the normal n
export const REACH = `uniform sampler2D shT;uniform vec4 shA,shB,cvA,cvB,cvH[5];
  float caveIn(vec3 w){if(cvB.x<1.)return 0.;vec2 q=w.xz-cvA.xy;float s=dot(q,cvA.zw),h=w.y-cvB.z-s*cvB.w;if(abs(q.x*cvA.w-q.y*cvA.z)>cvB.y||h>13.||h<-9.)return 0.;return smoothstep(-2.,7.,s)*smoothstep(cvB.x+2.,cvB.x-7.,s);}
  float caveSun(vec3 w){float o=0.;for(int i=0;i<5;i++){vec4 H=cvH[i];o=max(o,smoothstep(H.w*1.06,H.w*.78,length(w.xz+shA.xy*(H.y-w.y)/shB.z-H.xz)));}return o;}
  float sunOver(vec3 w,vec3 n){if(shB.w<.1)return 1.;vec2 p=w.xz+n.xz*shB.w,t=(vec2(-dot(p,shA.xy),p.y*shA.x-p.x*shA.y)-shA.zw)*shB.xy;if(t.x<0.||t.y<0.||t.x>1.||t.y>1.)return 1.;
    vec4 m=texture2D(shT,t);float s=smoothstep(-m.g,m.g,w.y+n.y*.12-m.r),h=w.y-m.a;if(s<=0.)return 0.;if(h>.25)m.b=texture2D(shT,t+vec2(h/shB.z*shB.x,0.)).b;return s*mix(m.b,1.,smoothstep(9.,15.,h));}
  vec3 caveTone(vec3 w){return mix(vec3(1.),vec3(.36,.48,.50),caveIn(w));}
  float sunReach(vec3 w,vec3 n){float r=sunOver(w,n),c=caveIn(w);return c>0.?mix(r,caveSun(w),c):r;}
`;

let patched = false;
export function patchShaders() {
  if (patched) return; patched = true; const C = THREE.ShaderChunk;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'toon', 'matcap', 'points', 'sprite', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, { fogA: { value: FOG.A }, fogB: { value: FOG.B }, fogC: { value: FOG.C }, fogE: { value: FOG.D }, fogL: { value: FOG.E }, fogK: { value: FOG.K } });
  for (const k of ['standard', 'physical']) { THREE.ShaderLib[k].uniforms.rimL = { value: RIM }; THREE.ShaderLib[k].uniforms.lampL = { value: LAMP }; THREE.ShaderLib[k].uniforms.openL = { value: OPEN }; }
  for (const k of ['lambert', 'phong', 'toon', 'standard', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, reachUniforms());
  C.lights_pars_begin = '#ifdef RIM\nuniform vec3 rimL,lampL;uniform vec2 openL;\n#endif\n' + REACH + C.lights_pars_begin;
  { const k = 'getDirectionalLightInfo( directionalLight, directLight );', L = C.lights_fragment_begin; if (!L.includes(k)) throw new Error('three changed: getDirectionalLightInfo');
    C.lights_fragment_begin = 'float townS=1.;\n#if defined( USE_FOG ) && NUM_DIR_LIGHTS > 0\ntownS=sunReach(cameraPosition+vFogW,(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz);\n#endif\n#ifdef SUNMASK\ntownS*=sunMask;\n#endif\n' + L.replace(k, k + '\n#ifdef SCATTER\ndirectLight.color*=pow(vec3(townS),vec3(1.,.82,.66));\n#else\ndirectLight.color*=townS;\n#endif\n'); }
  { // a headlight is a small lamp, not a mirror ball: its highlight on ice stays modest, the lens itself is what reflects
    const L = C.lights_fragment_begin, i = L.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'), j = L.indexOf('#pragma unroll_loop_end', i), n = L.indexOf('\n', i) + 1, e = j + '#pragma unroll_loop_end'.length;
    if (i > 0 && j > 0) C.lights_fragment_begin = L.slice(0, n) + 'vec3 spB=reflectedLight.directSpecular;\n' + L.slice(n, e) + '\nreflectedLight.directSpecular=spB+min((reflectedLight.directSpecular-spB)*.10,vec3(.9));\n' + L.slice(e);
  }
  C.lights_fragment_end += `
    #ifdef USE_FOG
    { float cv=caveIn(cameraPosition+vFogW);if(cv>0.){vec3 kd=mix(vec3(1.),vec3(.33,.48,.50),cv),ks=mix(vec3(1.),vec3(.18,.30,.40),cv);reflectedLight.indirectDiffuse*=kd;reflectedLight.indirectSpecular*=ks;
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=ks;
      #endif
    } }
    #endif
    #ifdef RIM
    { float rv=pow(1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.),3.2);vec3 rc=rimL*(.5+.5*dot(geometryNormal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));
      #if NUM_DIR_LIGHTS > 0
      rc+=directionalLights[0].color*townS*(.03+.40*pow(max(-dot(geometryViewDir,directionalLights[0].direction),0.),2.)); // strongest when backlit
      #endif
      reflectedLight.directSpecular+=rc*rv;reflectedLight.indirectDiffuse*=openL.x;reflectedLight.indirectSpecular*=mix(.3,1.,openL.x);
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=mix(.3,1.,openL.x);
      #endif
      #ifdef CABIN
      reflectedLight.directDiffuse+=lampL*(diffuseColor.rgb*.55+.007)*(.16+.84*max(dot(geometryNormal,vec3(.10,.72,-.42)),0.)); // the street's colours, coming in through the windscreen
      #elif !defined(CROWD)
      reflectedLight.directDiffuse+=lampL*diffuseColor.rgb*(.40+.60*dot(geometryNormal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz))*.318;
      #endif
    }
    #endif`;

  // ---------- fog: distance haze as before, plus mist lying on the ground and a glow towards the sun
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z;vFogW=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor;uniform float fogDensity;varying float vFogDepth;varying vec3 vFogW;uniform vec4 fogA,fogB,fogL,fogK;uniform vec3 fogC;uniform vec2 fogE;
    float fgH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float fgN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fgH(i),fgH(i+vec2(1,0)),f.x),mix(fgH(i+vec2(0,1)),fgH(i+vec2(1,1)),f.x),f.y);}
    vec3 applyFog(vec3 c){
      float L=length(vFogW);vec3 V=vFogW/max(L,.001);
      float k=clamp(fogA.z*vFogW.y,-12.,12.),I=abs(k)>.002?(1.-exp(-k))/k:1.;           // exact integral of exp(-height) along the ray
      vec2 w=(fogE+vFogW.xz)*.021;float n=fgN(w+fogA.w*.035)*.65+fgN(w*2.7-fogA.w*.05)*.35; // slow drifting banks
      float mist=fogA.y*exp(-fogA.z*max(fogA.x,-1.))*I*L*(.35+1.3*n*n*1.6);
      float f=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth-min(mist,2.2));
      float s=max(dot(V,fogB.xyz),0.);c=mix(c,fogColor+fogC*fogB.w*(pow(s,5.)*.35+pow(s,28.)),f);
      if(fogL.x>0.){float a=clamp((fogL.w-fogL.y)*fogL.z,-12.,12.),b=clamp((fogL.w+vFogW.y-fogL.y)*fogL.z,-12.,12.),q=b-a,h=tanh(a),J=abs(q)>.01?(tanh(b)-h)/q:1.-h*h; // exact integral of 1 / cosh^2 along the ray
        c=mix(c,fogK.xyz,1.-exp(-fogL.x*L*(1.+L*fogK.w)*max(J,0.)));}
      return c;}
    #endif`;
  C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=applyFog(gl_FragColor.rgb);\n#endif';

  // ---------- shadows: find what blocks the light, then blur by how far away it is. Uses three's PCF slot; PCFSoft (Low) is untouched.
  const S = C.shadowmap_pars_fragment, a = S.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = S.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), f = S.indexOf('float getShadow(');
  const g0 = S.indexOf('shadowCoord.z += shadowBias;', f), g1 = g0 + 'shadowCoord.z += shadowBias;'.length;
  C.shadowmap_pars_fragment = S.slice(0, f) + 'vec2 vogel(float i,float n,float a){float r=sqrt((i+.5)/n),t=i*2.3999632+a;return vec2(cos(t),sin(t))*r;}\n' + S.slice(f, g1) + '\nvec3 ddx=dFdx(shadowCoord.xyz),ddy=dFdy(shadowCoord.xyz);\n' + S.slice(g1, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      // depth of this surface as seen by the light, so a wide blur does not shadow its own slope
      float det=ddx.x*ddy.y-ddx.y*ddy.x;
      vec2 sl=abs(det)>1e-13?vec2(ddy.y*ddx.z-ddx.y*ddy.z,ddx.x*ddy.z-ddy.x*ddx.z)/det:vec2(0.);sl*=min(1.,1.9/max(length(sl),1e-4));
      float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,tx=1./shadowMapSize.x;
      float reach=max(shadowRadius*.034,3.*tx),bz=0.,bn=0.;
      for(int i=0;i<9;i++){vec2 o=vogel(float(i),9.,rot)*reach;float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+o)),z=shadowCoord.z+dot(sl,o);if(d<z-.00012){bz+=z-d;bn+=1.;}}
      if(bn>.5){float pen=clamp(bz/bn*shadowRadius,1.35*tx,reach),s=0.;
        for(int i=0;i<14;i++){vec2 o=vogel(float(i),14.,rot+1.7)*pen;s+=texture2DCompare(shadowMap,shadowCoord.xy+o,shadowCoord.z+dot(sl,o)-.00004-pen*.012);}
        shadow=s/14.;}
    ` + S.slice(b);

  // ---------- scattering: materials that define SCATTER let light wrap round and glow through (see world.js)
  const key = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', L0 = C.lights_fragment_begin, p = L0.indexOf(key), e = L0.indexOf('RE_Direct( directLight', p), e2 = L0.indexOf(';', e) + 1;
  if (p < 0 || e < 0) return; const call = L0.slice(L0.indexOf('getShadow(', p), L0.indexOf(': 1.0;', p));
  C.lights_fragment_begin = L0.slice(0, p) + `
    #ifdef SCATTER
      float sssS=(directLight.visible&&receiveShadow)?${call}:1.;vec3 sssOpen=directLight.color;directLight.color*=pow(vec3(sssS),vec3(1.,.82,.66)); // red dies first in snow, so shadow edges turn blue
    #else
      ${L0.slice(p, L0.indexOf(';', p) + 1)}
    #endif
    ` + L0.slice(L0.indexOf(';', p) + 1, e2) + `
    #if defined( SCATTER ) && defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
    { float nl=dot(geometryNormal,directLight.direction);vec3 w=vec3(.16,.27,.42),wr=clamp((nl+w)/(1.+w),0.,1.);
      reflectedLight.directDiffuse+=directLight.color*(wr*wr-vec3(clamp(nl,0.,1.))*clamp(nl,0.,1.))*(1.-clamp(nl,0.,1.))*BRDF_Lambert(material.diffuseColor);
      float back=pow(clamp(dot(geometryViewDir,-normalize(directLight.direction+geometryNormal*.35)),0.,1.),3.);
      reflectedLight.directDiffuse+=sssOpen*(.25+.75*sssS)*(back*sssThin+sssThin*.10*clamp(-nl+.4,0.,1.))*vec3(.42,.74,1.)*BRDF_Lambert(material.diffuseColor); }
    #endif
    ` + L0.slice(e2);
}

// ---------- fine surface detail for any material, with or without texture coordinates.
// Projects a detail map along the object's three axes; tilts the normal and varies the roughness.
export function detail(m, map, { scale = 8, k = 0.35, rough = 0.25, far = 14 } = {}) {
  if (!OPT.fine) return m;
  const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? prev.toString() : '';
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); s.uniforms.dT = { value: map }; s.uniforms.dK = { value: new THREE.Vector4(scale, k, rough, far) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dP,dN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndP=position;dN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 dP,dN;uniform sampler2D dT;uniform vec4 dK;uniform mat3 normalMatrix;
        vec3 dD;float dH;void dGet(float z){vec3 b=abs(normalize(dN));b=b*b*b*b;b/=b.x+b.y+b.z;vec3 q=dP*dK.x,x=texture2D(dT,q.zy).xyz,y=texture2D(dT,q.xz).xyz,w=texture2D(dT,q.xy).xyz;float f=smoothstep(dK.w,dK.w*.3,z);
          vec2 a=(x.xy*2.-1.)*b.x,c=(y.xy*2.-1.)*b.y,e=(w.xy*2.-1.)*b.z;dD=vec3(c.x+e.x,a.y+e.y,a.x+c.y)*f;dH=mix(.5,x.z*b.x+y.z*b.y+w.z*b.z,f);}`)
      .replace('#include <roughnessmap_fragment>', 'dGet(vViewPosition.z);\n#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(.5-dH)*dK.z*2.,.04,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+normalMatrix*dD*dK.y*faceDirection);');
  };
  m.customProgramCacheKey = () => 'detail' + own; return m;
}

// ---------- screen passes
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const VIEW = `varying vec2 u;uniform sampler2D tD;uniform vec4 pj;uniform vec2 nf,px;
  float Z(vec2 q){float d=texture2D(tD,q).x;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
  vec3 at(vec2 q,float z){return vec3((q*2.-1.+pj.zw)*z/pj.xy,-z);}
  vec2 snap(vec2 q){return (floor(q/px)+.5)*px;}
  vec3 P(vec2 q){q=snap(q);return at(q,Z(q));}
  vec2 scr(vec3 p){return (p.xy*pj.xy/-p.z-pj.zw)*.5+.5;}
  vec3 nrm(vec2 q,vec3 c){vec3 r=P(q+vec2(px.x,0.))-c,l=c-P(q-vec2(px.x,0.)),t=P(q+vec2(0.,px.y))-c,b=c-P(q-vec2(0.,px.y));
    return normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;

export class ScenePass extends Pass {
  constructor(scene, camera, { samples = 4, ao = 14, ssr = 26, planar = false, vol = 0 } = {}) {
    super(); this.scene = scene; this.camera = camera; this.lite = false; this.quad = new FullScreenQuad();
    const H = THREE.HalfFloatType, rt = (o) => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false, ...o });
    this.rt = rt({ depthBuffer: true, samples }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mirror = planar ? { rt: rt({ depthBuffer: true, samples: 0 }), cam: new THREE.PerspectiveCamera(), tm: new THREE.Matrix4(), p: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0), hide: [], set: false } : null;
    this.aoA = rt(); this.aoB = rt(); this.srA = rt(); this.srB = rt();
    const V = this.V = { tD: { value: this.rt.depthTexture }, tC: { value: this.rt.texture }, pj: { value: new THREE.Vector4() }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, up: { value: new THREE.Vector3() } };
    const mat = (fragmentShader, uniforms = {}, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms: { ...V, ...uniforms }, defines, depthTest: false, depthWrite: false, toneMapped: false });

    // occlusion: how much nearby geometry stands above each point. Second channel carries depth for the blur.
    this.mAO = mat(`${VIEW}
      void main(){vec2 c0=snap(u);float z=Z(c0);if(z>110.){gl_FragColor=vec4(1.,z,0.,1.);return;}
        vec3 p=at(c0,z),n=nrm(c0,p);float R=min(1.15,z*.42),rp=min(R*pj.y*.5/z,.16),a=ign(gl_FragCoord.xy)*6.2831853,s=0.;vec2 asp=vec2(pj.x/pj.y,1.);
        for(int i=0;i<AO_N;i++){float k=(float(i)+.5)/float(AO_N),t=float(i)*2.3999632*1.62+a;vec2 q=c0+vec2(cos(t),sin(t))*asp*rp*(k*k*.85+.05+k*.1);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;
          vec3 v=P(q)-p;float vv=dot(v,v),vn=dot(v,n)-.012*z*.12-.006,f=max(R*R-vv,0.);s+=f*f*f*max(vn/(vv+.004),0.);}
        float o=max(0.,1.-s*3.1/(float(AO_N)*pow(R,5.)));o=.14+.86*o;gl_FragColor=vec4(mix(o,1.,smoothstep(55.,110.,z)),z,0.,1.);}`, {}, { AO_N: ao });
    this.mBlur = mat(`varying vec2 u;uniform sampler2D t;uniform vec2 dir;void main(){vec3 c=texture2D(t,u).xyz;vec2 s=c.xz*.24;float w=.24;
        for(int i=1;i<4;i++)for(int k=-1;k<2;k+=2){vec3 q=texture2D(t,u+dir*float(i*k)).xyz;float g=(.22-.05*float(i))*max(0.,1.-abs(q.y-c.y)/(c.y*.035+.02));s+=q.xz*g;w+=g;}
        gl_FragColor=vec4(s.x/w,c.y,s.y/w,1.);}`, { t: { value: null }, dir: { value: new THREE.Vector2() } });

    // reflections: only where the ice wrote alpha < 1 (its smoothness). March the mirrored ray through the depth buffer.
    // On High a true mirror image (drawn from under the ice) is used wherever the ice lies in the mirror plane; the march covers the rest.
    this.mSR = mat(`${VIEW}uniform sampler2D tC;uniform vec3 up;
      #ifdef PLANAR
      uniform sampler2D tP;uniform mat4 wm,tm;uniform vec4 pl;
      #endif
      void main(){vec2 c0=snap(u);float g=1.-texture2D(tC,c0).a;gl_FragColor=vec4(0.);if(g<.02)return;float z=Z(c0);if(z>140.)return;vec3 p=at(c0,z),v=normalize(p);
        float h=ign(gl_FragCoord.xy),h2=ign(gl_FragCoord.yx+37.);vec3 n=normalize(mix(nrm(c0,p),up,.72));n=normalize(n+(vec3(h,h2,h*h2)-.4)*.035*(1.-g));
        float F=.035+.965*pow(1.-clamp(dot(-v,n),0.,1.),4.);vec4 mir=vec4(0.);
        #ifdef PLANAR
        { vec3 w=(wm*vec4(p,1.)).xyz;float e=dot(w,pl.xyz)-pl.w,k=smoothstep(1.1,.30,abs(e)-z*.004);if(k>0.){vec4 q=tm*vec4(w-pl.xyz*e*.5,1.);vec2 s=q.xy/q.w+(n-up).xy*vec2(.10,.16);mir=vec4(min(texture2D(tP,clamp(s,.002,.998)).rgb,vec3(6.))*F*g,F*g)*k;if(k>.98){gl_FragColor=mir;return;}} }
        #endif
        vec3 r=reflect(v,n);if(dot(r,up)<.0){gl_FragColor=mir;return;}float st=.10+z*.012,t=st*(.4+h);
        for(int i=0;i<SR_N;i++){vec3 q=p+r*t;if(q.z>-.15)break;vec2 s=scr(q);if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;float d=-q.z-Z(s);
          if(d>0.&&d<st*1.7+.25){float lo=t-st,hi=t;for(int k=0;k<5;k++){float m=(lo+hi)*.5;vec3 b=p+r*m;if(-b.z>Z(scr(b)))hi=m;else lo=m;}
            s=scr(p+r*hi);if(Z(s)>900.)break;if(texture2D(tC,s).a>.92){vec2 e=smoothstep(vec2(0.),vec2(.10,.06),s)*smoothstep(vec2(0.),vec2(.10,.06),1.-s);float w=F*g*e.x*e.y*smoothstep(150.,60.,t);gl_FragColor=mix(vec4(min(texture2D(tC,s).rgb,vec3(6.))*w,w),mir,mir.a/max(F*g,1e-4));return;}}
          st*=1.2;t+=st;}gl_FragColor=mir;}`, planar ? { tP: { value: this.mirror.rt.texture }, wm: { value: camera.matrixWorld }, tm: { value: this.mirror.tm }, pl: { value: new THREE.Vector4() } } : {}, planar ? { SR_N: ssr, PLANAR: '' } : { SR_N: ssr });
    this.mSB = mat(`varying vec2 u;uniform sampler2D t,tC;uniform vec2 px;float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){float g=1.-texture2D(tC,u).a;if(g<.01){gl_FragColor=vec4(0.);return;}vec4 s=texture2D(t,u);float w=1.,R=mix(13.,4.,g),a=ign(gl_FragCoord.xy+11.)*6.28; // ice smears its mirror image up and down
        for(int i=0;i<12;i++){float k=sqrt((float(i)+.5)/12.),q=float(i)*2.3999632+a;vec2 o=u+vec2(cos(q)*.45,sin(q)*1.25)*k*R*px;float m=step(.01,1.-texture2D(tC,o).a);s+=texture2D(t,o)*m;w+=m;}gl_FragColor=s/w;}`, { t: { value: this.srA.texture } });

    // On High: march through the mist, asking the shadow map at each step whether the sun gets there, and adding a cone under each nearby floodlight.
    this.vol = vol; if (vol) { this.volA = rt(); this.volB = rt(); this.lampP = Array.from({ length: 8 }, () => new THREE.Vector4()); this.lampD = Array.from({ length: 8 }, () => new THREE.Vector3());
      this.mVol = mat(`#include <packing>
        ${VIEW}${REACH}uniform sampler2D tS;uniform mat4 wm,sm;uniform vec3 sunV;uniform vec4 fogA,lp[8];uniform vec3 ld[8];uniform float gy;
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 c0=snap(u);float z=Z(c0);vec3 p=at(c0,z),d=normalize(p);float L=min(length(p),70.),st=L/float(VN),t=st*ign(gl_FragCoord.xy),a=0.,b=0.,c=max(dot(d,sunV),0.);
          float ph=.10+.55*pow(c,4.)+1.5*pow(c,24.);
          for(int i=0;i<VN;i++){vec3 q=d*t,w=(wm*vec4(q,1.)).xyz;float h=max(w.y-gy,0.),n=vn(w.xz*.10+fogA.w*.12+h*.3),dn=fogA.y*exp(-fogA.z*h)*(.4+1.2*n)+.0011;
            vec3 s=(sm*vec4(w,1.)).xyz;float lit=1.;if(all(greaterThan(s.xy,vec2(.002)))&&all(lessThan(s.xy,vec2(.998)))&&s.z<1.)lit=step(s.z-.0006,unpackRGBAToDepth(texture2D(tS,s.xy)));if(shB.w>.1)lit*=sunReach(w,vec3(0.));a+=dn*lit*st;
            for(int j=0;j<8;j++){if(lp[j].w<=0.)break;vec3 e=q-lp[j].xyz;float r=length(e),k=smoothstep(.70,.98,dot(e/r,ld[j]));b+=k*lp[j].w/(1.+r*r*.045)*(.004+dn)*(.55+.9*n)*st;}
            t+=st;}
          gl_FragColor=vec4(a*ph,z,b,1.);}`, { ...reachUniforms(), tS: { value: null }, wm: { value: camera.matrixWorld }, sm: { value: new THREE.Matrix4() }, sunV: { value: new THREE.Vector3() }, fogA: { value: FOG.A }, gy: { value: 0 }, lp: { value: this.lampP }, ld: { value: this.lampD } }, { VN: vol }); }

    this.mMix = mat(`varying vec2 u;uniform sampler2D tC,tA,tR,tD;uniform vec2 nf,hp;uniform float on;
      #ifdef VOL
      uniform sampler2D tV;uniform vec3 sunC,lampC;
      #endif
      float Z(vec2 q){float d=texture2D(tD,q).x;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
      void main(){vec3 c=texture2D(tC,u).rgb;if(on>.5){vec4 r=texture2D(tR,u);c=c*(1.-r.a)+r.rgb;float z=Z(u),s=0.,w=1e-4;vec2 vs=vec2(0.);
        for(int i=0;i<4;i++){vec2 o=(vec2(float(i&1),float(i>>1))-.5)*hp;vec2 q=texture2D(tA,u+o).xy;float g=1./(.02+abs(q.y-z)/z);s+=q.x*g;w+=g;
          #ifdef VOL
          vs+=texture2D(tV,u+o).xz*g;
          #endif
          }float ao=s/w,l=dot(c,vec3(.2126,.7152,.0722));
        ao=mix(ao,1.,smoothstep(.55,1.9,l)*.55);vec3 al=clamp(c/(l+.35),.05,.9)*min(1.,l*1.6+.15); // bright snow bounces light back into its own creases, so they stay blue rather than grey
        vec3 A=2.0404*al-.3324,B=-4.7951*al+.6417,D=2.7552*al+.6903;c*=max(vec3(ao),((ao*A+B)*ao+D)*ao);
        #ifdef VOL
        vs/=w;c+=sunC*vs.x+lampC*vs.y;
        #endif
        }
        gl_FragColor=vec4(c,1.);}`, { tA: { value: this.aoA.texture }, tR: { value: this.srB.texture }, hp: { value: new THREE.Vector2() }, on: { value: 1 }, ...(vol ? { tV: { value: this.volA.texture }, sunC: { value: new THREE.Color() }, lampC: { value: new THREE.Color('#ffdca6') } } : {}) }, vol ? { VOL: '' } : {});
    this.mats = [this.mAO, this.mBlur, this.mSR, this.mSB, this.mMix]; if (vol) this.mats.push(this.mVol);
  }
  setSize(w, h) { this.rt.setSize(w, h); const a = Math.max(2, Math.ceil(w / 2)), b = Math.max(2, Math.ceil(h / 2)); for (const t of [this.aoA, this.aoB, this.srA, this.srB]) t.setSize(a, b); this.mirror?.rt.setSize(a, b); this.volA?.setSize(a, b); this.volB?.setSize(a, b); this.V.px.value.set(1 / w, 1 / h); this.half = new THREE.Vector2(1 / a, 1 / b); this.mMix.uniforms.hp.value.copy(this.half); }
  #go(r, m, target) { this.quad.material = m; r.setRenderTarget(target); this.quad.render(r); }
  // Draw the scene from the camera's mirror position below the ice, clipped at the ice.
  #reflect(r) {
    const M = this.mirror, c = this.camera, v = M.cam, n = M.n, P = (this.t1 ||= new THREE.Vector3()).setFromMatrixPosition(c.matrixWorld), h = P.dot(n) - M.p.dot(n); this.mSR.uniforms.pl.value.set(n.x, n.y, n.z, h > 0.05 && !M.off ? n.dot(M.p) : 1e6); if (h <= 0.05 || M.off) return; /* off: nothing smooth in sight */
    const fwd = (this.t2 ||= new THREE.Vector3()).set(0, 0, -1).transformDirection(c.matrixWorld).reflect(n), up = (this.t3 ||= new THREE.Vector3()).set(0, 1, 0).transformDirection(c.matrixWorld).reflect(n); v.position.copy(P).addScaledVector(n, -2 * h); v.up.copy(up); v.lookAt(fwd.add(v.position)); v.near = c.near; v.far = c.far; v.updateMatrixWorld(); v.projectionMatrix.copy(c.projectionMatrix);
    M.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = (this.pl ||= new THREE.Plane()).setFromNormalAndCoplanarPoint(n, M.p); pl.constant += 0.04; pl.applyMatrix4(v.matrixWorldInverse); const k = (this.t4 ||= new THREE.Vector4()).set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = (this.t5 ||= new THREE.Vector4()).set((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q)); e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); // near plane laid along the ice
    const was = M.hide.map((o) => o.visible), au = r.shadowMap.autoUpdate; for (const o of M.hide) o.visible = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(M.rt); r.render(this.scene, v); r.shadowMap.autoUpdate = au; M.hide.forEach((o, i) => { o.visible = was[i]; });
  }
  #volume(r) {
    const w = this.world, L = w?.sunLight, U = this.mVol.uniforms, c = this.camera, B = this.mBlur.uniforms; if (!L?.shadow.map) return; U.tS.value = L.shadow.map.texture; U.sm.value.copy(L.shadow.matrix); U.sunV.value.copy(w.sun).transformDirection(c.matrixWorldInverse); U.gy.value = w.gy ?? 0; this.mMix.uniforms.sunC.value.set(w.L.sunCol).multiplyScalar(w.L.sunI * w.L.shaft);
    const near = w.lamps.map((l) => [l, (l.x - c.position.x) ** 2 + (l.z - c.position.z) ** 2]).sort((a, b) => a[1] - b[1]); for (let i = 0; i < 8; i++) { const l = near[i]?.[0]; if (!l) { this.lampP[i].w = 0; continue; } const p = (this.t1 ||= new THREE.Vector3()).set(l.x + l.tx * 0.3, l.y + 9.4, l.z + l.tz * 0.3).applyMatrix4(c.matrixWorldInverse); this.lampP[i].set(p.x, p.y, p.z, w.L.cone); this.lampD[i].set(l.tx * 0.42, -0.9, l.tz * 0.42).normalize().transformDirection(c.matrixWorldInverse); }
    this.#go(r, this.mVol, this.volA); for (let k = 0; k < 2; k++) { B.t.value = this.volA.texture; B.dir.value.set(this.half.x * (1 + k), 0); this.#go(r, this.mBlur, this.volB); B.t.value = this.volB.texture; B.dir.value.set(0, this.half.y * (1 + k)); this.#go(r, this.mBlur, this.volA); }
  }
  render(r, write) {
    const c = this.camera, auto = r.autoClear; r.autoClear = true; r.setRenderTarget(this.rt); r.render(this.scene, c); r.autoClear = false;
    const e = c.projectionMatrix.elements, V = this.V, on = !this.lite; V.pj.value.set(e[0], e[5], e[8], e[9]); V.nf.value.set(c.near, c.far); { const w = this.world, n = w?.track?.open && (this.mirror?.n || this.tilt?.n); /* the way ice faces: up on the circuits, square to the slope on the downhill run */ if (n) V.up.value.copy(n); else V.up.value.set(0, 1, 0); V.up.value.transformDirection(c.matrixWorldInverse); } this.mMix.uniforms.on.value = on ? 1 : 0;
    if (on) {
      const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const B = this.mBlur.uniforms;
      this.#go(r, this.mAO, this.aoA); B.t.value = this.aoA.texture; B.dir.value.set(this.half.x, 0); this.#go(r, this.mBlur, this.aoB); B.t.value = this.aoB.texture; B.dir.value.set(0, this.half.y); this.#go(r, this.mBlur, this.aoA);
      if (this.mirror) { r.autoClear = true; this.#reflect(r); r.autoClear = false; }
      this.#go(r, this.mSR, this.srA); this.#go(r, this.mSB, this.srB); if (this.vol) this.#volume(r); r.shadowMap.autoUpdate = au;
    }
    this.#go(r, this.mMix, this.renderToScreen ? null : write);
    if (this.spray) { const S = this.spray, U = S.uniforms, L = this.world.sunLight; U.tD.value = this.rt.depthTexture; U.ipx.value.copy(V.px.value); U.nf.value.copy(V.nf.value); U.sunV.value.copy(this.world.sun).transformDirection(c.matrixWorldInverse); if (L.shadow.map) { U.tS.value = L.shadow.map.texture; U.sm.value.copy(L.shadow.matrix); } r.render(S.scene, c); }
    r.autoClear = auto;
  }
  dispose() { this.rt.depthTexture.dispose(); for (const t of [this.rt, this.aoA, this.aoB, this.srA, this.srB, this.mirror?.rt, this.volA, this.volB]) t?.dispose(); for (const m of this.mats) m.dispose(); this.quad.dispose(); }
}
