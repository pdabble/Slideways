// The way into the car: a flight that begins two hundred metres up the road, comes back along the track to the grid and ends in the driver's seat, or in whichever view was chosen.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
export const FAR = 200; // metres of road between the first picture and the car
// the last few metres, seen from the car: x to its left, y up from the road, z forwards. Past its side, where there is always room, and round to the view.
const LAST = {
  cockpit: (e, s) => [[s * 1.7, 3.0, 9], [s * 2.05, 2.35, 4.6], [s * 1.95, 1.75, 1.7], [s * 1.35, 1.34, e.z + 0.35]],
  bonnet: (e, s) => [[s * 1.7, 3.0, 9], [s * 2.3, 2.7, 4.2], [s * 2.2, 2.55, 0.2], [s * 0.9, e.y + 0.55, e.z - 1.5]],
  chase: (e, s) => [[s * 1.8, 3.1, 9], [s * 2.6, 2.7, 4.4], [s * 2.9, 2.45, -0.6], [s * 2.1, e.y + 0.1, -4.6]],
  far: (e, s) => [[s * 1.8, 3.4, 9], [s * 2.7, 3.2, 4.4], [s * 3.1, 3.4, -1], [s * 2.2, e.y - 0.1, -5.8]],
  tv: (e, s) => [[s * 1.9, 3.0, 11], [s * 2.6, 2.0, 7.4]],
};

export class Arrival {
  // end: { pos, quat, fov } of the view it leads to; side: where the driver sits (1 left, -1 right)
  constructor(world, track, car, view, end, side) {
    const t = track, W = world, c = car, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), L = (x, y, z) => V(c.x + x * cs + z * sn, c.y + y, c.z - x * sn + z * cs), e0 = end.pos, dx = e0.x - c.x, dz = e0.z - c.z, e = { x: dx * cs - dz * sn, y: e0.y - c.y, z: dx * sn + dz * cs };
    this.car = c; this.t = 0; this.inside = false; this.view = view; this.end = end; this.cut = view === 'tv'; const sd = side || 1;
    // down the middle of the road, corners rounded off; high at first, under the arches and the wires at the end. Where a crown or a roof is in the way, lower.
    const T = t.townAt, hung = (s) => { if (!T) return false; const m = ((s % t.length) + t.length) % t.length, a = T[0] - 14, b = T[1] + 14; return a <= b ? m > a && m < b : m > a || m < b; }; // a street with strings of lights across it
    const s0 = c.hint * t.ds, P = []; for (let r = FAR; r > 13; r -= 6) { let x = 0, z = 0, n = 0; for (let q = -12; q <= 12; q += 4) { const k = t.pointAt(s0 + r + q, 0); x += k.x; z += k.z; n++; } x /= n; z /= n; const g = t.pointAt(s0 + r, 0).y; let h = 3.3 + 9.5 * ss(r, 45, FAR); if (hung(s0 + r)) h = Math.min(h, 3.7); for (const q of [h, h * 0.6 + 1.3, 4.2, 3.3]) { h = q; if (W.room([x, g + q, z], 1.0)) break; } P.push([x, g, z, h]); }
    for (let k = 0; k < 3; k++) for (let i = 1; i < P.length - 1; i++) P[i][3] = Math.min(P[i][3], (P[i - 1][3] + P[i][3] * 2 + P[i + 1][3]) / 4);
    const pts = P.map(([x, y, z, h]) => V(x, y + h, z)); for (const q of LAST[view](e, sd)) pts.push(L(...q)); if (!this.cut) pts.push(e0.clone());
    this.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const N = 400, A = this.path.getPoints(N), D = [0]; this.pts = A; let len = 0; for (let i = 1; i <= N; i++) { len += A[i].distanceTo(A[i - 1]); D.push(len); } this.len = len;
    // time runs slower close to the car: the last metres count for more than the first hundred
    const C = [0]; for (let i = 1; i <= N; i++) C.push(C[i - 1] + (D[i] - D[i - 1]) * (1 + 5.5 * ss(D[i] - len, -34, -5))); this.D = D; this.C = C; this.T = 7.2;
    this.look = V(0, 0, 0); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = V(0, 1, 0); this.fresh = true;
  }
  #at(arr, v) { let a = 0, b = arr.length - 1; if (v >= arr[b]) return b; while (b - a > 1) { const m = (a + b) >> 1; arr[m] <= v ? (a = m) : (b = m); } return a + (v - arr[a]) / Math.max(1e-6, arr[b] - arr[a]); }
  #point(f, out) { const i = Math.min(this.pts.length - 2, Math.floor(f)), k = f - i; return out.copy(this.pts[i]).lerp(this.pts[i + 1], k); }
  get left() { return Math.max(0, this.T - this.t); }
  // moves the camera on by dt; end holds the pose of the view as it is now. Returns false when it has arrived.
  film(dt, cam) {
    this.t += dt; const u = clamp(this.t / this.T, 0, 1), x = u ** 0.86, k = x * x * (3 - 2 * x), f = this.#at(this.C, k * this.C.at(-1)), c = this.car, i = Math.min(this.pts.length - 1, Math.floor(f)), d = this.D[i], rem = this.len - d; const p = this.#point(f, cam.position);
    // eyes on the road ahead, then on the car, and in the last second forwards with the driver
    const g = this.#point(Math.min(this.pts.length - 1, this.#at(this.D, d + 34)), this.g ||= V(0, 0, 0)); g.y -= 2.6 * ss(rem, 20, 60); const a = this.a ||= V(0, 0, 0); a.set(c.x, c.y + 0.85, c.z); g.lerp(a, 1 - ss(rem, 26, 72)); if (this.fresh) this.look.copy(g); else this.look.lerp(g, 1 - Math.exp(-dt * 7)); this.fresh = false;
    this.m.lookAt(p, this.look, this.up); cam.quaternion.setFromRotationMatrix(this.m); const w = this.cut ? 0 : ss(u, 1 - 1.75 / this.T, 1 - 0.12 / this.T); if (w > 0) { cam.quaternion.slerp(this.end.quat, w); p.lerp(this.end.pos, w ** 4); }
    cam.up.set(0, 1, 0); cam.near = rem < 6 ? 0.05 : 0.2; cam.fov = 50 + (this.end.fov - 50) * w; cam.updateProjectionMatrix();
    if (this.view === 'cockpit' && !this.inside) { const X = p.x - c.x, Z = p.z - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); if (Math.abs(X * cs - Z * sn) < 0.98 && Math.abs(X * sn + Z * cs) < 1.6 && p.y - c.y < 1.6) this.inside = true; }
    return u < 1;
  }
}
