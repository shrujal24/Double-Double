// The player's pickup: body on springs, spinning wheels, steering front wheels, brake lights, flag.
import * as THREE from 'three';
import { night } from './night.js';
import { toWorld, slopeAt } from './track.js';
import { flagTexture } from './textures.js';
import { model, whenLoaded } from './assets.js';

const _w = {};
// The antlers, made smaller around the middle of their roof bar, so they stay strapped on and hide less of the road.
const ANTLERS = 0.7, BAR_Y = 2.04;
export function trimAntlers(m) {
  m.updateMatrixWorld(true);
  m.traverse((o) => {
    if (!o.isMesh || o.material.name !== 'antler') return;
    const b = new THREE.Box3().setFromObject(o), at = o.parent.worldToLocal(new THREE.Vector3((b.min.x + b.max.x) / 2, BAR_Y, (b.min.z + b.max.z) / 2));
    o.position.sub(at).multiplyScalar(ANTLERS).add(at); o.scale.multiplyScalar(ANTLERS);
  });
  return m;
}
export class Truck {
  constructor() {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.body = new THREE.Group(); this.root.add(this.body);
    this.wheels = []; this.brake = null; this.spin = 0;
    this.roll = 0; this.rollV = 0; this.pitch = 0; this.pitchV = 0; this.heave = 0; this.heaveV = 0; this.lastV = 0; this.steer = 0; this.air = 0;
    this.addFlag();
    whenLoaded(['truck', 'truck_wheel'], () => {
      const m = model('truck'); if (!m) return;
      this.body.add(trimAntlers(m));
      for (const x of [-0.747, 0.747]) for (const z of [1.706, -1.286]) {
        const pivot = new THREE.Group(), w = model('truck_wheel'); pivot.position.set(x, 0.358, z); if (x < 0) w.rotation.y = Math.PI;
        const hub = new THREE.Group(); hub.add(w); pivot.add(hub); this.root.add(pivot); this.wheels.push({ pivot, hub, front: z > 0, y: 0.358 });
      }
      m.traverse((o) => { if (o.isMesh && o.material.name === 'paint') { const k = this.paint = o.material; k.clearcoat = 0.35; k.specularIntensity = 0.45; } });
      this.setPaint(this.color);
      m.traverse((o) => { if (o.isMesh && /tail|brake/i.test(o.material.name)) { o.material = o.material.clone(); this.brake = o.material; } });
      this.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
    });
  }
  // c: linear red, green and blue, or a colour as in a style sheet
  setPaint(c = [0.66, 0.004, 0.003]) { this.color = c; if (this.paint) { if (Array.isArray(c)) this.paint.color.setRGB(...c); else this.paint.color.set(c); } }
  addFlag() {
    const f = new THREE.Group(); f.position.set(-0.78, 1.28, -2.05); f.rotation.y = Math.PI / 2 - 0.75; f.scale.setScalar(0.36);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 0.8, roughness: 0.3 })); pole.position.y = 1.2; f.add(pole);
    const mat = new THREE.MeshStandardMaterial({ map: flagTexture('canada'), side: THREE.DoubleSide, roughness: 0.8 }); this.flagT = { value: 0 };
    mat.onBeforeCompile = (s) => { s.uniforms.ft = this.flagT; s.vertexShader = 'uniform float ft;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; { float x = position.x + 1.0; transformed.z += sin(x * 2.5 - ft * 5.0) * 0.12 * x; }'); };
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 10, 1), mat); flag.position.set(1, 1.8, 0); f.add(flag); this.flag = f; this.body.add(f);
  }
  // R: interpolated state { s, d, y }, P: simulation state, slope: road pitch
  update(dt, R, P, slope, time) {
    toWorld(R.s, R.d, _w);
    const o = this.root, sp = Math.max(P.v, 6);
    o.position.set(_w.x, _w.y + R.y, _w.z);
    o.rotation.y = _w.h - Math.atan2(P.vd, sp) + (P.iceT > 0 ? Math.sin(time * 9) * 0.12 : 0);
    const pitch = P.air ? Math.atan2(P.vy, Math.max(P.v, 8)) : Math.atan((slope || 0) + slopeAt(R.s));
    o.rotation.x += (-pitch - o.rotation.x) * (1 - Math.exp(-dt * 10));
    // springs: lean in corners, squat on the gas, dive on the brakes, bounce on bumps and landings
    const acc = dt > 0 ? Math.max(-45, Math.min(30, (P.v - this.lastV) / dt)) : 0; this.lastV = P.v;
    if (this.air && !P.air) this.heaveV -= 1.6; this.air = P.air;
    if (P.bump > 0.3) this.heaveV += Math.sin(time * 45) * P.bump * 9 * dt;
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.rollV += ((P.vd * 0.0075 - this.roll) * 90 - this.rollV * 11) * h; this.roll += this.rollV * h;
      this.pitchV += ((-acc * 0.0016 - this.pitch) * 80 - this.pitchV * 9) * h; this.pitch += this.pitchV * h;
      this.heaveV += (-this.heave * 160 - this.heaveV * 11) * h; this.heave += this.heaveV * h;
    }
    this.body.rotation.z = this.roll; this.body.rotation.x = this.pitch; this.body.position.y = Math.max(-0.12, Math.min(0.14, this.heave)) + Math.sin(time * 31) * 0.003 * Math.min(1, P.v / 30);
    this.steer += (Math.max(-1, Math.min(1, P.vd / 10)) * -0.32 - this.steer) * (1 - Math.exp(-dt * 12));
    this.spin = (this.spin + P.v * dt / 0.358) % (Math.PI * 2);
    for (const w of this.wheels) { w.hub.rotation.x = this.spin; if (w.front) w.pivot.rotation.y = this.steer; w.pivot.position.y = w.y - (P.air ? 0.1 : 0); }
    this.flagT.value = time * (1 + P.v / 30);
    if (this.brake) this.brake.emissiveIntensity = P.braking ? 4 : 0.4 + 0.9 * night.now;
  }
}
