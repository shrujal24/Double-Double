// The land itself: grass, fields and snow that vary from place to place instead of one flat colour, and the mountains
// that stand on the horizon from the end of the prairies to Vancouver.
import * as THREE from 'three';
import { uNight } from './night.js';

let grass = null;
const NOISE = `
  float lh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }`;

// crop: ripe wheat in rows · mown: the light and dark stripes a lawnmower leaves · leaves: fallen leaves lie on it
export function landMaterial({ mown = false, leaves = false, crop = false, ...opts }) {
  if (!grass) { grass = new THREE.TextureLoader().load('assets/textures/grass_ground_512.jpg'); grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.anisotropy = 4; } // plain numbers, not a colour picture
  const m = new THREE.MeshLambertMaterial(opts); m.userData.textures = [grass]; m.userData.keep = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.tGrass = { value: grass };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLand; uniform sampler2D tGrass;${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 lp = vLand.xz; float close = 1.0 - smoothstep(12.0, 90.0, vViewPosition.z), wide = ln(lp * 0.045) * 0.6 + ln(lp * 0.17 + 5.0) * 0.4;
      float blade = mix(0.5, texture2D(tGrass, lp / 2.3).r, 0.35 + 0.65 * close) + (texture2D(tGrass, lp / 11.0).r - 0.5) * 0.5;
      float green = clamp((diffuseColor.g - max(diffuseColor.r * 0.8, diffuseColor.b)) * 6.0, 0.0, 1.0);
      diffuseColor.rgb *= 0.62 + 0.76 * mix(0.5, blade, 0.35 + 0.65 * green);
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.78, 0.86, 0.72), vec3(1.22, 1.06, 0.9), smoothstep(0.25, 0.75, wide)), 0.35 + 0.65 * green);
      ${crop ? `{ vec2 q = vec2(lp.x + lp.y, lp.x - lp.y); float stalk = ln(q * 9.0) * 0.6 + ln(vec2(q.x * 14.0, vLand.y * 5.0 + q.y)) * 0.4; diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * stalk, close) * (0.82 + 0.36 * wide) * mix(0.6, 1.0, smoothstep(0.0, 0.7, vLand.y)); }` : ''}
      ${mown ? 'diffuseColor.rgb *= 1.0 + 0.1 * smoothstep(-0.12, 0.12, sin((lp.x * 0.8 + lp.y * 0.6) * 2.1)) * smoothstep(160.0, 40.0, vViewPosition.z);' : ''}
      ${leaves ? `{ vec2 q = lp * 2.6, i = floor(q), f = fract(q) - 0.5; float k = lh(i + 3.0), far = smoothstep(45.0, 14.0, vViewPosition.z); vec2 o = (vec2(lh(i + 7.0), lh(i + 11.0)) - 0.5) * 0.5; float on = step(k, 0.1 + 0.4 * wide * wide) * smoothstep(0.2, 0.13, length((f - o) * vec2(1.0, 1.5)));
        vec3 leaf = mix(vec3(0.5, 0.17, 0.02), vec3(0.62, 0.36, 0.04), lh(i)); diffuseColor.rgb = mix(diffuseColor.rgb, leaf, mix((0.1 + 0.4 * wide * wide) * 0.2, on, far)); }` : ''}`);
  };
  m.customProgramCacheKey = () => `land${mown}${leaves}${crop}`;
  return m;
}

// ---------- mountains ----------
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const ridges = (x, y, n) => { let sum = 0, amp = 0.5, last = 1; for (let k = 0; k < n; k++) { const v = (1 - Math.abs(noise(x, y) * 2 - 1)) ** 2; sum += v * amp * last; last = v; amp *= 0.55; x = x * 2.03 + 13.7; y = y * 2.03 + 7.1; } return sum; };

// One ring of ridges around the player, a single mesh. It follows the camera like the sky, so it never gets close.
export function mountainRange() {
  const N = 420, ROWS = 16, R0 = 1120, R1 = 1660, P = new Float32Array(N * ROWS * 3), I = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < N; i++) {
    const t = j / (ROWS - 1), a = ((i + (j % 2) * 0.5) / N) * Math.PI * 2, r = R0 + (R1 - R0) * t, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const big = 0.45 + 0.75 * noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 4), rise = Math.min(1, t * 1.35) ** 1.15, k = (j * N + i) * 3;
    P[k] = x; P[k + 1] = -14 + rise * (80 + 430 * ridges(x / 430, z / 430, 5)) * big; P[k + 2] = z;
    if (j) { const n = (i + 1) % N, p = (j - 1) * N, q = j * N; if (j % 2) I.push(p + i, q + i, p + n, p + n, q + i, q + n); else I.push(p + i, q + i, q + n, p + i, q + n, p + n); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { amount: { value: 1 }, haze: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0.4, 0.6, 0.5) }, uNight },
    vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP, vN; uniform float amount; uniform vec3 haze, sun; uniform vec4 uNight;${NOISE}
      void main(){
        vec3 n = normalize(vN); vec2 q = vP.xz / 26.0 + vP.y / 40.0; float rough = ln(q) * 0.6 + ln(q * 2.7) * 0.4; n = normalize(n + vec3(ln(q * 1.7) - 0.5, 0.0, ln(q * 1.7 + 31.0) - 0.5) * 0.9);
        float snow = smoothstep(0.16, 0.34, n.y * 0.5 + (vP.y - 110.0) / 430.0 + (rough - 0.5) * 0.5), trees = smoothstep(120.0, 60.0, vP.y + rough * 50.0);
        vec3 c = mix(mix(vec3(0.17, 0.19, 0.22) * (0.7 + 0.6 * rough), vec3(0.06, 0.1, 0.09), trees), vec3(0.86, 0.91, 0.98), snow * (1.0 - trees * 0.7));
        c *= (0.5 + 0.8 * max(0.0, dot(n, normalize(sun)))) * mix(vec3(1.0), vec3(0.055, 0.07, 0.12), uNight.x);
        c = mix(c, haze, mix(0.82, 0.16, smoothstep(0.0, 330.0, vP.y))); gl_FragColor = vec4(c, amount);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; return m;
}
