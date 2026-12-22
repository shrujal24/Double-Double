// Every tower in the city is one unit box drawn with this single material: the shader lays out the
// panes, mullions, floor slabs and balconies in real metres from the size of each instance, and tilts
// every pane a hair so the sky breaks up across the glass the way it does on a real curtain wall.
// One draw call for the whole skyline.
import * as THREE from 'three';

export function towerMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vON; varying vec3 vDim; flat varying float vSeed; varying vec3 vWN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 dim = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vDim = dim; vLoc = vec3(position.x, position.y + 0.5, position.z) * dim; vON = normal;
        vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLoc; varying vec3 vON; varying vec3 vDim; flat varying float vSeed;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float twRough, twMetal, twGlow; vec2 twTilt;
        float bar(float x, float w, float fw){ return 1.0 - smoothstep(w, w + fw, abs(x)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        twRough = 0.85; twMetal = 0.0; twGlow = 0.0; twTilt = vec2(0.0);
        vec3 tint = diffuseColor.rgb;
        if (abs(vON.y) > 0.5) { diffuseColor.rgb = vec3(0.42, 0.43, 0.44) * (1.0 - 0.7 * uNight.x); }
        else {
          bool side = abs(vON.x) > 0.5; float U = side ? vLoc.z + vDim.z * 0.5 : vLoc.x + vDim.x * 0.5, V = vLoc.y, W = side ? vDim.z : vDim.x;
          float style = vSeed; float n = max(2.0, floor(W / (style < 0.45 ? 1.6 : 3.1) + 0.5)); float cw = W / n, fh = 3.5;
          vec2 cell = vec2(floor(U / cw), floor(V / fh)); vec2 f = vec2(U - cell.x * cw, V - cell.y * fh);
          vec2 fw = vec2(fwidth(U), fwidth(V)) + 1e-4; float far = smoothstep(0.35, 1.2, max(fw.x / cw * 2.2, fw.y / fh * 2.2));
          float h = h21(cell + vSeed * 91.0), h2 = h21(cell.yx + vSeed * 37.0);
          float edge = bar(min(f.x, cw - f.x), 0.05, fw.x), slab = bar(min(f.y, fh - f.y), 0.16, fw.y);
          vec3 glass = mix(vec3(0.10, 0.17, 0.21), tint * 0.42, 0.45) * (0.8 + 0.4 * h);
          float frame; vec3 fc; float gl = 1.0;
          if (style < 0.45) { // curtain wall: thin mullions, dark spandrel at each floor
            frame = max(edge, slab * 0.85); fc = mix(vec3(0.62, 0.66, 0.68), tint, 0.4);
          } else if (style < 0.8) { // condo: white slab edges, glass balcony rails, every few bays a solid pier
            float pier = step(0.86, h21(vec2(cell.x, vSeed * 13.0))); frame = max(max(edge * 0.8, bar(min(f.y, fh - f.y), 0.24, fw.y)), pier); fc = mix(vec3(0.86, 0.85, 0.82), tint, 0.55);
            float rail = step(f.y, 1.25) * step(h21(vec2(cell.x, vSeed)), 0.6); glass = mix(glass, glass * 1.35 + vec3(0.05, 0.08, 0.09), rail);
          } else { // masonry or precast with punched windows
            float wx = smoothstep(cw * 0.2 - fw.x, cw * 0.2, f.x) * smoothstep(cw * 0.2 - fw.x, cw * 0.2, cw - f.x), wy = smoothstep(0.9 - fw.y, 0.9, f.y) * smoothstep(0.5 - fw.y, 0.5, fh - f.y);
            frame = 1.0 - wx * wy; fc = tint;
          }
          frame = mix(frame, style < 0.45 ? 0.12 : style < 0.8 ? 0.3 : 0.55, far);
          float lit = step(mix(0.9, 0.7, uNight.x), h2) * (1.0 - far); float blind = step(0.72, h) * step(fh * 0.55, f.y) * (1.0 - far);
          vec3 g = mix(glass, vec3(0.62, 0.62, 0.58), blind * 0.5); g = mix(g, vec3(0.95, 0.75, 0.45), lit * 0.55 * (1.0 - 0.8 * uNight.x)); fc *= 1.0 - 0.45 * uNight.x;
          diffuseColor.rgb = mix(g, fc, frame);
          twRough = mix(0.08, 0.72, frame); twMetal = mix(0.55, 0.0, frame); twGlow = lit * (1.0 - frame) * mix(0.25, 0.35 + 0.75 * h, uNight.x) + far * uNight.x * (0.02 + 0.5 * step(0.8, h21(floor(vec2(U / (cw * 2.0), V / (fh * 1.0))) + vSeed * 53.0)));
          twTilt = (vec2(h, h2) - 0.5) * 0.05 * (1.0 - frame) * (1.0 - far);
          diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 22.0, V); // streets are darker than the sky: cheap occlusion at the foot
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = twRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = twMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(twTilt, 0.0));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(vec3(1.0, 0.75, 0.45), vec3(1.0, 0.58, 0.28), uNight.x) * twGlow;');
    s.vertexShader = s.vertexShader.replace('varying vec3 vWN;', '');
  };
  m.customProgramCacheKey = () => 'tower';
  return m;
}
