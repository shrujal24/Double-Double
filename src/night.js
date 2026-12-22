// Night: one switch for the whole game. No extra lights are added, so the same shaders serve day and night and switching is
// instant. Every lit material reads one shared number and, after dark, adds three things by itself: the truck's own headlights,
// the glow of street lamps close to the ground in the cities, and brighter windows (in the window, tower and facade looks).
import * as THREE from 'three';
import { store } from './store.js';

const shared = (v) => { v.clone = () => v; return { value: v }; }; // three.js copies the numbers of a material: this one stays the same object everywhere
export const uNight = shared(new THREE.Vector4(0, 0, 0, 0)); // amount, city glow, height of the road in view space, -
const uBeam = shared(new THREE.Vector3()), uAim = shared(new THREE.Vector3(0, 0, -1)), uSky = shared(new THREE.Vector3(0, 1, 0));
for (const k of ['standard', 'physical', 'lambert']) Object.assign(THREE.ShaderLib[k].uniforms, { uNight, uBeam, uAim, uSky });
const C = THREE.ShaderChunk;
C.lights_pars_begin = `uniform vec4 uNight; uniform vec3 uBeam, uAim, uSky;\n${C.lights_pars_begin}`;
C.lights_fragment_end += `
#ifndef NO_NIGHT
if (uNight.x > 0.0) {
  vec3 nq = -vViewPosition - uBeam; float nl = length(nq); vec3 nd = nq / max(nl, 0.01);
  float na = dot(nd, uAim), cone = smoothstep(0.84, 0.99, na) * smoothstep(0.4, 3.0, nl);
  float high = dot(-vViewPosition, uSky) - uNight.z, up = dot(normal, uSky);
  vec3 lamp = vec3(1.0, 0.93, 0.8) * cone * 7.0 / (1.0 + nl * nl * 0.003) * mix(0.4, 1.0, max(0.0, -dot(normal, nd))) * smoothstep(5.5, 1.0, high);
  vec3 town = vec3(1.0, 0.62, 0.34) * uNight.y * exp(-max(high, 0.0) * 0.13) * (0.6 + 0.4 * up);
  totalEmissiveRadiance += diffuseColor.rgb * (lamp + town) * uNight.x;
}
#endif`;

const dims = new Map();
const SKY = { sky: new THREE.Color('#070d20'), horizon: new THREE.Color('#1b2440'), town: new THREE.Color('#4a3a3e'), fog: new THREE.Color('#141a2c') };
const MOON = new THREE.Color('#9fb9ff'), _v = new THREE.Vector3();
export const night = {
  on: store.getItem('ddd_night') === '1', now: 0,
  set(on) { this.on = on; store.setItem('ddd_night', on ? '1' : '0'); },
  // dt 0 = at once
  step(dt, city) { this.now += ((this.on ? 1 : 0) - this.now) * (dt ? Math.min(1, dt * 3) : 1); if (Math.abs(this.now - (this.on ? 1 : 0)) < 0.002) this.now = this.on ? 1 : 0; const u = uNight.value; u.x = this.now; u.y += ((city ? 0.27 : 0.03) - u.y) * (dt ? Math.min(1, dt) : 1); },
  // colours of the sky, after the world has set those of the day
  paint(env) { const n = this.now; if (!n) return; env.sky.lerp(SKY.sky, n); env.horizon.lerp(_c.copy(SKY.horizon).lerp(SKY.town, Math.min(1, uNight.value.y * 2)), n); env.fog.lerp(SKY.fog, n); },
  light(sun, hemi, scene) {
    const n = this.now; for (const d of dims.values()) if (d.at !== n) { d.at = n; d.mat.color.copy(d.day).lerp(d.dark, n); d.mat.opacity = d.clear * (1 - n + n * d.fade); }
    if (!n) return; sun.color.lerp(MOON, n); sun.intensity *= 1 - 0.945 * n; hemi.intensity *= 1 - 0.5 * n; scene.environmentIntensity *= 1 - 0.86 * n; },
  // things that shine by themselves in the day (water, a rainbow) take another colour, or fade away, after dark
  dim(key, mat, color, fade = 1) { dims.set(key, { mat, day: mat.color.clone(), dark: new THREE.Color(color), clear: mat.opacity, fade, at: -1 }); },
  // where the headlights are and where they point: x, y, z of the nose, heading h
  aim(camera, x, y, z, h) {
    if (pool) pool.visible = this.now > 0.01; if (!this.now) return; const V = camera.matrixWorldInverse;
    uBeam.value.copy(_v.set(x + Math.sin(h) * 2.2, y + 0.95, z + Math.cos(h) * 2.2).applyMatrix4(V));
    uAim.value.copy(_v.set(Math.sin(h), -0.045, Math.cos(h)).transformDirection(V)); uSky.value.copy(_v.set(0, 1, 0).transformDirection(V)); uNight.value.z = _v.set(x, y, z).applyMatrix4(V).dot(uSky.value);
  },
};
const _c = new THREE.Color();

// The pool of light under a street lamp: it multiplies what is already drawn, so the pavement keeps its pattern.
let pool = null;
export function lampPool(z) {
  pool ||= new THREE.ShaderMaterial({
    name: 'pool', visible: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, uniforms: { uNight },
    vertexShader: 'varying vec2 u; varying float far; void main(){ u = uv - 0.5; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); far = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 u; varying float far; uniform vec4 uNight; void main(){ float r = length(u) * 2.0, k = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * k * k * k * (2.0 + k) * 3.4 * uNight.x * smoothstep(170.0, 90.0, far), 1.0); }',
  });
  return { geo: new THREE.CircleGeometry(6.5, 20).rotateX(-Math.PI / 2).translate(0, 0.2, z), mat: pool, noShadow: true };
}
