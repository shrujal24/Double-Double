// Third-person chase camera: critically damped follow, speed-sensitive field of view, a slight lean in
// corners, a small kick on impacts. "Reduce camera effects" turns the lean, kick and FOV changes off.
import * as THREE from 'three';
import { toWorld, elev, loopView, hillView } from './track.js';

const _w = {}, _a = {}, _t = new THREE.Vector3(), _l = new THREE.Vector3();
// How the view opens up at the stadium (lw) and over the mountain (hw). A phone held upright sees a narrow slice of the
// street, so there the camera goes farther out and turns more, or the ballpark stays beside the picture.
export const WIDE = { flat: { back: 7, up: 5.5, out: 9, look: 16, raise: 4.4, hillOut: 7, hillLook: 13, fov: 13 }, tall: { back: 9, up: 6, out: 11, look: 17, raise: 4.4, hillOut: 2, hillLook: 3.6, fov: 30 } };
const DISTANCE = { close: 0.82, normal: 1, far: 1.18 };
export class ChaseCamera {
  constructor(camera) {
    this.c = camera; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.roll = 0; this.back = 0; this.fov = 50; this.trauma = 0; this.t = 0;
    this.distance = 'normal'; try { const d = localStorage.getItem('ddd_cam'); if (DISTANCE[d]) this.distance = d; } catch { /* private mode */ }
    try { this.reduced = localStorage.getItem('ddd_calm') === '1' || (localStorage.getItem('ddd_calm') === null && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { this.reduced = false; }
  }
  setDistance(v) { this.distance = v; try { localStorage.setItem('ddd_cam', v); } catch { /* private mode */ } }
  setReduced(v) { this.reduced = v; try { localStorage.setItem('ddd_calm', v ? '1' : '0'); } catch { /* private mode */ } }
  target(R, P) {
    toWorld(R.s, R.d, _w);
    const fx = Math.sin(_w.h), fz = Math.cos(_w.h), portrait = innerHeight > innerWidth ? 1.25 : 1, near = DISTANCE[this.distance]; // narrow screens: pull back so the road fits
    // cinematic stretches: around the stadium and over the mountain the camera rises, drops back and leans its view to the right
    const lw = this.reduced ? 0 : loopView(R.s), hw = this.reduced ? 0 : hillView(R.s), V = portrait > 1 ? WIDE.tall : WIDE.flat; this.wide = lw * V.fov + hw * 13;
    const back = (6.7 + P.v * 0.009 + this.back + lw * V.back + hw * 3.4) * portrait * near, up = (3.7 + P.v * 0.004 + lw * V.up + hw * 7) * portrait * (0.4 + 0.6 * near), out = Math.min(lw * V.out + hw * V.hillOut, Math.max(0, R.d + 11.5));
    _t.set(_w.x - fx * back + fz * out, Math.max(elev(R.s - back), _w.y - 3) + up + R.y * 0.9, _w.z - fz * back - fx * out);
    toWorld(R.s + 16, R.d * 0.8 + lw * V.look + hw * V.hillLook, _a); _l.set(_a.x, _a.y + 0.75 + R.y * 0.8 + lw * V.raise - hw * 0.8, _a.z);
  }
  snap(R, P) { this.back = 0; this.target(R, P); this.pos.copy(_t); this.look.copy(_l); this.c.position.copy(_t); this.c.lookAt(_l); }
  update(dt, R, P, vBoost) {
    this.t += dt;
    const fx = this.reduced ? 0 : 1;
    // accelerating lets the truck pull ahead a little, braking brings it closer
    const want = fx * ((P.boosting ? 0.75 : 0) - (P.braking ? 0.45 : 0)); this.back += (want - this.back) * (1 - Math.exp(-dt * 2.6));
    this.target(R, P);
    const k = 1 - Math.exp(-dt * 14); this.pos.lerp(_t, k); this.look.lerp(_l, k);
    this.c.position.copy(this.pos);
    const sh = fx * Math.min(1, P.shake) ** 2 * 0.32;
    if (sh > 0.001) { const t = this.t; this.c.position.x += Math.sin(t * 47) * sh; this.c.position.y += Math.sin(t * 61 + 1) * sh * 0.8; this.c.position.z += Math.sin(t * 53 + 2) * sh; }
    this.c.lookAt(this.look);
    this.roll += (fx * P.vd * -0.0024 - this.roll) * (1 - Math.exp(-dt * 5)); this.c.rotateZ(this.roll);
    const fov = 50 + (this.wide || 0) + fx * ((P.boosting ? 7 : 0) + (P.v / vBoost) * 4); this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(this.c.fov - this.fov) > 0.01) { this.c.fov = this.fov; this.c.updateProjectionMatrix(); }
  }
}
