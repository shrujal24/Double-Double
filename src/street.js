// Looks of the Toronto street: shaded rooms behind upper windows, shop glass that is clear from the front
// and mirrors at a glancing angle, sunlit leaves, and asphalt with real surface detail and tree shade.
import * as THREE from 'three';

// Upper windows: a room is drawn behind the glass from the view direction ("interior mapping"), so
// thousands of windows have depth without any extra geometry.
let win = null;
export function windowMaterial() {
  if (win) return win;
  const m = win = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.05, metalness: 0, envMapIntensity: 1.35, name: 'window' });
  m.userData.keep = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp; varying vec3 vRd; flat varying float vRs;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 rmI = modelMatrix * instanceMatrix;
        #else
          mat4 rmI = modelMatrix;
        #endif
        vec3 tn = normalize(cross(vec3(0.0, 1.0, 0.0), normal)); vec3 cam = transpose(mat3(rmI)) * (cameraPosition - rmI[3].xyz);
        vec3 dv = position - cam; vRp = vec3(dot(position, tn), position.y, 0.0); vRd = vec3(dot(dv, tn), dv.y, -dot(dv, normal)); vRs = fract(rmI[3].x * 0.137 + rmI[3].z * 0.071);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRp; varying vec3 vRd; flat varying float vRs;
      float wh(vec2 p){ p = fract(p * vec2(123.34, 345.45) + vRs); p += dot(p, p + 34.345); return fract(p.x * p.y); }`)
      .replace('#include <emissivemap_fragment>', `{
        vec3 size = vec3(3.0, 3.25, 3.6); vec2 cell = floor(vec2(vRp.x / size.x, (vRp.y - 4.3) / size.y)); vec3 d = normalize(vRd);
        vec3 p = vec3(vRp.x - cell.x * size.x, vRp.y - 4.3 - cell.y * size.y, 0.0);
        vec3 t3 = (step(0.0, d) * size - p) / (d + 1e-5 * sign(d) + 1e-6); float t = min(t3.x, min(t3.y, t3.z)); vec3 q = p + d * t;
        float h = wh(cell), h2 = wh(cell + 17.0), lit = step(0.62, h2);
        vec3 wall = mix(vec3(0.42, 0.36, 0.28), vec3(0.30, 0.34, 0.38), h); vec3 c = wall;
        if (t == t3.y) c = d.y > 0.0 ? wall * 1.25 : vec3(0.20, 0.13, 0.08);
        else if (t == t3.z) { vec2 f = q.xy; float art = step(0.9, f.x) * step(f.x, 1.9) * step(1.3, f.y) * step(f.y, 2.1); c = mix(c, vec3(h2, h * 0.6, 0.3) * 0.5, art); c = mix(c, vec3(0.12, 0.09, 0.07), step(f.y, 0.85) * step(0.4, f.x) * step(f.x, 2.5)); }
        float fall = exp(-q.z * 0.42); vec3 room = c * mix(vec3(0.16, 0.18, 0.21) * (0.35 + fall), vec3(1.25, 0.86, 0.5) * (0.55 + 0.45 * q.y / size.y), lit);
        // blinds and curtains on some of them
        float drop = h > 0.55 ? size.y * (0.95 - 0.6 * wh(cell + 5.0)) : 9.0; if (p.y > drop) room = vec3(0.55, 0.51, 0.44) * (0.42 + 0.1 * step(0.5, fract(p.y * 9.0)));
        float cur = h < 0.3 ? smoothstep(0.75, 0.6, min(p.x, size.x - p.x)) : 0.0; room = mix(room, vec3(0.62, 0.57, 0.5) * (0.36 + 0.12 * sin(p.x * 42.0)), cur);
        totalEmissiveRadiance += room * 0.75;
      }`);
  };
  m.customProgramCacheKey = () => 'street-window';
  return m;
}

let glass = null;
function shopGlass() {
  if (glass) return glass;
  const m = glass = new THREE.MeshStandardMaterial({ color: '#0d1416', roughness: 0.03, metalness: 0, envMapIntensity: 1.6, transparent: true, opacity: 1, depthWrite: false, name: 'shopglass' });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); diffuseColor.a = mix(0.13, 0.62, fr); outgoingLight = outgoingLight / max(0.2, diffuseColor.a * 1.6);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'shopglass';
  return m;
}

// Called for every material of every loaded model.
export function dress(m) {
  if (m.name === 'window') return windowMaterial();
  if (m.name === 'shopglass') return shopGlass();
  if (m.name === 'brick' || m.name === 'trim' || m.name === 'metal') { m.normalScale?.set(1.2, 1.2); m.envMapIntensity = m.name === 'metal' ? 1 : 0.7; }
  if (m.name === 'leafcard') leaves(m);
  return m;
}

// Leaves let sunlight through: the shaded side glows softly instead of going black.
function leaves(m) {
  if (m.userData.leafy) return; m.userData.leafy = true;
  m.roughness = 0.8; m.envMapIntensity = 0.6; m.color.setRGB(0.74, 0.76, 0.62);
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mix(normal * faceDirection, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.55));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.60, 0.58, 0.2) * 0.2;');
  };
  m.customProgramCacheKey = () => 'leafcard';
}

// ---------- road ----------
const load = (u, srgb) => { const t = new THREE.TextureLoader().load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
let grey = null, nor = null;
// map: painted lines and colour; wet: 0..1; shade: strength of the leafy shade that falls across the lanes
export function roadMaterial(map, { rough = 0.82, wet = 0, shade = 0, tone = 1 } = {}) {
  grey ||= load('assets/textures/asphalt_02_grey_512.jpg'); nor ||= load('assets/textures/asphalt_02_nor_512.jpg');
  const m = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(tone, tone, tone), roughness: rough, metalness: 0, envMapIntensity: wet ? 1 : 0.55 });
  m.userData.textures = [grey, nor];
  m.onBeforeCompile = (s) => {
    s.uniforms.tGrey = { value: grey }; s.uniforms.tNor = { value: nor };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D tGrey, tNor;
      float rh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float rn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gd = texture2D(tGrey, vWp.xz / 3.1).r; float big = rn(vWp.xz * 0.11) * 0.6 + rn(vWp.xz * 0.37) * 0.4;
        diffuseColor.rgb *= mix(1.0, gd / 0.35, 0.75) * (0.86 + 0.28 * big);
        ${shade ? `{ vec2 w = vWp.xz; float a = rn(w * vec2(0.22, 0.13) + 3.0), b = rn(w * vec2(1.15, 0.8)), c = rn(w * vec2(3.1, 2.3)); float k = smoothstep(0.42, 0.62, a) * smoothstep(0.30, 0.62, b * 0.62 + c * 0.38); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.54, 0.62), k * ${shade.toFixed(2)}); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(roughness - ${(0.5 * wet).toFixed(2)} * smoothstep(0.45, 0.7, big) + (gd - 0.35) * 0.5, 0.05, 1.0);`)
      .replace('#include <normal_fragment_maps>', 'vec3 dn = texture2D(tNor, vWp.xz / 3.1).xyz * 2.0 - 1.0; normal = normalize(normal + (viewMatrix * vec4(dn.x, 0.0, -dn.y, 0.0)).xyz * 0.55);');
  };
  m.customProgramCacheKey = () => `road${wet}${shade}`;
  return m;
}
