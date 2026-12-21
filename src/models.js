// Low-poly models built from simple shapes. Everything faces +Z (forward) and sits on y = 0.
import * as THREE from 'three';
import { signTexture, labelTexture } from './textures.js';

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
export function snowplow() {
  const g = new THREE.Group();
  box(g, 2.6, 2.0, 7, '#ff8c1a', 0, 1.6, -0.5, { shadow: true });
  box(g, 2.4, 1.4, 2.2, '#ff8c1a', 0, 3.0, 1.6);
  box(g, 2.2, 0.8, 0.06, '#9fd3f0', 0, 3.1, 2.72);
  const blade = box(g, 3.6, 1.4, 0.3, '#ffd23f', 0, 0.9, 3.5, { ry: 0.25 });
  for (let i = 0; i < 6; i++) box(g, 0.6, 0.12, 0.05, i % 2 ? '#111' : '#ffd23f', -1.5 + i * 0.6, 1.4, 3.66, { ry: 0.25 });
  box(g, 0.3, 0.3, 0.3, '#ff3b3b', -0.6, 3.85, 1.6); box(g, 0.3, 0.3, 0.3, '#3a86ff', 0.6, 3.85, 1.6);
  wheels(g, [-1.2, 1.2], [2.0, -2.6], 0.7, 0.5);
  void blade;
  return g;
}

// ---------- People & animals ----------
function person(g, shirt, skin = '#e0ac69', o = {}) {
  const p = new THREE.Group();
  box(p, 0.22, 0.85, 0.24, o.pants || '#2b3a55', -0.14, 0.43, 0);
  box(p, 0.22, 0.85, 0.24, o.pants || '#2b3a55', 0.14, 0.43, 0);
  box(p, 0.62, 0.75, 0.36, shirt, 0, 1.25, 0);
  sph(p, 0.22, skin, 0, 1.85, 0);
  if (o.hat === 'cowboy') { cyl(p, 0.42, 0.06, '#7a4a21', 0, 2.02, 0); cyl(p, 0.2, 0.25, '#7a4a21', 0, 2.15, 0); }
  else if (o.hat === 'toque') { sph(p, 0.24, o.hatColor || '#c8102e', 0, 2.0, 0, { ry: 0.17 }); sph(p, 0.08, '#fff', 0, 2.2, 0); }
  else if (o.hat === 'helmet') sph(p, 0.26, o.hatColor || '#ffd23f', 0, 1.95, 0, { ry: 0.18 });
  else if (o.hat === 'umbrella') { cyl(p, 0.03, 1.2, '#333', 0.3, 2.0, 0); cone(p, 0.8, 0.4, o.hatColor || '#3a86ff', 0.3, 2.6, 0); }
  box(p, 0.18, 0.7, 0.2, shirt, -0.42, 1.25, 0, { rz: 0.15 });
  box(p, 0.18, 0.7, 0.2, shirt, 0.42, 1.25, 0, { rz: -0.15 });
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

export function cyclist(shirt = '#3a86ff', bikeColor = '#2bb3a0', courier = null) {
  const g = new THREE.Group();
  const bike = new THREE.Group(); g.add(bike);
  cyl(bike, 0.36, 0.06, '#111', 0, 0.36, 0.55, { rz: Math.PI / 2 });
  cyl(bike, 0.36, 0.06, '#111', 0, 0.36, -0.55, { rz: Math.PI / 2 });
  box(bike, 0.07, 0.07, 1.1, bikeColor, 0, 0.7, 0);
  box(bike, 0.07, 0.5, 0.07, bikeColor, 0, 0.6, -0.25);
  box(bike, 0.5, 0.06, 0.06, '#222', 0, 1.0, 0.5);
  const rider = new THREE.Group(); rider.position.set(0, 0.55, -0.15); g.add(rider);
  box(rider, 0.22, 0.6, 0.22, '#222', -0.13, 0.3, 0.15, { rx: -0.9 });
  box(rider, 0.22, 0.6, 0.22, '#222', 0.13, 0.3, 0.15, { rx: -0.9 });
  box(rider, 0.56, 0.7, 0.34, shirt, 0, 0.85, 0.15, { rx: 0.45 });
  sph(rider, 0.21, '#e0ac69', 0, 1.35, 0.45);
  sph(rider, 0.25, courier ? courier.color : '#ffd23f', 0, 1.42, 0.43, { ry: 0.17 });
  if (courier) {
    const b = new THREE.Group(); b.position.set(0, 1.2, -0.35); rider.add(b);
    box(b, 0.8, 0.75, 0.7, courier.color, 0, 0, 0);
    sign(b, [courier.name], courier.color, '#fff', 0.78, 0, 0, -0.36, Math.PI, { w: 256, h: 192 });
    sign(b, [courier.name], courier.color, '#fff', 0.68, 0.41, 0, 0, Math.PI / 2, { w: 256, h: 192 });
    sign(b, [courier.name], courier.color, '#fff', 0.68, -0.41, 0, 0, -Math.PI / 2, { w: 256, h: 192 });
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
    cyl(g, 0.25 * s, 2.6 * s, '#5b3a1e', 0, 1.3 * s, 0);
    for (let i = 0; i < 3; i++) sph(g, (1.3 + r() * 0.5) * s, cols[(r() * cols.length) | 0], (r() - 0.5) * 1.2 * s, (3.1 + r() * 0.8) * s, (r() - 0.5) * 1.2 * s, { ico: true });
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
