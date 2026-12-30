// Unburnt fuel going off in the exhaust. One place decides when it bangs, and the sound, the flame, the sparks and the glow on the ground all follow it,
// for every car and in the replay as well.
import * as THREE from 'three';
const clamp = THREE.MathUtils.clamp;

// c.fire: k size of the flame now, blue the steady cone at full load, n bangs so far, v strength of the last one
export function fire(c, dt) {
  const e = c.spec.engine, F = (c.fire ||= { k: 0, blue: 0, hot: 0, n: 0, v: 0, g: c.gear, wait: 0, t: Math.random() * 9, seed: 0, new: false }); F.new = false; if (e.kind === 'ev') return F; if (!(dt > 0)) { F.g = c.gear; F.k = 0; return F; }
  const rev = c.rpm / e.limit, big = e.kind === 'turbo' ? 1.25 : 1; F.t += dt; F.wait -= dt; F.k *= Math.exp(-dt * (big > 1 ? 11 : 15)); if (F.k < 0.015) F.k = 0;
  F.blue += (clamp((rev - 0.70) / 0.25, 0, 1) * clamp(c.load * 1.6 - 0.6, 0, 1) - F.blue) * Math.min(1, dt * 14); if (c.load > 0.5) F.hot = Math.min(1, F.hot + dt * 1.2 * rev);
  const bang = (v) => { F.v = v * (0.6 + Math.random() * 0.5); F.k = Math.max(F.k, F.v * big); F.n++; F.seed = Math.random(); F.wait = 0.035 + Math.random() * 0.05; F.hot = Math.max(0, F.hot - 0.17); F.new = true; };
  if (F.g !== c.gear) { if (c.gear > F.g && F.g > 0 && rev > 0.45 && c.throttle > 0.3) bang(0.95); else if (c.gear > 0 && c.gear < F.g && F.hot > 0.3) bang(0.55); F.g = c.gear; } // the spark is cut for a moment while the gear goes in
  let p = 0; if (F.hot > 0.22 && c.load < 0.12 && rev > 0.42) p = 6 * big; else if (rev > 0.985 && c.throttle > 0.5) p = 9; // off the throttle, or on the limiter: bangs a second
  if (p && F.wait <= 0 && Math.random() < 1 - Math.exp(-p * dt)) bang(0.45 + 0.5 * F.hot); return F;
}

export const FLAME = { gain: 1 }; // main.js turns it down when there is no bloom to soften it
const N = 15; // puffs in a flame
export class Flame { // pipes: [x, y, z] of each mouth in body space, the flame leaves towards -z
  constructor(pipes, long = 1) {
    const pos = [], uv = [], pipe = [], s = [], idx = []; for (const p of pipes) for (let i = 0; i < N; i++) { const a = pos.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(0, 0, 0); uv.push(x, y); pipe.push(p[0], p[1], p[2]); s.push(i / (N - 1), i + p[0] * 13); } idx.push(a, a + 1, a + 2, a, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('pipe', new THREE.Float32BufferAttribute(pipe, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 2)); g.setIndex(idx);
    const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, U = this.U = { k: { value: 0 }, b: { value: 0 }, t: { value: 0 }, sd: { value: 0 }, len: { value: long }, g: { value: 1 }, lo: { value: 1 } };
    const noise = 'float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}';
    this.mat = new THREE.ShaderMaterial({ ...add, uniforms: U, vertexShader: `attribute vec3 pipe;attribute vec2 s;uniform float k,t,sd,len;varying vec2 q;varying float u,id,nr;void main(){u=s.x;id=s.y;q=uv;float K=min(k,1.3),w=mix(.055,.170,smoothstep(0.,.55,u))*(1.-.42*u*u)*(.55+.70*K);
        vec3 p=pipe+vec3(0.,u*u*.16*K,-(.20+K*.80*len)*u);p.xy+=vec2(sin(id*2.3+sd*40.+t*31.),cos(id*1.9+sd*23.+t*27.))*.050*u*K;vec4 m=modelViewMatrix*vec4(p,1.);m.xy+=q*w;nr=smoothstep(.25,1.3,-m.z);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform float k,b,t,sd,g;varying vec2 q;varying float u,id,nr;${noise}void main(){float r=length(q);if(r>1.)discard;float n=ns(q*2.4+vec2(id*7.3,t*19.+sd*9.))*.65+ns(q*5.3-vec2(id*3.1,t*33.))*.35,a=smoothstep(.98,.08,r+(n-.42)*.95*(.30+u)),h=a*(1.15-u*1.05); // hottest at the pipe, ragged and red at the end
        vec3 c=mix(vec3(1.,.13,.004),vec3(1.,.40,.02),smoothstep(.10,.55,h));c=mix(c,vec3(1.,.74,.26),smoothstep(.62,1.05,h));float K=min(k,1.2),f=a*min(1.,K*1.6)*nr;vec3 o=c*f*(.34+.62*K)*(.42+1.5*h*h)+vec3(.05,.20,1.)*a*nr*smoothstep(.75,0.,u)*(b*.55+K*.12);gl_FragColor=vec4(o*g,f*.56); // some body, or it turns pink in front of snow
        
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; m.castShadow = m.receiveShadow = false;
    this.lit = new THREE.ShaderMaterial({ ...add, uniforms: U, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float k,g,lo;varying vec2 q;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vec3(1.,.34,.06)*pow(1.-r,2.5)*min(k,1.2)*.34*g*lo,0.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const x = pipes.reduce((a, p) => a + p[0], 0) / pipes.length, z = pipes[0][2]; this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0).rotateX(-Math.PI / 2), this.lit); this.glow.position.set(x, 0, z - 0.45); this.glow.visible = false; this.glow.renderOrder = 2; this.glow.castShadow = false;
  }
  show(F, c, zc) { // F: what fire() worked out for this car
    const U = this.U, warm = (this.warm = (this.warm ?? 3) - 1) > 0, on = !!F && (warm || F.k > 0 || F.blue > 0.05); this.mesh.visible = on; this.glow.visible = !!F && (warm || F.k > 0.03); if (!on) return; /* drawn, but dark, for the first frames: the shaders are then ready before the first bang */ U.k.value = F.k; U.b.value = F.blue * (0.75 + 0.25 * Math.sin(F.t * 90)); U.t.value = F.t; U.sd.value = F.seed; U.g.value = FLAME.gain; U.lo.value = FLAME.low ?? 1;
    const W = c.wheels, back = (W[2].h + W[3].h) / 2, front = (W[0].h + W[1].h) / 2, g = this.glow, sl = (front - back) / (c.wx[0] - c.wx[2]); g.position.y = back + (g.position.z + zc - c.wx[2]) * sl + 0.02; g.rotation.x = -Math.atan(sl); // lies on the road, not on the car
  }
  dispose() { this.mat.dispose(); this.lit.dispose(); this.mesh.geometry.dispose(); this.glow.geometry.dispose(); }
}
