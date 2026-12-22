// One physically based material for every untextured surface in the game, so a whole vehicle, person or
// street prop is a single draw call. Per-vertex data carries what used to be separate materials:
//   color  rgb            base colour
//   aSurf  roughness, metalness, glow, paint mask (paint = tinted by the per-instance colour)
// Animated things (walkers, cyclists) store their poses in a small texture ("vertex animation texture")
// that the vertex shader samples, so hundreds of moving people cost no JavaScript at all.
import * as THREE from 'three';

export const animTime = { value: 0 };
export const blink = { value: 0 }; // flashes every police light bar together

function patch(shader, anim) {
  shader.uniforms.uTime = animTime; shader.uniforms.uBlink = blink;
  if (anim) { shader.uniforms.tVat = { value: anim.tex }; shader.uniforms.uFrames = { value: anim.frames }; }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 aSurf; varying vec3 vSurf;
      ${anim ? 'uniform highp sampler2D tVat; uniform float uFrames; uniform float uTime; attribute vec2 aAnim;' : ''}`)
    .replace('#include <color_vertex>', `
      vSurf = aSurf.xyz;
      vColor = vec4(color.rgb, 1.0);
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb *= mix(vec3(1.0), instanceColor, aSurf.w);
      #endif`);
  if (anim) shader.vertexShader = shader.vertexShader
    .replace('#include <beginnormal_vertex>', `
      float vf = fract(uTime * aAnim.y + aAnim.x) * uFrames; int f0 = int(vf); int f1 = f0 + 1; if (f1 >= int(uFrames)) f1 = 0; float fk = vf - float(f0);
      int vw = textureSize(tVat, 0).x; int vRows = textureSize(tVat, 0).y / (int(uFrames) * 2);
      ivec2 vc = ivec2(gl_VertexID % vw, gl_VertexID / vw);
      vec3 vPos = mix(texelFetch(tVat, vc + ivec2(0, f0 * 2 * vRows), 0).xyz, texelFetch(tVat, vc + ivec2(0, f1 * 2 * vRows), 0).xyz, fk);
      vec3 objectNormal = mix(texelFetch(tVat, vc + ivec2(0, (f0 * 2 + 1) * vRows), 0).xyz, texelFetch(tVat, vc + ivec2(0, (f1 * 2 + 1) * vRows), 0).xyz, fk);`)
    .replace('#include <begin_vertex>', 'vec3 transformed = vPos;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSurf; uniform float uBlink;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vSurf.z > 9.5 ? 4.0 * step(0.0, sin(uBlink + (vSurf.z > 10.5 ? 3.1416 : 0.0))) : vSurf.z * (1.0 + 1.5 * uNight.x * step(0.9, vSurf.z)));');
}

export const SURFACE = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1 });
SURFACE.onBeforeCompile = (s) => patch(s, null);
SURFACE.customProgramCacheKey = () => 'surface';

export function animatedSurface(anim) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => patch(s, anim);
  m.customProgramCacheKey = () => 'surface-vat';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  d.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = animTime; shader.uniforms.tVat = { value: anim.tex }; shader.uniforms.uFrames = { value: anim.frames };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2D tVat; uniform float uFrames; uniform float uTime; attribute vec2 aAnim;')
      .replace('#include <begin_vertex>', `
        float vf = fract(uTime * aAnim.y + aAnim.x) * uFrames; int f0 = int(vf);
        int vw = textureSize(tVat, 0).x; int vRows = textureSize(tVat, 0).y / (int(uFrames) * 2);
        vec3 transformed = texelFetch(tVat, ivec2(gl_VertexID % vw, gl_VertexID / vw) + ivec2(0, f0 * 2 * vRows), 0).xyz;`);
  };
  d.customProgramCacheKey = () => 'surface-vat-depth';
  return { material: m, depth: d };
}

const _c = new THREE.Color();
// Reads the look of an ordinary three.js material into the per-vertex numbers above.
export function surfOf(mat) {
  const c = _c.copy(mat.color || _c.set('#ffffff'));
  const n = (mat.name || '').toLowerCase();
  let rough = mat.roughness ?? 0.82, metal = mat.metalness ?? 0, glow = 0, paint = 0;
  if (mat.isMeshBasicMaterial) glow = 1;
  if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.05) { c.copy(mat.emissive); glow = Math.min(2.5, mat.emissiveIntensity); }
  if (n.startsWith('paint')) paint = 1;
  if (n === 'flasha') glow = 10; if (n === 'flashb') glow = 11;
  return { r: c.r, g: c.g, b: c.b, rough, metal, glow, paint };
}
