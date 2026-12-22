// The traffic: 12 modelled vehicles in one file that share one picture and one material, so a street full of
// different cars costs a handful of draws. Every instance gets its own paint colour; a second picture says where the
// paint is (red channel), how rough (green) and how metallic (blue) each spot is, so glass, chrome and tyres keep theirs.
import * as THREE from 'three';
import { getProto, makeHandle, LITE } from './instancer.js';

let mat = null, pictures = null;
export function trafficReady() { // the pictures have to be there before the model is prepared
  const load = (n, srgb) => new THREE.TextureLoader().loadAsync(`assets/textures/${n}${LITE ? '_half' : ''}.webp`).then((t) => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  return (pictures ||= Promise.all([load('traffic', true), load('traffic_orm')]).then(([map, orm]) => {
    mat = new THREE.MeshStandardMaterial({ name: 'traffic', map, metalnessMap: orm, roughnessMap: orm, metalness: 1, roughness: 1, envMapIntensity: 1.1, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.userData.shared = mat.userData.tint = true;
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vPaint = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vPaint = instanceColor;
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint;').replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.0), vPaint, texture2D(metalnessMap, vMetalnessMapUv).r);');
    };
    mat.customProgramCacheKey = () => 'traffic';
  }).catch((e) => { pictures = null; throw e; }));
}
export const trafficMaterial = () => mat;

// which body, colour and roof sign a delivery or ride-share car gets; the same car always looks the same
const BODIES = ['car_sedan', 'car_suv', 'car_hatch', 'postvan', 'car_minivan', 'car_sedan', 'taxi', 'car_wagon', 'car_pickup', 'car_suv', 'car_compact', 'postvan', 'car_minivan', 'car_hatch', 'taxi'];
const ROOF = { car_compact: [1.3, -0.1], car_hatch: [1.33, -0.1], car_sedan: [1.32, -0.15], car_suv: [1.7, -0.2], car_minivan: [1.74, -0.1], car_wagon: [1.36, -0.2], car_pickup: [1.53, 0.35], postvan: [1.74, -0.3] };
// four famous-looking cars with maple leaf badges mixed into the traffic: [roof sign height, z], own paint colours
export const STARS = {
  owdy: [[1.43, -0.2], [0x8f1420, 0x5f666d, 0xe9e9e4, 0x17191c]], bmeh: [[1.4, -0.2], [0x1f4fa8, 0xe9e9e4, 0x2b2d31, 0xc9a227]],
  mersay: [[1.97, -0.3], [0x15171a, 0x6b7076, 0xe9e9e4, 0x2f4034]], moosetang: [[1.32, -0.25], [0xa5121d, 0x1d3f8f, 0xd9a514, 0x2c4a3a]],
};
for (const [, colours] of Object.values(STARS)) colours.forEach((c, i) => { colours[i] = new THREE.Color(c).getHex(THREE.LinearSRGBColorSpace); }); // their shader wants linear light
const STAR_NAMES = Object.keys(STARS);
const PAINT = [0xf2f2ee, 0x1b1d21, 0x8d949b, 0x9c1722, 0x1d3f73, 0x3d4a43, 0xc9b99a, 0x5a6470];
const hash = (s) => { const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); };
export function carHandle(e) {
  const k = hash(e.s), star = hash(e.s + 9.1) < 0.36 && STAR_NAMES[(hash(e.s + 5.3) * STAR_NAMES.length) | 0];
  const name = star && getProto(star) ? star : BODIES[(k * BODIES.length) | 0], body = getProto(name); if (!body) return null; // the four arrive a little after the start
  const paints = STARS[name]?.[1] || PAINT, roof = STARS[name]?.[0] || ROOF[name], sign = roof && getProto(`topper:${e.brand}`);
  const h = makeHandle(body, name === 'taxi' ? 0xffffff : name === 'postvan' ? 0xf4f4f0 : paints[(hash(e.s + 3.7) * paints.length) | 0]);
  if (sign) h.also = { h: makeHandle(sign), y: roof[0], z: roof[1] };
  return h;
}
export function busHandle(e) {
  const school = !e.go && hash(e.s) < 0.3, p = getProto(school ? 'schoolbus' : 'citybus');
  return p ? makeHandle(p, school ? 0xffffff : new THREE.Color(e.color || '#c8102e').getHex()) : null;
}
export function copHandle() {
  const p = getProto('police_car'); if (!p) return makeHandle(getProto('police'));
  const h = makeHandle(p); h.also = { h: makeHandle(getProto('coplights')), y: 0, z: 0 }; return h;
}
