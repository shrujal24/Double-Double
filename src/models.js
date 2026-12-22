// Low-poly models built from simple shapes. Everything faces +Z (forward) and sits on y = 0.
import * as THREE from 'three';
import { model } from './assets.js';
import { rng } from './track.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { signTexture, labelTexture, waterfallTexture, riverTexture, dotTexture, flagTexture, adTexture } from './textures.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });
  matCache.set(key, m);
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const SPH = new THREE.SphereGeometry(0.5, 10, 8);
const ICO = new THREE.IcosahedronGeometry(0.5, 0);
const CONE = new THREE.ConeGeometry(0.5, 1, 8);
const CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
export const GEO = { BOX, CYL, SPH, ICO, CONE };

export function box(parent, w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(BOX, o.material || mat(color));
  m.scale.set(w, h, d); m.position.set(x, y, z);
  if (o.ry) m.rotation.y = o.ry;
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  if (o.shadow) m.castShadow = true;
  parent.add(m); return m;
}
export function cyl(parent, r, h, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(o.six ? CYL6 : CYL, o.material || mat(color));
  m.scale.set(r * 2, h, (o.rz2 ?? r) * 2); m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m); return m;
}
export function sph(parent, r, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(o.ico ? ICO : SPH, o.material || mat(color));
  m.scale.set(r * 2, (o.ry ?? r) * 2, (o.rz ?? r) * 2); m.position.set(x, y, z);
  parent.add(m); return m;
}
export function cone(parent, r, h, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(o.four ? CONE4 : CONE, mat(color));
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z);
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m); return m;
}
export function plane(parent, w, h, texture, x, y, z, ry = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: !!o.transparent, side: o.double ? THREE.DoubleSide : THREE.FrontSide, fog: true }));
  m.position.set(x, y, z); m.rotation.y = ry;
  parent.add(m); return m;
}
export function sign(parent, lines, bg, fg, w, x, y, z, ry = 0, opts = {}) {
  const st = signTexture(lines, bg, fg, opts);
  return plane(parent, w, w / st.aspect, st.tex, x, y, z, ry, { double: opts.double });
}

function wheels(g, xs, zs, r = 0.42, wdt = 0.36) {
  const list = [];
  for (const x of xs) for (const z of zs) {
    const w = cyl(g, r, wdt, '#1c1c1c', x, r, z, { rz: Math.PI / 2 });
    cyl(g, r * 0.5, wdt + 0.02, '#c9c9c9', x, r, z, { rz: Math.PI / 2 });
    list.push(w);
  }
  return list;
}

// ---------- Vehicles ----------
export function pickupTruck(color = '#c8102e', opts = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  box(body, 2.1, 0.7, 5.0, color, 0, 0.85, 0, { shadow: true });            // chassis
  box(body, 2.0, 0.9, 1.9, color, 0, 1.6, 0.25, { shadow: true });          // cab
  box(body, 1.84, 0.62, 0.06, '#9fd3f0', 0, 1.65, 1.22);                     // windshield
  box(body, 2.04, 0.5, 1.4, '#9fd3f0', 0, 1.68, 0.25, { material: mat('#7fb9d8') }); // side windows band
  box(body, 2.0, 0.9, 1.9, color, 0, 1.6, 0.25).scale.set(2.06, 0.25, 1.94); // roof trim
  box(body, 2.1, 0.5, 2.0, '#2a2a2a', 0, 1.25, -1.5);                         // bed liner
  box(body, 2.12, 0.18, 2.05, color, 0, 1.48, -1.5);                          // bed rails
  box(body, 2.2, 0.35, 0.3, '#d8d8d8', 0, 0.75, 2.55);                        // front bumper chrome
  box(body, 2.2, 0.3, 0.25, '#3a3a3a', 0, 0.7, -2.55);                        // rear bumper
  box(body, 2.0, 0.06, 0.04, '#8a0b20', 0, 1.42, -2.53);                      // tailgate seam
  box(body, 0.5, 0.1, 0.05, '#d8d8d8', 0, 1.3, -2.54);                        // tailgate handle
  box(body, 1.9, 0.08, 1.8, '#5a3a1e', 0, 1.52, -1.5);                        // wooden bed floor
  box(body, 0.9, 0.5, 0.7, '#b4121b', -0.4, 1.8, -1.7);                       // cooler of Double Doubles
  box(body, 0.95, 0.12, 0.75, '#f4f1e6', -0.4, 2.08, -1.7);
  cyl(body, 0.32, 0.9, '#2d6a4f', 0.5, 1.78, -1.2, { rx: Math.PI / 2 });       // rolled-up tent
  box(body, 1.4, 0.45, 0.1, '#e8e8e8', 0, 1.05, 2.52);                        // grille
  box(body, 0.4, 0.22, 0.08, '#fff6c8', -0.75, 1.1, 2.53);                    // headlights
  box(body, 0.4, 0.22, 0.08, '#fff6c8', 0.75, 1.1, 2.53);
  box(body, 0.3, 0.3, 0.06, '#ff3b3b', -0.85, 1.15, -2.55);                   // tail lights
  box(body, 0.3, 0.3, 0.06, '#ff3b3b', 0.85, 1.15, -2.55);
  // licence plate
  const pl = signTexture(['EH 2026'], '#f4f1e6', '#1c3f94', { w: 256, h: 128, border: '#1c3f94' });
  plane(body, 0.7, 0.35, pl.tex, 0, 0.82, -2.69, Math.PI);
  // maple leaf decal on the doors
  const leaf = signTexture([''], 'rgba(0,0,0,0)', '#fff', { w: 128, h: 128, leaf: '#ffffff' });
  plane(body, 0.7, 0.7, leaf.tex, 1.06, 1.05, 0.3, Math.PI / 2, { transparent: true });
  plane(body, 0.7, 0.7, leaf.tex, -1.06, 1.05, 0.3, -Math.PI / 2, { transparent: true });
  // Moose antlers on the cab roof: a beam out to each side, a broad flat palm, and tines along its top edge
  if (opts.antlers !== false) {
    const tan = '#d9b27a', dark = '#b98d55';
    for (const side of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(side * 0.45, 2.1, 0.55);
      body.add(a);
      box(a, 0.7, 0.2, 0.2, dark, side * 0.3, 0.12, 0, { rz: side * 0.35 });
      const palm = new THREE.Group(); palm.position.set(side * 0.85, 0.42, -0.05); palm.rotation.z = side * 0.55; palm.rotation.y = side * -0.25; a.add(palm);
      box(palm, 1.25, 0.12, 0.85, tan, side * 0.45, 0, 0);
      for (let i = 0; i < 5; i++) {
        const t = box(palm, 0.13, 0.5, 0.13, tan, side * (0.1 + i * 0.25), 0.25, -0.38 + (i % 2) * 0.12);
        t.rotation.z = side * -0.25;
      }
      box(palm, 0.13, 0.45, 0.13, tan, side * 1.05, 0.05, 0.42, { rx: 0.7 });
    }
  }
  g.userData.wheels = wheels(g, [-1.05, 1.05], [1.6, -1.6], 0.5, 0.4);
  g.userData.body = body;
  return g;
}

const ROOF = ['canoe', 'skis', 'hockey', 'tree', 'none', 'kayak', 'bike'];
export function rivalCar(color, roof = 'canoe', name = '') {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  box(body, 1.95, 0.75, 4.3, color, 0, 0.8, 0, { shadow: true });
  box(body, 1.75, 0.7, 2.3, color, 0, 1.5, -0.25, { shadow: true });
  box(body, 1.6, 0.55, 0.06, '#9fd3f0', 0, 1.5, 0.93, { rx: -0.3 });
  box(body, 1.78, 0.4, 2.0, '#7fb9d8', 0, 1.52, -0.25);
  box(body, 0.35, 0.2, 0.06, '#fff6c8', -0.65, 0.95, 2.16);
  box(body, 0.35, 0.2, 0.06, '#fff6c8', 0.65, 0.95, 2.16);
  box(body, 0.35, 0.22, 0.06, '#ff3b3b', -0.7, 1.0, -2.16);
  box(body, 0.35, 0.22, 0.06, '#ff3b3b', 0.7, 1.0, -2.16);
  const r = roof;
  if (r === 'canoe' || r === 'kayak') {
    const c = sph(body, 0.45, r === 'canoe' ? '#d9822b' : '#2bb3d9', 0, 2.05, -0.2, { ry: 0.2, rz: 2.6 });
    c.scale.set(0.9, 0.35, 5.0);
  } else if (r === 'skis') {
    for (const x of [-0.5, -0.2, 0.2, 0.5]) box(body, 0.12, 0.05, 3.2, ['#ff4d6d', '#ffd23f', '#3a86ff', '#06d6a0'][(x * 10 + 5) % 4 | 0], x, 1.92, -0.25);
  } else if (r === 'hockey') {
    box(body, 1.4, 0.5, 1.0, '#222', 0, 2.1, -0.4);
    box(body, 0.08, 0.08, 1.6, '#e0b070', 0.4, 2.4, -0.2, { rx: 0.2 });
  } else if (r === 'tree') {
    const t = cone(body, 0.55, 2.6, '#1f6f3a', 0, 2.1, -0.3, { rz: Math.PI / 2 });
    t.rotation.set(Math.PI / 2, 0, 0);
  } else if (r === 'bike') {
    box(body, 0.06, 0.8, 1.6, '#333', 0, 2.3, -0.3);
    cyl(body, 0.35, 0.05, '#111', 0, 2.3, 0.4, { rz: Math.PI / 2 });
    cyl(body, 0.35, 0.05, '#111', 0, 2.3, -1.0, { rz: Math.PI / 2 });
  }
  g.userData.wheels = wheels(g, [-0.98, 0.98], [1.35, -1.35]);
  g.userData.body = body;
  if (name) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(name), depthTest: true, fog: true }));
    sp.scale.set(4, 1, 1); sp.position.set(0, 3.4, 0);
    g.add(sp);
  }
  return g;
}

export function streetcar() {
  const g = new THREE.Group();
  box(g, 2.6, 2.6, 15, '#d71f26', 0, 1.8, 0, { shadow: true });
  box(g, 2.64, 0.9, 14.6, '#1c1c1c', 0, 2.3, 0);
  box(g, 2.62, 0.5, 15.02, '#f4f1e6', 0, 0.85, 0);
  box(g, 1.2, 0.4, 2.5, '#333', 0, 3.3, 0);
  box(g, 0.1, 2.2, 0.1, '#333', 0, 4.4, 0, { rz: 0.4 });
  sign(g, ['501 QUEEN'], '#111', '#ffb000', 2.2, 0, 3.0, 7.52, 0);
  sign(g, ['501 QUEEN'], '#111', '#ffb000', 2.2, 0, 3.0, -7.52, Math.PI);
  wheels(g, [-1.2, 1.2], [5, -5], 0.45);
  return g;
}
export function bus(color = '#1a5fb4', label = 'STM 24', go = false, brand = 'STM') {
  const g = new THREE.Group();
  if (go) {
    // GO-style highway coach: white upper body, green lower skirt with a swoosh
    box(g, 2.6, 3.2, 13, '#f4f4f0', 0, 2.0, 0, { shadow: true });
    box(g, 2.62, 1.1, 13.02, color, 0, 0.95, 0);
    box(g, 2.64, 0.25, 12.2, color, 0, 1.6, -0.4, { rz: 0 });
    box(g, 2.64, 1.05, 11.6, '#1c2a36', 0, 2.75, -0.3);
    box(g, 2.3, 1.3, 0.06, '#1c2a36', 0, 2.6, 6.52);
    sign(g, ['GO'], color, '#fff', 1.2, 1.33, 1.0, 2, Math.PI / 2, { w: 256, h: 128 });
    sign(g, ['GO'], color, '#fff', 1.2, -1.33, 1.0, 2, -Math.PI / 2, { w: 256, h: 128 });
  } else {
    box(g, 2.6, 2.9, 12, '#f4f4f0', 0, 1.85, 0, { shadow: true });
    box(g, 2.62, 0.9, 12.02, color, 0, 0.85, 0);
    box(g, 2.64, 1.0, 11.4, '#1c2a36', 0, 2.4, 0);
    box(g, 2.64, 0.3, 12.02, color, 0, 3.2, 0);
    sign(g, [brand], color, '#fff', 1.4, 1.33, 1.0, 3, Math.PI / 2, { w: 256, h: 128 });
    sign(g, [brand], color, '#fff', 1.4, -1.33, 1.0, 3, -Math.PI / 2, { w: 256, h: 128 });
  }
  const zf = go ? 6.53 : 6.03;
  sign(g, [label], '#111', '#ffb000', 2.2, 0, go ? 3.35 : 3.0, zf, 0);
  sign(g, [label], '#111', '#ffb000', 2.2, 0, go ? 3.35 : 3.0, -zf, Math.PI);
  box(g, 0.35, 0.25, 0.08, '#ff3b3b', -1.0, 0.9, -zf); box(g, 0.35, 0.25, 0.08, '#ff3b3b', 1.0, 0.9, -zf);
  wheels(g, [-1.2, 1.2], [go ? 4.3 : 3.8, go ? -3.6 : -3.8], 0.55);
  return g;
}
// ---------- People & animals ----------

// ---------- Realistic-ish humans: rounded, smooth-shaded bodies with faces and hair ----------
const smatCache = new Map();
function smat(color) {
  if (!smatCache.has(color)) smatCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return smatCache.get(color);
}
const capCache = new Map();
function capGeo(r, len) {
  const k = r.toFixed(3) + '/' + len.toFixed(3);
  if (!capCache.has(k)) capCache.set(k, new THREE.CapsuleGeometry(r, len, 4, 10));
  return capCache.get(k);
}
const HSPH = new THREE.SphereGeometry(1, 16, 12);
const HAIRCAP = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
const TORSO = new THREE.CylinderGeometry(1, 0.82, 1, 14);
function cap(parent, r, len, color, x, y, z, rx = 0, rz = 0) {
  const m = new THREE.Mesh(capGeo(r, len), smat(color));
  m.position.set(x, y, z); m.rotation.set(rx, 0, rz); parent.add(m); return m;
}
function ball(parent, sx, sy, sz, color, x, y, z, geo = HSPH) {
  const m = new THREE.Mesh(geo, smat(color));
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); parent.add(m); return m;
}
const SKINS = ['#f3d2b3', '#e8b98f', '#d19a6a', '#a8714a', '#7a4b2e', '#5a3620'];
const HAIRS = ['#1b1b1b', '#2e1f14', '#5a3a22', '#8a5a2b', '#c9a15a', '#d8d0c4', '#7a2e1a'];
const TOPS = ['#c8102e', '#1d3557', '#2a9d8f', '#e9c46a', '#f4a261', '#6d597a', '#264653', '#f1faee', '#3a5a40', '#9b2226', '#8ecae6', '#ffb4a2'];
const BOTTOMS = ['#22304a', '#2b2d42', '#4a4e69', '#6b705c', '#1d3557', '#3d2b1f', '#8d99ae', '#111111'];
// opts: { season: 'summer'|'fall'|'winter'|'rain', top, bottom, skin, hat }
// Merge the meshes of a group (except articulated child groups) into one mesh per material.
// keepGroups: child groups to leave alone (null = leave every child group alone, merge only direct meshes).
function compact(group, keepGroups) {
  group.updateMatrix();
  const inv = new THREE.Matrix4();
  const byMat = new Map(), remove = [];
  const visit = (o, m) => {
    for (const c of o.children) {
      if (c.isMesh) {
        if (c.material.transparent) continue;
        c.updateMatrix(); const mm = new THREE.Matrix4().multiplyMatrices(m, c.matrix);
        const geo = c.geometry.clone(); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        if (geo.index) { /* ok */ } else { const n = geo.attributes.position.count, ix = new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
        geo.applyMatrix4(mm);
        if (!byMat.has(c.material)) byMat.set(c.material, []);
        byMat.get(c.material).push(geo); remove.push(c);
      } else if (keepGroups && !keepGroups.has(c) && c.children.length && !c.userData.update) {
        c.updateMatrix(); visit(c, new THREE.Matrix4().multiplyMatrices(m, c.matrix));
      }
    }
  };
  visit(group, inv);
  if (remove.length < 2) return;
  for (const c of remove) c.parent.remove(c);
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false); for (const x of geos) x.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; group.add(m);
  }
}

export function human(r = Math.random, opts = {}) {
  const pick = (a) => a[(r() * a.length) | 0];
  const g = new THREE.Group();
  const season = opts.season || 'summer';
  const skin = opts.skin || pick(SKINS), hair = pick(HAIRS);
  const top = opts.top || pick(TOPS), bottom = opts.bottom || pick(BOTTOMS);
  const fem = r() < 0.5;
  const coat = season === 'winter' || (season === 'fall' && r() < 0.6) || (season === 'rain' && r() < 0.7);
  const tall = 0.92 + r() * 0.14;
  g.scale.setScalar(tall);
  const shoe = pick(['#f1f1f1', '#1b1b1b', '#6b4226', '#3a3a3a']);
  // legs (hip pivots), with knees and shoes
  const legs = [];
  for (const x of [-0.1, 0.1]) {
    const L = new THREE.Group(); L.position.set(x, 0.93, 0); g.add(L);
    cap(L, fem && !coat ? 0.075 : 0.085, 0.34, bottom, 0, -0.22, 0);
    const shin = new THREE.Group(); shin.position.set(0, -0.44, 0); L.add(shin);
    cap(shin, 0.07, 0.32, season === 'summer' && fem && r() < 0.4 ? skin : bottom, 0, -0.2, 0);
    ball(shin, 0.075, 0.055, 0.14, season === 'winter' ? '#3b2a20' : shoe, 0, -0.43, 0.04);
    L.userData.shin = shin; legs.push(L);
  }
  // hips and torso
  ball(g, 0.19, 0.12, 0.13, bottom, 0, 0.95, 0);
  const torso = new THREE.Mesh(TORSO, smat(coat ? pick(['#1d1d1d', '#2b3a55', '#7a1f1f', '#3a5a40', '#c2a477', '#5b5b5b', '#b23a48']) : top));
  const puff = season === 'winter' ? 1.18 : coat ? 1.06 : 1;
  torso.scale.set(0.2 * puff, 0.55, 0.13 * puff); torso.position.y = 1.27; g.add(torso);
  { const sh = ball(g, 0.2 * puff, 0.09, 0.13 * puff, top, 0, 1.53, 0); sh.material = torso.material; } // shoulders
  if (coat) { // open front showing the shirt, plus a zip line
    ball(g, 0.07, 0.22, 0.02, top, 0, 1.32, 0.12 * puff);
    if (season === 'winter') ball(g, 0.15, 0.06, 0.15, pick(['#c8102e', '#f4f1e6', '#2a9d8f', '#e9c46a']), 0, 1.58, 0); // scarf
  }
  // neck and head
  cap(g, 0.045, 0.06, skin, 0, 1.6, 0);
  const head = new THREE.Group(); head.position.set(0, 1.74, 0); g.add(head);
  ball(head, 0.105, 0.125, 0.115, skin, 0, 0, 0);
  ball(head, 0.022, 0.03, 0.03, skin, 0, -0.01, 0.112); // nose
  for (const x of [-0.04, 0.04]) { ball(head, 0.014, 0.016, 0.01, '#1b1b1b', x, 0.02, 0.1); ball(head, 0.02, 0.028, 0.02, skin, x * 2.6, 0, 0); }
  ball(head, 0.03, 0.008, 0.01, '#8a4a3a', 0, -0.06, 0.1); // mouth
  const hatOn = opts.hat || (season === 'winter' ? 'toque' : null);
  if (!hatOn || hatOn === 'cowboy') {
    const hc = ball(head, 0.114, 0.12, 0.122, hair, 0, 0.02, -0.008, HAIRCAP); hc.rotation.x = -0.35;
    if (fem && r() < 0.75) cap(head, 0.075, 0.18, hair, 0, -0.12, -0.08, 0.15); // long hair / ponytail
    else if (!fem && r() < 0.3) ball(head, 0.095, 0.06, 0.08, hair, 0, -0.08, 0.04); // beard
  }
  if (hatOn === 'toque') { const t = ball(head, 0.118, 0.11, 0.124, pick(['#c8102e', '#1d3557', '#e9c46a', '#2a9d8f', '#f4f1e6']), 0, 0.04, 0, HAIRCAP); t.rotation.x = -0.2; ball(head, 0.04, 0.04, 0.04, '#ffffff', 0, 0.16, -0.01); }
  if (hatOn === 'cowboy') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 18), smat('#7a4a21')); b.position.y = 0.1; head.add(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 14), smat('#7a4a21')); c.position.y = 0.16; head.add(c); }
  if (hatOn === 'cap') { ball(head, 0.115, 0.08, 0.12, pick(TOPS), 0, 0.06, 0, HAIRCAP); ball(head, 0.09, 0.01, 0.07, '#222', 0, 0.06, 0.12); }
  if (r() < 0.12 && hatOn !== 'toque') { ball(head, 0.012, 0.06, 0.06, '#111', -0.11, 0.02, 0); ball(head, 0.012, 0.06, 0.06, '#111', 0.11, 0.02, 0); ball(head, 0.11, 0.015, 0.02, '#111', 0, 0.13, 0); } // headphones
  // arms (shoulder pivots) with elbows and hands
  const arms = [];
  const sleeve = coat ? torso.material.color.getStyle() : (season === 'summer' && r() < 0.6 ? skin : top);
  for (const sx of [-1, 1]) {
    const A = new THREE.Group(); A.position.set(sx * 0.23 * puff, 1.5, 0); A.rotation.z = sx * 0.08; g.add(A);
    cap(A, 0.055 * (coat ? 1.15 : 1), 0.22, coat ? sleeve : top, 0, -0.15, 0);
    const fore = new THREE.Group(); fore.position.set(0, -0.3, 0); fore.rotation.x = -0.25; A.add(fore);
    cap(fore, 0.045 * (coat ? 1.2 : 1), 0.2, sleeve, 0, -0.13, 0);
    ball(fore, 0.045, 0.055, 0.03, skin, 0, -0.29, 0);
    arms.push(A);
  }
  // accessories
  const acc = r();
  if (acc < 0.22) { const bp = ball(g, 0.15, 0.2, 0.08, pick(['#1d1d1d', '#c8102e', '#2a9d8f', '#e9c46a']), 0, 1.28, -0.17); void bp; }
  else if (acc < 0.4) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.12, 10), smat('#b4121b')); cup.position.set(0, -0.32, 0.05); arms[1].children[1].add(cup); arms[1].children[1].rotation.x = -1.1; }
  else if (acc < 0.52) { ball(g, 0.11, 0.13, 0.04, pick(['#c2a477', '#1d1d1d', '#b23a48']), 0.26, 1.0, 0.02); }
  else if (acc < 0.6) { const ph = new THREE.Mesh(BOX, smat('#111')); ph.scale.set(0.07, 0.13, 0.01); ph.position.set(0, -0.3, 0.06); arms[0].children[1].add(ph); arms[0].children[1].rotation.x = -1.3; }
  if ((season === 'rain' && r() < 0.6) || opts.hat === 'umbrella') {
    const u = new THREE.Group(); u.position.set(0.24, 1.25, 0.12); g.add(u);
    cap(u, 0.012, 1.0, '#333', 0, 0.5, 0);
    const can = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.28, 10, 1, true), new THREE.MeshLambertMaterial({ color: pick(['#c8102e', '#1d3557', '#2a9d8f', '#e9c46a', '#111']), side: THREE.DoubleSide }));
    can.position.y = 1.08; u.add(can);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.legs = legs; g.userData.arms = arms;
  // fewer draw calls: weld the static pieces of each body part into one mesh per material
  compact(g, new Set([...legs, ...arms]));
  for (const L of [...legs, ...arms]) { compact(L, null); for (const c of L.children) if (!c.isMesh) compact(c, null); }
  return g;
}

function person(g, shirt, skin = '#e0ac69', o = {}) {
  const seasons = { toque: 'winter', umbrella: 'rain' };
  const p = human(Math.random, { top: shirt, skin, bottom: o.pants, hat: o.hat === 'helmet' ? 'cap' : o.hat, season: seasons[o.hat] || 'summer' });
  g.add(p);
  return p;
}
export function pedestrian(theme, r) {
  const g = new THREE.Group();
  const shirts = ['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8338ec', '#ffbe0b', '#3a5a40', '#6d597a'];
  const skins = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  const o = {};
  if (theme === 'winter') { o.hat = 'toque'; o.hatColor = shirts[(r() * 8) | 0]; }
  if (theme === 'cowboy') { o.hat = 'cowboy'; o.pants = '#2f4b7c'; }
  if (theme === 'rain' && r() < 0.6) { o.hat = 'umbrella'; o.hatColor = shirts[(r() * 8) | 0]; }
  person(g, shirts[(r() * 8) | 0], skins[(r() * 5) | 0], o);
  return g;
}

export function cyclist(shirt = '#3a86ff', bikeColor = '#2bb3a0', courier = null, opts = {}) {
  const g = new THREE.Group();
  const bikeGlb = model(opts.bixi ? 'bixi' : 'bicycle');
  if (bikeGlb) g.add(bikeGlb);
  else {
    const bike = new THREE.Group(); g.add(bike);
    cyl(bike, 0.36, 0.06, '#111', 0, 0.36, 0.55, { rz: Math.PI / 2 });
    cyl(bike, 0.36, 0.06, '#111', 0, 0.36, -0.55, { rz: Math.PI / 2 });
    box(bike, 0.07, 0.07, 1.1, bikeColor, 0, 0.7, 0);
    box(bike, 0.5, 0.06, 0.06, '#222', 0, 1.0, 0.5);
  }
  // a real rider on the saddle: leaning forward, hands on the bars, one pedal up
  const season = opts.season || 'summer';
  const rider = human(Math.random, { season, top: courier ? courier.color : shirt, hat: season === 'winter' ? 'toque' : undefined });
  rider.position.set(0, -0.02, -0.24); rider.rotation.x = 0.32; g.add(rider);
  const [l0, l1] = rider.userData.legs || [];
  if (l0) { l0.rotation.x = -1.25; l0.userData.shin.rotation.x = 1.35; l1.rotation.x = -0.55; l1.userData.shin.rotation.x = 0.7; }
  for (const a of rider.userData.arms || []) a.rotation.x = -1.05;
  rider.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.legs = [l0, l1];
  if (season !== 'winter') { // helmet
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), smat(['#111', '#f4f1e6', '#c8102e', '#1a5fb4', '#ffd23f'][(Math.random() * 5) | 0]));
    h.scale.set(1, 0.9, 1.15); h.position.set(0, 1.77, 0); rider.add(h);
  }
  if (courier) {
    const b = new THREE.Group(); b.position.set(0, 1.35, -0.32); rider.add(b);
    box(b, 0.55, 0.55, 0.42, courier.color, 0, 0, 0);
    sign(b, [courier.name], courier.color, '#fff', 0.52, 0, 0, -0.22, Math.PI, { w: 256, h: 192 });
    sign(b, [courier.name], courier.color, '#fff', 0.4, 0.28, 0, 0, Math.PI / 2, { w: 256, h: 192 });
    sign(b, [courier.name], courier.color, '#fff', 0.4, -0.28, 0, 0, -Math.PI / 2, { w: 256, h: 192 });
  }
  return g;
}

export function goose() {
  const g = new THREE.Group();
  sph(g, 0.35, '#7a6a58', 0, 0.55, 0, { ry: 0.28, rz: 0.5 });
  box(g, 0.09, 0.6, 0.09, '#111', 0, 0.95, 0.35, { rx: 0.3 });
  sph(g, 0.12, '#111', 0, 1.25, 0.45);
  box(g, 0.14, 0.06, 0.05, '#f2f2f2', 0, 1.2, 0.45);
  box(g, 0.06, 0.06, 0.2, '#222', 0, 1.24, 0.6);
  box(g, 0.05, 0.3, 0.05, '#222', -0.1, 0.15, 0); box(g, 0.05, 0.3, 0.05, '#222', 0.1, 0.15, 0);
  sph(g, 0.2, '#f2f2f2', 0, 0.45, -0.35);
  return g;
}
export function raccoon() {
  const g = new THREE.Group();
  sph(g, 0.3, '#7d7d7d', 0, 0.35, 0, { ry: 0.25, rz: 0.45 });
  sph(g, 0.2, '#8f8f8f', 0, 0.5, 0.45);
  box(g, 0.34, 0.1, 0.05, '#111', 0, 0.55, 0.62);
  box(g, 0.08, 0.1, 0.08, '#555', -0.12, 0.7, 0.42); box(g, 0.08, 0.1, 0.08, '#555', 0.12, 0.7, 0.42);
  for (let i = 0; i < 4; i++) cyl(g, 0.11, 0.18, i % 2 ? '#222' : '#8f8f8f', 0, 0.35, -0.45 - i * 0.16, { rx: Math.PI / 2 });
  // pizza slice in mouth
  const p = cone(g, 0.18, 0.4, '#f2b134', 0, 0.42, 0.72, { four: true }); p.rotation.x = Math.PI / 2;
  return g;
}
export function moose() {
  const g = new THREE.Group();
  box(g, 1.2, 1.4, 2.8, '#4a3020', 0, 2.2, 0, { shadow: true });
  for (const x of [-0.4, 0.4]) for (const z of [-1, 1]) box(g, 0.28, 1.6, 0.28, '#3a2418', x, 0.8, z);
  box(g, 0.8, 0.8, 1.2, '#4a3020', 0, 3.0, 1.7, { rx: -0.4 });
  box(g, 0.6, 0.5, 0.9, '#3a2418', 0, 2.7, 2.4);
  for (const s of [-1, 1]) { const a = box(g, 1.4, 0.15, 0.8, '#d8c39a', s * 0.9, 3.7, 1.6); a.rotation.z = s * 0.35; }
  return g;
}
export function cowboy() {
  const g = new THREE.Group();
  person(g, '#b5651d', '#e0ac69', { hat: 'cowboy', pants: '#2f4b7c' });
  return g;
}

// ---------- Props ----------
export function trafficCone() {
  const g = new THREE.Group();
  box(g, 0.6, 0.08, 0.6, '#ff6a00', 0, 0.04, 0);
  cone(g, 0.25, 0.85, '#ff6a00', 0, 0.48, 0);
  cyl(g, 0.17, 0.12, '#ffffff', 0, 0.5, 0);
  return g;
}
export function hayBale() {
  const g = new THREE.Group();
  cyl(g, 0.7, 1.2, '#d9b24c', 0, 0.7, 0, { rz: Math.PI / 2 });
  return g;
}
export function couch() {
  const g = new THREE.Group();
  box(g, 2.2, 0.45, 0.9, '#6b8f71', 0, 0.45, 0);
  box(g, 2.2, 0.8, 0.25, '#5a7a60', 0, 0.85, -0.35);
  box(g, 0.25, 0.65, 0.9, '#5a7a60', -1.0, 0.7, 0); box(g, 0.25, 0.65, 0.9, '#5a7a60', 1.0, 0.7, 0);
  return g;
}
// the boost pickup: a glowing gold bolt in a red ring with maple leaf colours
export function boostBolt() {
  const g = new THREE.Group(), s = new THREE.Shape(); [[0.16, 0.95], [-0.52, -0.1], [-0.08, -0.1], [-0.2, -0.95], [0.52, 0.2], [0.08, 0.2], [0.3, 0.95]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }); geo.translate(0, 0, -0.11);
  const b = new THREE.Mesh(geo, mat('#ffc928', { emissive: '#ffb400', emissiveIntensity: 1.1 })); b.position.y = 1.5; g.add(b);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.1, 8, 32), mat('#e01b34', { emissive: '#e01b34', emissiveIntensity: 0.7 })); ring.position.y = 1.5; g.add(ring);
  const in2 = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.04, 6, 32), mat('#fff3dc', { emissive: '#fff3dc', emissiveIntensity: 0.8 })); in2.position.y = 1.5; g.add(in2);
  return g;
}
// a gold coin with a red maple leaf on both sides
export function mapleCoin() {
  const g = new THREE.Group(), L = [[0, 1], [0.18, 0.62], [0.42, 0.74], [0.34, 0.2], [0.6, 0.44], [0.68, 0.26], [0.98, 0.3], [0.84, -0.04], [0.96, -0.14], [0.46, -0.5], [0.52, -0.7], [0.07, -0.62], [0.07, -1]], s = new THREE.Shape();
  [...L, ...L.slice(1).reverse().map(([x, y]) => [-x, y])].forEach(([x, y], i) => (i ? s.lineTo(x * 0.6, y * 0.6) : s.moveTo(x * 0.6, y * 0.6)));
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.14, 24).rotateX(Math.PI / 2), mat('#ffcf3a', { emissive: '#e79a00', emissiveIntensity: 0.75 })); disc.position.y = 1.35; g.add(disc);
  const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11), mat('#d3122b', { emissive: '#c40d24', emissiveIntensity: 0.6 })); leaf.position.y = 1.35; g.add(leaf);
  return g;
}
export function coffeeCup() {
  const g = new THREE.Group();
  const inner = new THREE.Group(); inner.position.y = 1.1; g.add(inner);
  cyl(inner, 0.42, 1.0, '#b4121b', 0, 0, 0);
  cyl(inner, 0.46, 0.15, '#f4f1e6', 0, 0.55, 0);
  cyl(inner, 0.43, 0.25, '#7a4a21', 0, -0.1, 0);
  g.userData.spin = inner;
  return g;
}
export function timbits() {
  const g = new THREE.Group();
  const inner = new THREE.Group(); inner.position.y = 1.0; g.add(inner);
  box(inner, 0.9, 0.5, 0.6, '#f4f1e6', 0, 0, 0);
  for (const [x, c] of [[-0.25, '#8b5a2b'], [0, '#d9a066'], [0.25, '#5a3a1c']]) sph(inner, 0.16, c, x, 0.33, 0);
  g.userData.spin = inner;
  return g;
}
export function planter(r, zone) {
  const g = new THREE.Group();
  box(g, 1.2, 0.7, 4, '#8a6a4a', 0, 0.35, 0);
  const flowers = zone === 'montreal' ? ['#d9480f', '#f08c00', '#a61e4d'] : zone === 'vancouver' ? ['#ff8fab', '#ffc8dd', '#cdb4db'] : ['#e63946', '#ffbe0b', '#f72585', '#ffffff'];
  for (let i = 0; i < 7; i++) sph(g, 0.32, i % 2 ? '#3f8f3a' : flowers[(r() * flowers.length) | 0], (r() - 0.5) * 0.8, 0.85, -1.7 + i * 0.57, { ico: true });
  return g;
}
export function lampPost(color = '#2d3436') {
  const g = new THREE.Group();
  cyl(g, 0.1, 6, color, 0, 3, 0, { six: true });
  box(g, 0.12, 0.12, 1.6, color, 0, 6, 0.7);
  box(g, 0.4, 0.2, 0.6, '#fff6c8', 0, 5.9, 1.4);
  return g;
}

export function tree(kind, r) {
  const g = new THREE.Group();
  const s = 0.8 + r() * 0.6;
  if (kind === 'pine' || kind === 'snowpine') {
    cyl(g, 0.25 * s, 1.5 * s, '#5b3a1e', 0, 0.75 * s, 0);
    cone(g, 1.8 * s, 3 * s, '#1f5f3a', 0, 2.8 * s, 0);
    cone(g, 1.4 * s, 2.6 * s, '#24704a', 0, 4.2 * s, 0);
    if (kind === 'snowpine') { cone(g, 1.0 * s, 1.2 * s, '#ffffff', 0, 5.0 * s, 0); cone(g, 1.85 * s, 0.6 * s, '#f0f6ff', 0, 2.0 * s, 0); }
  } else if (kind === 'bare') {
    cyl(g, 0.22 * s, 3.5 * s, '#4b3621', 0, 1.75 * s, 0);
    for (let i = 0; i < 4; i++) box(g, 0.12, 1.8 * s, 0.12, '#4b3621', Math.sin(i * 1.6) * 0.5, 3.4 * s, Math.cos(i * 1.6) * 0.5, { rz: Math.sin(i * 1.6) * 0.6, rx: Math.cos(i * 1.6) * 0.6 });
    sph(g, 0.9 * s, '#f6f9ff', 0, 3.9 * s, 0, { ry: 0.2 * s });
  } else {
    const cols = {
      summer: ['#3f8f3a', '#4fa64a', '#2f7a34'],
      fall: ['#d9480f', '#f08c00', '#c92a2a', '#e8b000'],
      blossom: ['#ffafcc', '#ff8fab', '#ffc8dd'],
      prairie: ['#c9a227', '#b08d1f'],
    }[kind] || ['#3f8f3a'];
    cyl(g, 0.22 * s, 2.8 * s, '#5b3a1e', 0, 1.4 * s, 0);
    for (const a of [0.5, -0.6]) box(g, 0.14 * s, 1.4 * s, 0.14 * s, '#5b3a1e', Math.sin(a) * 0.4 * s, 2.9 * s, Math.cos(a) * 0.2 * s, { rz: -a });
    // many small leaf clusters: darker inside/below, lighter on top
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r(), rr = (0.5 + r() * 0.9) * s, y = (2.9 + r() * 1.9) * s;
      const c = new THREE.Color(cols[(r() * cols.length) | 0]).offsetHSL(0, 0, Math.round(((y / s - 3.6) * 0.08 + (r() - 0.5) * 0.06) * 25) / 25);
      sph(g, (0.7 + r() * 0.45) * s, '#' + c.getHexString(), Math.cos(a) * rr, y, Math.sin(a) * rr, { ico: true });
    }
    sph(g, 0.9 * s, cols[0], 0, 4.9 * s, 0, { ico: true });
  }
  return g;
}

// ---------- Landmarks (big set pieces) ----------
export function cnTower() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leg = box(g, 3, 100, 3, '#d7d2c8', Math.sin(i * 2.094) * 3, 50, Math.cos(i * 2.094) * 3);
    void leg;
  }
  cyl(g, 4.5, 120, '#dcd6cc', 0, 60, 0, { six: true });
  cyl(g, 3, 70, '#dcd6cc', 0, 150, 0, { six: true });
  cyl(g, 10, 10, '#bdb6aa', 0, 122, 0);
  cyl(g, 11.5, 4, '#3d5a73', 0, 121, 0);
  cyl(g, 5, 4, '#bdb6aa', 0, 150, 0);
  cyl(g, 1.2, 60, '#cfcfcf', 0, 210, 0);
  cyl(g, 0.6, 18, '#e63946', 0, 245, 0);
  return g;
}
export function domeStadium() {
  const g = new THREE.Group();
  cyl(g, 45, 22, '#cfc9bf', 0, 11, 0);
  const d = sph(g, 46, '#e8e4dc', 0, 22, 0, { ry: 22 }); void d;
  for (let i = 0; i < 4; i++) box(g, 1, 1, 92, '#bdb6aa', 0, 22 + 18, 0, { ry: i * 0.785 }).scale.set(1.2, 1.2, 80);
  return g;
}
export function rollerCoaster() {
  const g = new THREE.Group();
  // fake mountain + loopy track
  cone(g, 35, 45, '#8a7b6b', 0, 22, 0);
  cone(g, 12, 10, '#ffffff', 0, 42, 0);
  const pts = [];
  for (let i = 0; i <= 60; i++) { const t = (i / 60) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * 55, 18 + Math.sin(t * 3) * 14, Math.sin(t) * 40)); }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 0.9, 6, true), mat('#e63946')));
  for (let i = 0; i < 24; i++) { const p = curve.getPoint(i / 24); box(g, 0.7, p.y, 0.7, '#f1faee', p.x, p.y / 2, p.z); }
  const loop = new THREE.Mesh(new THREE.TorusGeometry(14, 0.9, 6, 30), mat('#ffbe0b'));
  loop.position.set(60, 16, 0); loop.rotation.y = Math.PI / 2; g.add(loop);
  return g;
}
export function waterfall() {
  const g = new THREE.Group();
  box(g, 140, 30, 30, '#6b705c', 0, 15, -20);
  const water = box(g, 110, 30, 2, '#9ad7f5', 0, 14, -4.5, { material: new THREE.MeshLambertMaterial({ color: '#a9e0fb', emissive: '#3a7fa8', emissiveIntensity: 0.3 }) });
  g.userData.water = water;
  for (let i = 0; i < 12; i++) sph(g, 6 + (i % 3) * 3, '#ffffff', -50 + i * 9, 2, 4, { material: new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }) });
  box(g, 160, 1, 60, '#2f7fae', 0, 0.2, 25);
  // man in a barrel
  const b = cyl(g, 1.2, 2, '#8b5a2b', 20, 29, -4, { rz: 0.4 }); void b;
  return g;
}
export function mountRoyal() {
  const g = new THREE.Group();
  sph(g, 120, '#a1501b', 0, -40, 0, { ry: 70 });
  for (let i = 0; i < 40; i++) { const a = i * 2.4, rr = 30 + (i * 13) % 90; sph(g, 9, ['#d9480f', '#f08c00', '#c92a2a', '#e8b000'][i % 4], Math.cos(a) * rr, 18 + 20 * (1 - rr / 120), Math.sin(a) * rr, { ico: true }); }
  // illuminated cross
  const m = new THREE.MeshBasicMaterial({ color: '#fff7d6' });
  box(g, 2, 30, 2, '', 0, 42, 0, { material: m });
  box(g, 14, 2, 2, '', 0, 49, 0, { material: m });
  return g;
}
export function olympicTower() {
  const g = new THREE.Group();
  const shell = sph(g, 55, '#eeeae2', 0, 0, 0, { ry: 18 }); void shell;
  const t = new THREE.Group(); t.position.set(55, 0, 0); t.rotation.z = 0.78; g.add(t);
  box(t, 10, 120, 12, '#e3dfd6', 0, 60, 0);
  box(t, 11, 20, 13, '#3d5a73', 0, 108, 0);
  return g;
}
export function basilica() {
  const g = new THREE.Group();
  box(g, 30, 30, 40, '#a8a39a', 0, 15, 0);
  for (const x of [-12, 12]) { box(g, 8, 50, 8, '#a8a39a', x, 25, 18); cone(g, 5.5, 14, '#3d5a73', x, 57, 18, { four: true }); }
  box(g, 10, 14, 1, '#2b4a7a', 0, 10, 20.1);
  return g;
}
export function grainElevator(label = 'SASKATOONISH') {
  const g = new THREE.Group();
  box(g, 10, 26, 10, '#b23a2b', 0, 13, 0);
  box(g, 6, 6, 8, '#b23a2b', 0, 29, 0);
  cone(g, 6, 5, '#6b2a1f', 0, 34, 0, { four: true });
  sign(g, [label], '#b23a2b', '#f4f1e6', 9.5, 0, 20, 5.05, 0);
  sign(g, [label], '#b23a2b', '#f4f1e6', 9.5, 0, 20, -5.05, Math.PI);
  return g;
}
export function calgaryTower() {
  const g = new THREE.Group();
  cyl(g, 4, 140, '#c8c2b5', 0, 70, 0, { six: true });
  cyl(g, 10, 8, '#c8102e', 0, 144, 0);
  cyl(g, 9, 6, '#333', 0, 150, 0);
  cyl(g, 2, 14, '#c8102e', 0, 160, 0);
  return g;
}
export function saddledome() {
  const g = new THREE.Group();
  cyl(g, 40, 14, '#c8c2b5', 0, 7, 0);
  const roof = new THREE.Mesh(new THREE.SphereGeometry(42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8d99ae'));
  roof.scale.set(1, 0.4, 1); roof.position.y = 14;
  // saddle: squash along z, lift on x edges
  const pos = roof.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setY(i, pos.getY(i) - 12 + (x * x) / 70); }
  pos.needsUpdate = true; roof.geometry.computeVertexNormals();
  g.add(roof);
  sign(g, ['GO FLAMEZ GO'], '#c8102e', '#ffd23f', 30, 0, 9, 40.5, 0);
  return g;
}
export function pumpjack() {
  const g = new THREE.Group();
  box(g, 1.2, 8, 1.2, '#2d3436', 0, 4, 0);
  const beam = new THREE.Group(); beam.position.set(0, 8.2, 0); g.add(beam);
  box(beam, 0.8, 0.8, 12, '#2d3436', 0, 0, 0);
  box(beam, 2, 3, 1.4, '#ffb000', 0, -1, 6);
  box(g, 3, 0.6, 14, '#555', 0, 0.3, 0);
  g.userData.beam = beam;
  return g;
}
export function mountains(color = '#5c677d', snow = true, count = 5, r = Math.random) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const h = 120 + r() * 160, w = 90 + r() * 90, x = (i - count / 2) * 110 + (r() - 0.5) * 60;
    const z = (r() - 0.5) * 80;
    const four = r() < 0.5;
    cone(g, w, h, color, x, h / 2 - 5, z, { four });
    if (snow) cone(g, w * 0.36, h * 0.36, '#ffffff', x, h - h * 0.18 - 5 + 0.5, z, { four });
  }
  return g;
}
export function suspensionBridge() {
  const g = new THREE.Group();
  box(g, 300, 3, 16, '#4d5b63', 0, 30, 0);
  for (const x of [-70, 70]) { box(g, 6, 90, 6, '#2f6f4f', x, 45, -7); box(g, 6, 90, 6, '#2f6f4f', x, 45, 7); box(g, 6, 6, 20, '#2f6f4f', x, 85, 0); }
  for (const z of [-7, 7]) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const x = -150 + i * 7.5; const t = Math.abs(x) <= 70 ? 88 - 56 * (1 - (x / 70) ** 2) : 88 - (Math.abs(x) - 70) * 0.7; pts.push(new THREE.Vector3(x, t, z)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.6, 5), mat('#dfe6e9')));
  }
  return g;
}
export function geoDome() {
  const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.IcosahedronGeometry(22, 2), new THREE.MeshPhongMaterial({ color: '#dfe6e9', flatShading: true, shininess: 90, specular: '#ffffff' }));
  d.position.y = 30; g.add(d);
  box(g, 30, 10, 30, '#5f6c72', 0, 5, 0);
  return g;
}
export function sailsPier() {
  const g = new THREE.Group();
  box(g, 120, 8, 40, '#d9d9d9', 0, 4, 0);
  for (let i = 0; i < 5; i++) {
    const s = cone(g, 9, 22, '#ffffff', -40 + i * 20, 18, 0);
    s.scale.z = 9;
  }
  return g;
}
export function steamClock() {
  const g = new THREE.Group();
  box(g, 1.4, 5, 1.4, '#5b3a1e', 0, 2.5, 0);
  box(g, 1.8, 1.8, 1.8, '#4a2f18', 0, 5.6, 0);
  sign(g, ['XII'], '#f4f1e6', '#111', 1.2, 0, 5.6, 0.91, 0, { w: 128, h: 128 });
  cone(g, 1.2, 1.6, '#3d2a16', 0, 7.3, 0, { four: true });
  return g;
}
export function cherryPark(r) {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) { const t = tree('blossom', r); t.position.set((r() - 0.5) * 50, 0, (r() - 0.5) * 30); t.scale.setScalar(1.6); g.add(t); }
  return g;
}
export function wheatField(w = 80, d = 60) {
  const g = new THREE.Group();
  box(g, w, 0.9, d, '#dcc16e', 0, 0.45, 0);
  for (let i = 0; i < 8; i++) box(g, w, 0.15, 1, '#c9a855', 0, 0.95, -d / 2 + i * (d / 8));
  return g;
}
export function lake(color = '#2ec4b6', w = 200, d = 120) {
  const g = new THREE.Group();
  box(g, w, 0.5, d, color, 0, 0.1, 0);
  return g;
}

export { ROOF };

// ---------- Niagara Falls set piece ----------

export function niagaraFalls() {
  const g = new THREE.Group();
  const H = 58, R = 95;
  const fallsTex = waterfallTexture();
  const fallMat = new THREE.MeshBasicMaterial({ map: fallsTex, side: THREE.DoubleSide, fog: false });
  const nf = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, fog: false });
  const rock = nf('#8a8070'), rockDark = nf('#6d655a'), grass = nf('#6aaa4c');
  // Horseshoe curtain (concave side faces the viewer at +z)
  const arcGeo = new THREE.CylinderGeometry(R, R * 0.94, H, 48, 1, true, Math.PI * 0.56, Math.PI * 0.88);
  const curtain = new THREE.Mesh(arcGeo, fallMat);
  curtain.position.y = H / 2;
  fallsTex.repeat.set(6, 1);
  g.add(curtain);
  // white foam lip along the top edge
  const lipGeo = new THREE.TorusGeometry(R, 1.6, 6, 48, Math.PI * 0.88);
  lipGeo.rotateZ(Math.PI * 0.06); lipGeo.rotateX(-Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: true }));
  lip.position.y = H;
  g.add(lip);
  // upper river behind the brink
  const upTex = riverTexture('#3592b8', 'rgba(255,255,255,0.5)').clone(); upTex.needsUpdate = true; upTex.repeat.set(6, 4);
  const upper = new THREE.Mesh(new THREE.PlaneGeometry(420, 260), new THREE.MeshLambertMaterial({ map: upTex, fog: false }));
  upper.rotation.x = -Math.PI / 2; upper.position.set(0, H - 0.5, -R - 125);
  g.add(upper);
  // cliffs on both sides of the horseshoe and a rocky rim
  for (const sx of [-1, 1]) {
    box(g, 50, H + 2, 50, '', sx * (R + 12), H / 2, -R * 0.95, { material: rock });
    box(g, 50, 3, 50, '', sx * (R + 12), H + 2, -R * 0.95, { material: grass });
    for (let i = 0; i < 6; i++) box(g, 8 + i * 2, 6, 8, '', sx * (R - 5 + i * 3), 2 + (i % 3), -R * 0.1 + i * 6, { material: rockDark, ry: i });
  }
  box(g, 2 * R + 140, 10, 20, '', 0, H - 4, -R - 8, { material: rock });
  // trees on top of the cliffs
  const r = Math.random;
  for (let i = 0; i < 22; i++) { const t = tree(i % 3 ? 'summer' : 'pine', r); t.scale.setScalar(2.2); t.position.set((r() < 0.5 ? -1 : 1) * (R - 8 + r() * 40), H + 2, -R * 0.95 + (r() - 0.5) * 40); g.add(t); }
  // basin water in front
  const basinTex = riverTexture('#2a7ea3').clone(); basinTex.needsUpdate = true; basinTex.repeat.set(6, 4);
  const basin = new THREE.Mesh(new THREE.PlaneGeometry(300, 180), new THREE.MeshLambertMaterial({ map: basinTex, fog: false }));
  basin.rotation.x = -Math.PI / 2; basin.position.set(0, -0.12, 10);
  g.add(basin);
  // foam where the water hits
  const foamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < 26; i++) { const a = Math.PI * (0.58 + (i / 25) * 0.84); const m = new THREE.Mesh(GEO.SPH, foamMat); m.scale.set(16, 5, 12); m.position.set(Math.sin(a) * (R - 4), 1, Math.cos(a) * (R - 4)); g.add(m); }
  // mist clouds rising from the base
  const mistMat = new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const mist = [];
  for (let i = 0; i < 46; i++) {
    const sp = new THREE.Sprite(mistMat.clone());
    const a = Math.PI * (0.6 + Math.random() * 0.8);
    sp.userData = { x: Math.sin(a) * (R - 15), z: Math.cos(a) * (R - 15) + 10, ph: Math.random(), sp: 0.08 + Math.random() * 0.08 };
    g.add(sp); mist.push(sp);
  }
  // rainbow
  const bows = ['#ff4d4d', '#ff9f1c', '#ffe066', '#7bd389', '#4dabf7', '#7c6cf2'];
  bows.forEach((c, i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(60 - i * 1.6, 0.8, 4, 40, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
    t.position.set(-10, 4, 40); t.rotation.y = 0.35;
    g.add(t);
  });
  // Mist Maiden tour boat
  const boat = new THREE.Group();
  box(boat, 7, 2, 18, '#1f5fa8', 0, 1, 0);
  box(boat, 6.4, 2.4, 11, '#f4f4f0', 0, 3.2, -1);
  box(boat, 6.8, 0.4, 13, '#1f5fa8', 0, 4.6, -1);
  for (let i = 0; i < 10; i++) { const p = new THREE.Group(); box(p, 0.6, 1.1, 0.5, '#3b82f6', 0, 0.55, 0); sph(p, 0.25, '#e0ac69', 0, 1.3, 0); p.position.set(-2.4 + (i % 5) * 1.2, 4.8, -5 + Math.floor(i / 5) * 6); boat.add(p); }
  sign(boat, ['MIST MAIDEN'], '#1f5fa8', '#fff', 6, 3.42, 2.2, 0, Math.PI / 2);
  boat.position.set(-30, 0, 30);
  g.add(boat);
  // American-side straight falls off to the left
  const am = new THREE.Group();
  const amTex = waterfallTexture().clone(); amTex.needsUpdate = true; amTex.repeat.set(4, 1);
  const amMat = new THREE.MeshBasicMaterial({ map: amTex, side: THREE.DoubleSide, fog: false });
  const amCurtain = new THREE.Mesh(new THREE.PlaneGeometry(150, 34), amMat); amCurtain.position.y = 17; am.add(amCurtain);
  box(am, 160, 36, 40, '', 0, 18, -21, { material: rock });
  box(am, 160, 3, 40, '', 0, 36, -21, { material: grass });
  for (let i = 0; i < 12; i++) box(am, 10, 5, 8, '', -70 + i * 13, 2.5, 4, { material: rockDark, ry: i });
  am.position.set(-R - 210, 0, 50); am.rotation.y = 0.5;
  g.add(am);

  g.userData.update = (t) => {
    fallsTex.offset.y = (t * 0.55) % 1;
    amTex.offset.y = (t * 0.5) % 1;
    upTex.offset.y = (-t * 0.05) % 1;
    basinTex.offset.y = (t * 0.03) % 1;
    for (const m of mist) {
      const u = m.userData; const k = (t * u.sp + u.ph) % 1;
      m.position.set(u.x + Math.sin(t * 0.3 + u.ph * 6) * 6, 4 + k * 60, u.z + k * 25);
      const s = 18 + k * 50; m.scale.set(s, s, 1);
      m.material.opacity = 0.55 * Math.sin(k * Math.PI);
    }
    boat.position.x = -30 + Math.sin(t * 0.08) * 40;
    boat.position.y = Math.sin(t * 1.3) * 0.25;
    boat.rotation.y = Math.cos(t * 0.08) > 0 ? -0.6 : 2.5;
  };
  return g;
}

export function skylonTower() {
  const g = new THREE.Group();
  box(g, 7, 130, 7, '#d8d2c4', 0, 65, 0);
  for (const sx of [-1, 1]) { box(g, 2.2, 3.5, 2.2, '#ffc93c', sx * 4.6, 40 + sx * 25, 0); box(g, 0.6, 128, 0.6, '#999', sx * 4.6, 64, 0); }
  cyl(g, 16, 6, '#d8d2c4', 0, 132, 0);
  cyl(g, 17, 4, '#3d5a73', 0, 137, 0);
  cyl(g, 14, 4, '#d8d2c4', 0, 141, 0);
  cone(g, 6, 8, '#d8d2c4', 0, 147, 0);
  cyl(g, 14, 8, '#cfc8b8', 0, 4, 0);
  return g;
}
export function ferrisWheel() {
  const g = new THREE.Group();
  const wheel = new THREE.Group(); wheel.position.y = 30; g.add(wheel);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(26, 0.7, 6, 40), mat('#f4f1e6')); wheel.add(rim);
  const colors = ['#e63946', '#ffbe0b', '#3a86ff', '#2ec4b6', '#ff6b9d', '#8338ec'];
  const cars = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const sp = box(wheel, 0.4, 26, 0.4, '#f4f1e6', Math.cos(a) * 13, Math.sin(a) * 13, 0); sp.rotation.z = a - Math.PI / 2;
    const c = box(g, 3, 3.4, 3, colors[i % colors.length], 0, 0, 0); cars.push([c, a]);
  }
  for (const sx of [-1, 1]) box(g, 1.2, 34, 1.2, '#d8d8d8', 0, 15, sx * 5, { rx: sx * -0.18 });
  box(g, 12, 3, 16, '#13293d', 0, 1.5, 0);
  g.userData.update = (t) => {
    wheel.rotation.z = t * 0.08;
    for (const [c, a] of cars) { const b = a + t * 0.08; c.position.set(Math.cos(b) * 26, 30 + Math.sin(b) * 26 - 2, 0); }
  };
  return g;
}
export function bigSign(lines, bg, fg, w = 18) {
  const g = new THREE.Group();
  box(g, 0.6, 9, 0.6, '#444', -w * 0.35, 4.5, 0); box(g, 0.6, 9, 0.6, '#444', w * 0.35, 4.5, 0);
  sign(g, lines, bg, fg, w, 0, 9 + w * 0.12, 0.35, 0, { w: 512, h: 192, border: '#ffffff' });
  return g;
}

// Toronto skyline seen across the lake / from the QEW: CN Tower, dome stadium and glass towers.
// Uses fog-free materials with a little haze mixed in so it reads from kilometres away.
export function torontoSkyline(r = Math.random) {
  const g = new THREE.Group();
  const haze = new THREE.Color('#cfe3ee');
  const hm = (c, k = 0.3) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c).lerp(haze, k), fog: false, flatShading: true });
  const glass = ['#4f7f9a', '#3e6f8a', '#6a95ad', '#2f5d78', '#8fb3c6', '#5b7c8a', '#c9c2b2', '#d8d2c4', '#2c4a5e'];
  const towers = [];
  for (let i = 0; i < 46; i++) {
    const x = (r() - 0.5) * 520, z = (r() - 0.5) * 160 - 30;
    if (Math.abs(x - 40) < 30 && Math.abs(z) < 40) continue; // leave room for the CN Tower
    const h = 40 + Math.pow(r(), 1.6) * 230, w = 18 + r() * 22, d = 18 + r() * 22;
    const m = new THREE.Mesh(GEO.BOX, hm(glass[(r() * glass.length) | 0], 0.15 + Math.abs(z) / 600));
    m.scale.set(w, h, d); m.position.set(x, h / 2, z);
    g.add(m); towers.push(m);
    // window bands
    if (r() < 0.6) { const b = new THREE.Mesh(GEO.BOX, hm('#e9f2f6', 0.2)); b.scale.set(w + 0.4, 1.2, d + 0.4); for (let y = 8; y < h - 4; y += 14) { const c = b.clone(); c.position.set(x, y, z); g.add(c); } }
    if (r() < 0.3) { const t = new THREE.Mesh(GEO.BOX, hm('#9aa8b2', 0.3)); t.scale.set(w * 0.5, 8, d * 0.5); t.position.set(x, h + 4, z); g.add(t); }
  }
  // CN Tower (553 m) in the middle of the skyline
  const cn = new THREE.Group(); cn.position.set(40, 0, 0); g.add(cn);
  const concrete = hm('#e2dcd2', 0.12), pod = hm('#c9c2b6', 0.1), glassBand = hm('#4a6b85', 0.1), red = hm('#e63946', 0.05);
  const C = (rad, h, m, y, seg = 6) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, h, seg), m); c.position.y = y; cn.add(c); return c; };
  for (let i = 0; i < 3; i++) { const leg = new THREE.Mesh(GEO.BOX, concrete); leg.scale.set(4, 330, 7); const a = i * 2.094; leg.position.set(Math.sin(a) * 6, 165, Math.cos(a) * 6); leg.rotation.y = a; cn.add(leg); }
  C(7, 340, concrete, 170);
  C(4.2, 110, concrete, 395);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(22, 18, 12, 24), pod); ring.position.y = 345; cn.add(ring);
  const ringG = new THREE.Mesh(new THREE.CylinderGeometry(23, 22, 6, 24), glassBand); ringG.position.y = 342; cn.add(ringG);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(15, 22, 10, 24), pod); top.position.y = 356; cn.add(top);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 8, 16), pod); sp.position.y = 450; cn.add(sp);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.5, 100, 8), concrete); ant.position.y = 503; cn.add(ant);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 8, 6), red); tip.position.y = 556; cn.add(tip);
  // Dome stadium beside it
  const dome = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm('#ecebe6', 0.15));
  dome.scale.y = 0.45; dome.position.set(110, 26, 30); g.add(dome);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(57, 57, 26, 24), hm('#c9c2b6', 0.15)); base.position.set(110, 13, 30); g.add(base);
  // lakefront: water in front of the skyline
  return g;
}

// ---------- Street furniture ----------
export function hydrant(color = '#d62828') {
  const g = new THREE.Group();
  cyl(g, 0.22, 0.75, color, 0, 0.4, 0);
  sph(g, 0.22, color, 0, 0.8, 0, { ry: 0.14 });
  cyl(g, 0.09, 0.42, '#d8d8d8', 0, 0.55, 0, { rz: Math.PI / 2 });
  cyl(g, 0.3, 0.1, '#b0b0b0', 0, 0.05, 0);
  return g;
}
export function bench(wood = '#8a5a35') {
  const g = new THREE.Group();
  box(g, 1.8, 0.08, 0.5, wood, 0, 0.48, 0);
  box(g, 1.8, 0.45, 0.06, wood, 0, 0.8, -0.24, { rx: -0.15 });
  for (const x of [-0.75, 0.75]) { box(g, 0.08, 0.48, 0.5, '#2d3436', x, 0.24, 0); }
  return g;
}
export function newsBox(color = '#1c3f94', label = 'THE DAILY EH') {
  const g = new THREE.Group();
  box(g, 0.55, 1.0, 0.45, color, 0, 0.6, 0);
  box(g, 0.45, 0.35, 0.02, '#cfe3ee', 0, 0.85, 0.23);
  sign(g, [label], color, '#fff', 0.5, 0, 0.45, 0.235, 0, { w: 256, h: 96 });
  for (const x of [-0.2, 0.2]) box(g, 0.05, 0.1, 0.4, '#222', x, 0.05, 0);
  return g;
}
export function mailbox() {
  const g = new THREE.Group();
  box(g, 0.6, 1.0, 0.55, '#d52b1e', 0, 0.55, 0);
  const top = cyl(g, 0.3, 0.6, '#d52b1e', 0, 1.05, 0, { rz: Math.PI / 2 }); top.scale.z = 0.55 / 0.6 * 1.0;
  box(g, 0.4, 0.06, 0.02, '#222', 0, 0.85, 0.28);
  sign(g, ['MAIL · POSTE'], '#d52b1e', '#fff', 0.55, 0, 0.55, 0.28, 0, { w: 256, h: 80 });
  return g;
}
export function trashBin(color = '#2b5d3a') {
  const g = new THREE.Group();
  cyl(g, 0.3, 0.95, color, 0, 0.5, 0);
  cyl(g, 0.34, 0.1, '#333', 0, 1.0, 0);
  return g;
}
export function bikeRack(r = Math.random, n = 2) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 4, 10, Math.PI), mat('#9aa0a6')); a.position.set(0, 0.05, -0.8 + i * 0.8); a.rotation.y = Math.PI / 2; g.add(a); }
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group(); b.position.set(0.35, 0, -0.8 + i * 0.8); b.rotation.y = Math.PI / 2;
    const col = ['#c8102e', '#1a5fb4', '#2a9d8f', '#ffbe0b', '#222'][(r() * 5) | 0];
    cyl(b, 0.34, 0.05, '#111', 0, 0.34, 0.5, { rz: Math.PI / 2 }); cyl(b, 0.34, 0.05, '#111', 0, 0.34, -0.5, { rz: Math.PI / 2 });
    box(b, 0.06, 0.06, 1.0, col, 0, 0.62, 0); box(b, 0.06, 0.5, 0.06, col, 0, 0.55, -0.2); box(b, 0.45, 0.05, 0.05, '#222', 0, 0.95, 0.48);
    box(b, 0.2, 0.06, 0.3, '#222', 0, 0.85, -0.22);
    g.add(b);
  }
  return g;
}
export function busShelter(ad = ['Timbits', 'Now in Maple!'], adBg = '#b4121b') {
  const g = new THREE.Group();
  const glass = new THREE.MeshLambertMaterial({ color: '#cfe8f2', transparent: true, opacity: 0.35 });
  box(g, 3.6, 0.12, 1.6, '#2d3436', 0, 2.5, 0);
  for (const x of [-1.75, 1.75]) box(g, 0.08, 2.5, 0.08, '#2d3436', x, 1.25, -0.7);
  box(g, 3.5, 2.2, 0.05, '', 0, 1.3, -0.75, { material: glass });
  box(g, 0.05, 2.2, 1.4, '', 1.75, 1.3, 0, { material: glass });
  const ap = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.0), new THREE.MeshBasicMaterial({ map: adTexture(ad, adBg, '#fff'), side: THREE.DoubleSide }));
  ap.position.set(-1.76, 1.2, 0); ap.rotation.y = Math.PI / 2; g.add(ap);
  box(g, 2.2, 0.08, 0.4, '#8a5a35', 0.2, 0.5, -0.5);
  // bus-stop pole
  box(g, 0.06, 2.6, 0.06, '#666', 2.3, 1.3, 0.6);
  sign(g, ['BUS STOP'], '#13293d', '#fff', 0.6, 2.3, 2.5, 0.64, 0, { w: 256, h: 128 });
  return g;
}
export function patio(r = Math.random, umbrella = '#c8102e') {
  const g = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const t = new THREE.Group(); t.position.set(0, 0, -1.3 + i * 2.6); g.add(t);
    cyl(t, 0.4, 0.05, '#f4f1e6', 0, 0.75, 0); cyl(t, 0.04, 0.75, '#333', 0, 0.38, 0);
    for (const a of [0, Math.PI]) { const c = new THREE.Group(); c.position.set(Math.sin(a) * 0.65, 0, Math.cos(a) * 0.65); box(c, 0.4, 0.05, 0.4, '#333', 0, 0.45, 0); box(c, 0.4, 0.4, 0.04, '#333', 0, 0.65, 0.18 * Math.cos(a)); t.add(c); }
    cyl(t, 0.03, 2.2, '#ddd', 0, 1.1, 0);
    cone(t, 1.3, 0.5, i ? '#f4f1e6' : umbrella, 0, 2.3, 0);
    if (r() < 0.7) { const p = new THREE.Group(); box(p, 0.4, 0.6, 0.3, ['#e63946', '#457b9d', '#2a9d8f', '#f4a261'][(r() * 4) | 0], 0, 0.75, 0); sph(p, 0.18, '#e0ac69', 0, 1.25, 0); p.position.set(0.65, 0, 0); t.add(p); }
  }
  return g;
}
export function fruitStand(r = Math.random) {
  const g = new THREE.Group();
  box(g, 1.2, 0.8, 3.2, '#8a5a35', 0, 0.4, 0);
  const fruits = ['#e63946', '#ffbe0b', '#f77f00', '#7cb518', '#ffd166', '#9d0208'];
  for (let i = 0; i < 4; i++) {
    const crate = box(g, 1.0, 0.3, 0.7, '#b07d4f', 0, 0.95, -1.15 + i * 0.77, { rx: -0.25 });
    void crate;
    const c = fruits[(r() * fruits.length) | 0];
    for (let k = 0; k < 6; k++) sph(g, 0.11, c, -0.35 + (k % 3) * 0.33, 1.12 + (k > 2 ? 0.08 : 0), -1.3 + i * 0.77 + (k > 2 ? 0.2 : 0), { ico: true });
  }
  for (let i = 0; i < 5; i++) box(g, 0.22, 2.2, 3.4 / 5 - 0.02, i % 2 ? '#f4f1e6' : '#2a9d8f', -0.6, 2.6, -1.36 + i * 0.68, { rz: 0.5 });
  return g;
}
export function flagPole(kind = 'canada', h = 7) {
  const g = new THREE.Group();
  cyl(g, 0.06, h, '#d8d8d8', 0, h / 2, 0);
  const geo = new THREE.PlaneGeometry(2.0, 1.0, 10, 1);
  const flag = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: flagTexture(kind), side: THREE.DoubleSide }));
  flag.position.set(1.0, h - 0.6, 0); g.add(flag);
  const base = geo.attributes.position.array.slice();
  g.userData.update = (t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = base[i * 3] + 1; p.setZ(i, Math.sin(x * 2.5 - t * 5) * 0.12 * x); }
    p.needsUpdate = true;
  };
  return g;
}
export function trafficLight(arm = 5) {
  const g = new THREE.Group();
  cyl(g, 0.12, 6.5, '#2d3436', 0, 3.25, 0);
  box(g, arm, 0.14, 0.14, '#2d3436', arm / 2, 6.3, 0);
  const head = new THREE.Group(); head.position.set(arm - 0.6, 5.6, 0); g.add(head);
  box(head, 0.45, 1.3, 0.35, '#1c1c1c', 0, 0, 0);
  const em = (c) => new THREE.MeshBasicMaterial({ color: c });
  const lights = [['#ff3b30', 0.4], ['#ffcc00', 0], ['#34c759', -0.4]].map(([c, y]) => { const m = new THREE.Mesh(GEO.SPH, em('#333')); m.scale.setScalar(0.24); m.position.set(0, y, -0.19); head.add(m); return [m, c]; });
  head.rotation.y = Math.PI;
  g.userData.update = (t) => { const k = Math.floor(t / 4) % 3; lights.forEach(([m, c], i) => m.material.color.set(i === (k === 0 ? 2 : k === 1 ? 1 : 0) ? c : '#333')); };
  // pedestrian signal
  box(g, 0.35, 0.35, 0.3, '#1c1c1c', 0.25, 2.6, 0);
  return g;
}
export function treeGrate() {
  const g = new THREE.Group();
  box(g, 1.4, 0.04, 1.4, '#3a3a3a', 0, 0.19, 0);
  return g;
}
export function overheadWire(len = 60) {
  const g = new THREE.Group();
  for (const x of [-2.2, 2.2]) box(g, 0.04, 0.04, len, '#222', x, 6.2, 0);
  return g;
}
export function streetPerson(r, theme) {
  // a pedestrian with swinging legs/arms, sometimes walking a dog
  const season = { winter: 'winter', cowboy: 'winter', rain: 'rain', fall: 'fall' }[theme] || 'summer';
  const g = human(r, { season, hat: theme === 'cowboy' && r() < 0.6 ? 'cowboy' : undefined });
  if (r() < 0.12) {
    const dog = new THREE.Group(); const fur = ['#c68642', '#222', '#f4f1e6', '#8a5a2b'][(r() * 4) | 0];
    ball(dog, 0.12, 0.12, 0.28, fur, 0, 0.36, 0); ball(dog, 0.09, 0.09, 0.11, fur, 0, 0.5, 0.3); ball(dog, 0.04, 0.04, 0.06, '#222', 0, 0.48, 0.41);
    for (const x of [-0.07, 0.07]) for (const z of [-0.18, 0.18]) cap(dog, 0.03, 0.2, fur, x, 0.15, z);
    cap(dog, 0.02, 0.2, fur, 0, 0.45, -0.3, -0.8);
    dog.position.set(0.6, 0, 0.7); g.add(dog);
  }
  return g;
}

// ---------- Delivery traffic, police (built once per look, then cloned: shared geometry, few draw calls) ----------
export const BRANDS = {
  ubr: { name: 'Ubr', bg: '#111111', fg: '#ffffff' },
  yeets: { name: 'Ubr Yeets', bg: '#06c167', fg: '#ffffff' },
  dosh: { name: 'DoorDosh', bg: '#ff4f1a', fg: '#ffffff' },
  skip: { name: 'Skip the Dashes', bg: '#ffa400', fg: '#3a1a00' },
};
const VC_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
// Bake every plain coloured mesh of a group into ONE vertex-coloured mesh (textured / live meshes stay separate).
export function bakeVC(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const geos = [], keep = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    let p = o, live = false; while (p) { if (p.userData.live) { live = true; break; } p = p.parent; }
    if (live || m.map || m.transparent || !m.color) { keep.push(o); return; }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = m.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  });
  const out = new THREE.Group();
  if (geos.length) { const mesh = new THREE.Mesh(mergeGeometries(geos, false), VC_MAT); mesh.castShadow = true; out.add(mesh); for (const g of geos) g.dispose(); }
  const byMat = new Map(), lives = new Set();
  for (const o of keep) {
    let p = o, live = null; while (p && p !== group) { if (p.userData.live) live = p; p = p.parent; }
    if (live) { lives.add(live); continue; }
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  }
  for (const [m, list] of byMat) { const mesh = new THREE.Mesh(mergeGeometries(list, false), m); out.add(mesh); for (const g of list) g.dispose(); }
  for (const l of lives) { const mw = new THREE.Matrix4().multiplyMatrices(inv, l.matrixWorld); l.removeFromParent(); mw.decompose(l.position, l.quaternion, l.scale); out.add(l); }
  out.userData = { ...group.userData };
  return out;
}
const templates = new Map();
function fromTemplate(key, build) {
  if (!templates.has(key)) templates.set(key, bakeVC(build()));
  const t = templates.get(key), c = t.clone();
  c.userData = { ...t.userData };
  return c;
}

function sedan(g, color) {
  box(g, 1.9, 0.7, 4.4, color, 0, 0.75, 0);
  box(g, 1.72, 0.62, 2.3, color, 0, 1.4, -0.2);
  box(g, 1.74, 0.42, 2.1, '#2b3a48', 0, 1.42, -0.2);
  box(g, 1.55, 0.5, 0.06, '#3d5568', 0, 1.42, 0.98, { rx: -0.35 });
  box(g, 0.34, 0.18, 0.06, '#fff6c8', -0.62, 0.9, 2.21); box(g, 0.34, 0.18, 0.06, '#fff6c8', 0.62, 0.9, 2.21);
  box(g, 0.36, 0.2, 0.06, '#ff2b2b', -0.66, 0.95, -2.21); box(g, 0.36, 0.2, 0.06, '#ff2b2b', 0.66, 0.95, -2.21);
  box(g, 1.92, 0.22, 0.2, '#222', 0, 0.48, 2.2); box(g, 1.92, 0.22, 0.2, '#222', 0, 0.48, -2.2);
  for (const x of [-0.98, 0.98]) for (const z of [1.38, -1.38]) {
    cyl(g, 0.36, 0.3, '#151515', x, 0.36, z, { rz: Math.PI / 2 });
    cyl(g, 0.2, 0.32, '#b9bec4', x, 0.36, z, { rz: Math.PI / 2 });
  }
}

const CAR_COLORS = ['#f2f2f2', '#1b1b1b', '#8d949b', '#24406b', '#7a1d22'];
export function deliveryCar(brandId, colorIdx = 0) {
  return fromTemplate(`dcar:${brandId}:${colorIdx}`, () => {
    const b = BRANDS[brandId], g = new THREE.Group();
    sedan(g, CAR_COLORS[colorIdx % CAR_COLORS.length]);
    // the roof topper with the brand on every face
    box(g, 1.25, 0.42, 0.5, b.bg, 0, 1.95, -0.2);
    box(g, 0.12, 0.1, 0.3, '#333', -0.45, 1.75, -0.2); box(g, 0.12, 0.1, 0.3, '#333', 0.45, 1.75, -0.2);
    const st = signTexture([b.name], b.bg, b.fg, { w: 384, h: 128 });
    const m = new THREE.MeshBasicMaterial({ map: st.tex, fog: true });
    for (const [z, ry] of [[-0.2 + 0.26, 0], [-0.2 - 0.26, Math.PI]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.4), m); p.position.set(0, 1.95, z); p.rotation.y = ry; g.add(p); }
    // door decal
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.47), m); p.position.set(s * 0.96, 0.8, 0.1); p.rotation.y = s * Math.PI / 2; g.add(p); }
    return g;
  });
}

// the lit sign on the roof of a delivery or ride-share car; its foot is at y = 0
export function roofSign(brandId) {
  const b = BRANDS[brandId], g = new THREE.Group(), st = signTexture([b.name], b.bg, b.fg, { w: 384, h: 128 }), m = new THREE.MeshBasicMaterial({ map: st.tex });
  box(g, 1.2, 0.4, 0.34, b.bg, 0, 0.27, 0); box(g, 0.9, 0.1, 0.26, '#1c1c1c', 0, 0.03, 0);
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.38), m); p.position.set(0, 0.27, s * 0.175); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  return g;
}
// a delivery scooter with a seated rider in brand colours and a branded box
export function moped(brandId, variant = 0) {
  const b = BRANDS[brandId], g = new THREE.Group();
  const r = rng(variant * 977 + brandId.length * 31);
  const bike = model('scooter') || new THREE.Group();
  bike.traverse((o) => { if (o.isMesh && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.set(b.bg === '#111111' ? '#26282c' : b.bg); } });
  g.add(bike);
  const rider = human(r, { top: b.bg, bottom: '#222' });
  rider.position.set(0, -0.03, -0.32); rider.rotation.x = 0.1; g.add(rider);
  const [l0, l1] = rider.userData.legs || [];
  if (l0) for (const L of [l0, l1]) { L.rotation.x = -1.35; L.userData.shin.rotation.x = 1.45; }
  for (const a of rider.userData.arms || []) a.rotation.x = -1.15;
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), smat(b.bg)); h.scale.set(1, 1, 1.12); h.position.set(0, 1.72, 0); rider.add(h);
  box(rider, 0.26, 0.08, 0.04, '#222', 0, 1.7, 0.17);
  // the delivery box on the back
  const bx = new THREE.Group(); bx.position.set(0, 1.22, -0.86); g.add(bx);
  box(bx, 0.6, 0.54, 0.5, b.bg, 0, 0, 0); box(bx, 0.63, 0.05, 0.53, '#1c1e21', 0, 0.2, 0);
  const st = signTexture([b.name], b.bg, b.fg, { w: 256, h: 192 });
  const m = new THREE.MeshBasicMaterial({ map: st.tex, fog: true });
  for (const [x, z, ry, w] of [[0, -0.26, Math.PI, 0.6], [0.32, 0, Math.PI / 2, 0.48], [-0.32, 0, -Math.PI / 2, 0.48]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.75), m); p.position.set(x, 0, z); p.rotation.y = ry; bx.add(p); }
  return g;
}

// a bike and its rider come in one file; every member of the club, and every racer, wears different colours
function onBike(file, colours) {
  const g = new THREE.Group(), bike = model(file); if (!bike) return g;
  bike.traverse((o) => { const c = o.isMesh && colours[o.material.name]; if (c) { o.material = o.material.clone(); o.material.color.set(c); } });
  g.add(bike); return g;
}
const CLUB_LOOKS = [
  { paint: '#8f0d1c', shirt: '#a5282f', jeans: '#2c3f5c', beard: '#6b4a2c', helmet: '#17181a', skin: '#d3a07c' },
  { paint: '#14161a', shirt: '#d8d3c6', jeans: '#1d2126', beard: '#b9b4aa', helmet: '#8f0d1c', skin: '#e0b08f' },
  { paint: '#1c4a3b', shirt: '#3f5e3a', jeans: '#39506f', beard: '#1c1512', helmet: '#e9e2d0', skin: '#8a5a3c' },
  { paint: '#d8781c', shirt: '#26364f', jeans: '#4a4038', beard: '#a2512a', helmet: '#26282c', skin: '#c98f6b' },
];
const RACE_LOOKS = [{ paint: '#d0121f', suit: '#f1ede3' }, { paint: '#f0b60f', suit: '#1a1b1e' }, { paint: '#1560c4', suit: '#16315c' }];
export const biker = (i) => onBike('cruiser', CLUB_LOOKS[i % CLUB_LOOKS.length]);
export const racer = (i) => onBike('sportbike', RACE_LOOKS[i % RACE_LOOKS.length]);

// police cruiser: the light bar meshes are shared, so every cruiser flashes together for free
export const POLICE_LIGHTS = { red: new THREE.MeshBasicMaterial({ color: '#ff1a1a', name: 'flashA' }), blue: new THREE.MeshBasicMaterial({ color: '#1a4dff', name: 'flashB' }) };
export function copLights() { // the lit halves of the cruiser's light bar
  const g = new THREE.Group(); for (const [s, m] of [[-1, POLICE_LIGHTS.red], [1, POLICE_LIGHTS.blue]]) { const b = new THREE.Mesh(BOX, m); b.scale.set(0.44, 0.17, 0.3); b.position.set(s * 0.26, 1.52, -0.41); g.add(b); } return g;
}
export function policeCar() {
  return fromTemplate('police', () => {
    const g = new THREE.Group();
    sedan(g, '#f4f4f4');
    box(g, 1.92, 0.42, 2.0, '#111', 0, 0.78, 0.05);          // dark doors
    box(g, 1.1, 0.12, 0.5, '#222', 0, 1.78, -0.1);
    const live = new THREE.Group(); live.userData.live = true; g.add(live);
    const lr = new THREE.Mesh(BOX, POLICE_LIGHTS.red); lr.scale.set(0.5, 0.16, 0.36); lr.position.set(-0.28, 1.9, -0.1); live.add(lr);
    const lb = new THREE.Mesh(BOX, POLICE_LIGHTS.blue); lb.scale.set(0.5, 0.16, 0.36); lb.position.set(0.28, 1.9, -0.1); live.add(lb);
    const st = signTexture(['POLICE'], '#111', '#ffffff', { w: 384, h: 96 });
    const m = new THREE.MeshBasicMaterial({ map: st.tex, fog: true });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), m); p.position.set(s * 0.965, 0.8, 0.05); p.rotation.y = s * Math.PI / 2; g.add(p); }
    return g;
  });
}
