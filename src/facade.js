// Buildings a little further down the street, painted onto a box. Each model is photographed once, straight from the front and
// from the side, while the game loads; from about sixty metres on, the box with those pictures stands in for the model. It
// looks closer to the real thing than a model with most of its corners removed, and a whole building is ten triangles.
import * as THREE from 'three';
import { LITE } from './instancer.js';

const CELL = LITE ? 128 : 256, PER_ROW = 3, ROWS = 7, GAP = 3; // one building: two cells for its front, one for its side, two high
const W = CELL * 3 * PER_ROW, H = CELL * 2 * ROWS;
let target = null, photo = null, material = null, used = 0;
const mats = new Map(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();

// colours only, darker the further a part lies behind the front; stored as square roots, which keeps the dark tones smooth
function paint(m) {
  if (mats.has(m)) return mats.get(m);
  const p = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { map: { value: m.map || null }, tone: { value: m.color ? m.color.clone() : new THREE.Color(1, 1, 1) }, deep: { value: new THREE.Vector4() } },
    defines: { LIT: m.emissive && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > 0.3 ? '0.9' : '1.0', ...(m.map && { MAP: 1 }), ...(m.vertexColors && { TINT: 1 }), ...(m.name === 'window' && { GLASS: 1 }), ...(m.alphaTest > 0 && { CUT: 1 }) },
    vertexShader: `varying vec2 u; varying vec3 k, w, n; varying float back; uniform vec4 deep;
      #ifdef TINT
        attribute vec3 color;
      #endif
      void main(){ u = uv; k = vec3(1.0); w = position; n = normal;
      #ifdef TINT
        k = color;
      #endif
      back = max(0.0, deep.w - dot(position, deep.xyz)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 u; varying vec3 k, w, n; varying float back; uniform sampler2D map; uniform vec3 tone; uniform vec4 deep;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      void main(){ vec3 c = tone * k; float mark = LIT;
      #ifdef MAP
        vec4 t = texture2D(map, u); c *= t.rgb;
        #ifdef CUT
          if (t.a < 0.45) discard;
        #endif
      #endif
      #ifdef GLASS
        vec2 at = floor(vec2(w.x + w.z, w.y - 4.3) / vec2(1.5, 3.25)); float r = h(at), warm = step(0.74, h(at + 9.0));
        c = mix(mix(vec3(0.05, 0.07, 0.09), vec3(0.2, 0.26, 0.32), r), vec3(0.42, 0.28, 0.14), warm * 0.8); c *= 0.81; mark = 0.9;
      #endif
        c *= (0.74 + 0.34 * abs(dot(normalize(n), deep.xyz)) + 0.1 * n.y) * (0.5 + 0.5 * exp(-back * 0.9)); gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), mark); }`,
  });
  mats.set(m, p); return p;
}

// a picture is taken with smooth edges on a small sheet, then copied to its place on the big one
const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { from: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 u; uniform sampler2D from; void main(){ gl_FragColor = texture2D(from, u); }' }));
copy.frustumCulled = false; const plate = new THREE.Scene(); plate.add(copy);

function setup() {
  photo = new THREE.WebGLRenderTarget(CELL * 2, CELL * 2, { samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); copy.material.uniforms.from.value = photo.texture;
  target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); target.texture.anisotropy = 8;
  material = new THREE.MeshStandardMaterial({ map: target.texture, roughness: 0.8, envMapIntensity: 0.7, alphaTest: 0.5, name: 'facade' });
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 shot = texture2D(map, vMapUv); diffuseColor.rgb *= shot.rgb * shot.rgb / max(0.5, shot.a * shot.a); diffuseColor.a *= shot.a;')
    // panes and lit shops are marked by a slightly lower alpha: after dark some of them shine
    .replace('#include <emissivemap_fragment>', `if (uNight.x > 0.0) { float pane = smoothstep(0.975, 0.92, shot.a) * smoothstep(0.7, 0.85, shot.a); vec2 at = floor(vMapUv * vec2(${(W / CELL * 13).toFixed(1)}, ${(H / CELL * 7).toFixed(1)})); float r = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453), warm = smoothstep(0.02, 0.1, shot.r * shot.r - shot.b * shot.b);
      totalEmissiveRadiance += vec3(1.0, 0.68, 0.38) * pane * max(warm, step(0.62, r) * 0.7) * uNight.x * 0.75; }`); };
  material.customProgramCacheKey = () => 'facade';
}

// where most of the front wall stands: the largest area that faces the street
function wallAt(parts) {
  const area = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const { geo } of parts) {
    const p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, at = (i) => (ix ? ix.getX(i) : i);
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)).sub(a); c.fromBufferAttribute(p, at(i + 2)).sub(a); b.cross(c);
      if (b.z > b.length() * 0.95) { const k = Math.round(a.z * 5); area.set(k, (area.get(k) || 0) + b.z); }
    }
  }
  let best = 0, z = 0; for (const [k, v] of area) if (v > best) { best = v; z = k / 5; } return z;
}

// parts: the full model, its front towards +z. Returns the parts of the stand-in, or null when the sheet is full.
export function facade(renderer, parts, box) {
  if (used >= PER_ROW * ROWS) return null; if (!target) setup();
  const x0 = (used % PER_ROW) * CELL * 3, y0 = Math.floor(used / PER_ROW) * CELL * 2; used++;
  const list = parts.filter((p) => !p.mat.transparent), wall = wallAt(list), { min, max } = box, h = max.y;
  const old = renderer.getRenderTarget(), auto = renderer.autoClear, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const meshes = list.map((p) => { const m = new THREE.Mesh(p.geo, paint(p.mat)); m.frustumCulled = false; scene.add(m); return m; });
  const shoot = (x, w, half, from, dir, back) => {
    cam.left = -half; cam.right = half; cam.bottom = 0; cam.top = h; cam.near = 0; cam.far = 400; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(from.x - dir.x, 0, from.z - dir.z); cam.updateMatrixWorld();
    for (const m of meshes) { m.material.uniforms.deep.value.set(dir.x, 0, dir.z, back); m.material.uniformsNeedUpdate = true; }
    photo.viewport.set(GAP, GAP, w - GAP * 2, CELL * 2 - GAP * 2); renderer.setRenderTarget(photo); renderer.clear(); renderer.render(scene, cam);
    target.viewport.set(x, y0, CELL * 2, CELL * 2); target.scissor.set(x, y0, w, CELL * 2); target.scissorTest = true; renderer.setRenderTarget(target); renderer.render(plate, cam);
  };
  renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
  const cx = (min.x + max.x) / 2, cz = (min.z + wall) / 2, hw = (max.x - min.x) / 2, hd = (wall - min.z) / 2;
  shoot(x0, CELL * 2, hw, new THREE.Vector3(cx, 0, max.z + 1), new THREE.Vector3(0, 0, 1), wall);
  shoot(x0 + CELL * 2, CELL, hd, new THREE.Vector3(max.x + 1, 0, cz), new THREE.Vector3(1, 0, 0), max.x);
  for (const m of meshes) scene.remove(m);
  renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.setClearColor(clear, alpha);
  // front, two sides, back, and a roof that takes its colour from the foot of the side wall
  const P = [], N = [], U = [], I = [], v0 = (y0 + GAP) / H, v1 = (y0 + CELL * 2 - GAP) / H, f0 = (x0 + GAP) / W, f1 = (x0 + CELL * 2 - GAP) / W, s0 = (x0 + CELL * 2 + GAP) / W, s1 = (x0 + CELL * 3 - GAP) / W, sm = (s0 + s1) / 2, vm = v0 + (v1 - v0) * 0.5;
  const quad = (c, n, uv) => { const i = P.length / 3; for (const q of c) P.push(...q); for (let k = 0; k < 4; k++) N.push(...n); U.push(...uv); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const a = min.x, b = max.x, z0 = min.z, z1 = wall, r = h * 0.95;
  quad([[a, 0, z1], [b, 0, z1], [b, h, z1], [a, h, z1]], [0, 0, 1], [f0, v0, f1, v0, f1, v1, f0, v1]);
  quad([[b, 0, z1], [b, 0, z0], [b, h, z0], [b, h, z1]], [1, 0, 0], [s0, v0, s1, v0, s1, v1, s0, v1]);
  quad([[a, 0, z0], [a, 0, z1], [a, h, z1], [a, h, z0]], [-1, 0, 0], [s1, v0, s0, v0, s0, v1, s1, v1]);
  quad([[b, 0, z0], [a, 0, z0], [a, h, z0], [b, h, z0]], [0, 0, -1], [s0, v0, s1, v0, s1, v1, s0, v1]);
  quad([[a, r, z1], [b, r, z1], [b, r, z0], [a, r, z0]], [0, 1, 0], [sm, vm, sm, vm, sm, vm, sm, vm]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  return [{ geo, mat: material }];
}
