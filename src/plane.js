// Shrujal Airlines: a jet crosses the sky ahead of the truck, pulling a long banner.
import * as THREE from 'three';
import { ZONES, toWorld } from './track.js';
import { drawLeaf } from './textures.js';
import { bake } from './instancer.js';
import * as M from './models.js';

// where it shows up: [zone, metres into it]; Toronto cheers for baseball, everyone else for hockey
const STOPS = [['toronto', 330], ['toronto', 1250], ['niagara', 170], ['montreal', 60], ['montreal', 1230], ['calgary', 500], ['vancouver', 420]];
const PASSES = STOPS.map(([id, off]) => ZONES.find((z) => z.id === id).start + off);
const HABS = { text: 'GO HABS GO!', edge: '#af1e2d', bg: '#192168' }, JAYS = { text: "LET'S GO, BLUE JAYS!", edge: '#e8291c', bg: '#1d4f9e' };
const AHEAD = 230, HEIGHT = 56, REACH = 360, TIME = 14;
const BANNER = [76, 11, 38]; // length, height, gap behind the tail
const _p = {};

const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';

function jet() { // nose towards +z, about 40 m long
  const g = new THREE.Group(), body = new THREE.CylinderGeometry(2.3, 2.3, 26, 24).rotateX(Math.PI / 2), white = '#f7f5ef', red = '#c8102e';
  const add = (geo, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, M.mat(color, { flatShading: false })); m.position.set(x, y, z); g.add(m); return m; };
  add(body, white); add(new THREE.SphereGeometry(2.3, 24, 14).scale(1, 1, 2.1), white, 0, 0, 13); add(new THREE.CylinderGeometry(2.3, 0.5, 11, 24).rotateX(-Math.PI / 2), red, 0, 0.5, -18.4);
  add(new THREE.BoxGeometry(2.9, 0.7, 1.4), '#1d2b36', 0, 1.15, 15.6);
  const wing = (span, root, tip, sweep, t) => { const s = new THREE.Shape(); s.moveTo(0, root / 2); s.lineTo(span, -sweep + tip / 2); s.lineTo(span, -sweep - tip / 2); s.lineTo(0, -root / 2); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2); };
  for (const k of [-1, 1]) {
    const w = add(wing(19, 7.5, 2.2, 8, 0.5), '#dfe3e6', k * 1.6, -0.9, 1.5); w.scale.x = k; w.rotation.z = k * 0.07; M.box(g, 0.25, 2.2, 2.2, red, k * 20.4, 1.2, -6.8);
    const t = add(wing(7, 3.6, 1.4, 3, 0.35), white, k * 0.7, 1, -20); t.scale.x = k;
    add(new THREE.CylinderGeometry(1.25, 1.05, 4.6, 16).rotateX(Math.PI / 2), red, k * 7.4, -2.3, 1.6); add(new THREE.CylinderGeometry(1, 1, 0.3, 16).rotateX(Math.PI / 2), '#23282c', k * 7.4, -2.3, 3.85);
  }
  const fin = new THREE.Shape(); fin.moveTo(4, 0); fin.lineTo(-1.6, 8.4); fin.lineTo(-4.4, 8.4); fin.lineTo(-3, 0); add(new THREE.ExtrudeGeometry(fin, { depth: 0.45, bevelEnabled: false }).rotateY(-Math.PI / 2), red, 0.22, 1.6, -18.5);
  const leaf = picture(128, 128, (q) => drawLeaf(q, 64, 64, 56, '#ffffff'));
  const side = picture(2048, 256, (q, w, h) => { q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#c8102e'; q.font = `900 176px ${FONT}`; q.fillText('SHRUJAL', w * 0.19, h * 0.36, w * 0.37); q.fillText('AIRLINES', w * 0.81, h * 0.36, w * 0.37); /* the wing hides the middle */ q.fillStyle = '#22303a'; for (let x = 60; x < w - 40; x += 52) { q.beginPath(); q.roundRect(x, h * 0.72, 26, 40, 11); q.fill(); } });
  for (const k of [-1, 1]) { M.plane(g, 24, 3, side, k * 2.36, 0.35, 0, (k * Math.PI) / 2, { transparent: true }); M.plane(g, 3.2, 3.2, leaf, k * 0.36, 6.6, -20.4, (k * Math.PI) / 2, { transparent: true }); }
  const o = new THREE.Group(); for (const p of bake(g)) { const m = new THREE.Mesh(p.geo, p.mat); if (p.mat.map) p.mat.fog = false; o.add(m); } return o;
}
function banner() {
  const [L, H] = BANNER, geo = new THREE.PlaneGeometry(L, H, 40, 1).rotateY(Math.PI / 2), g = new THREE.Group();
  const [jays, habs] = [JAYS, HABS].map((team) => picture(2048, 296, (q, w, h) => {
    q.fillStyle = team.edge; q.fillRect(0, 0, w, h); q.fillStyle = '#ffffff'; q.fillRect(0, 22, w, 12); q.fillRect(0, h - 34, w, 12); q.fillStyle = team.bg; q.fillRect(0, 34, w, h - 68);
    q.fillStyle = '#ffffff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `900 176px ${FONT}`; q.fillText(team.text, w / 2, h * 0.42, w * 0.78); q.fillStyle = '#ffd23f'; q.font = `900 54px ${FONT}`; q.fillText('SHRUJAL AIRLINES', w / 2, h * 0.77, w * 0.7); drawLeaf(q, 120, h / 2, 74, '#ffffff'); drawLeaf(q, w - 120, h / 2, 74, '#ffffff');
  }));
  const wave = { value: 0 };
  const cloth = (side) => { const m = new THREE.MeshBasicMaterial({ map: habs, side, fog: false }); m.onBeforeCompile = (s) => { s.uniforms.uT = wave; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; { float k = (38. - position.z) / 76.; transformed.x += sin(position.z * .16 + uT * 5.) * 1.5 * k; transformed.y += sin(position.z * .1 + uT * 3.) * .8 * k; }'); }; return m; };
  g.add(new THREE.Mesh(geo, cloth(THREE.FrontSide)));
  const back = geo.clone(), uv = back.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); g.add(new THREE.Mesh(back, cloth(THREE.BackSide))); // reads the right way round from both sides
  const rope = new THREE.LineBasicMaterial({ color: '#2b2b2b', fog: false }); for (const k of [-1, 1]) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, (k * H) / 2, L / 2), new THREE.Vector3(0, 0, L / 2 + BANNER[2] - 18)]), rope));
  g.position.z = -20 - BANNER[2] + 18 - L / 2; g.userData.wave = wave; g.userData.carry = (zone) => { for (const m of g.children) if (m.isMesh) m.material.map = zone === 'toronto' ? jays : habs; }; return g;
}

export class SkyBanner {
  constructor(scene) { this.scene = scene; this.obj = null; this.reset(); }
  build() { const g = new THREE.Group(); g.add(jet(), (this.cloth = banner())); g.visible = false; g.scale.setScalar(1.5); this.obj = g; this.scene.add(g); return g; }
  reset(s = 0) { this.t = -1; this.next = PASSES.findIndex((q) => q > s); if (this.obj) this.obj.visible = false; }
  start(dir = 1, zone = 'montreal') { this.t = 0; this.dir = dir; this.cloth.userData.carry(zone); }
  update(dt, s) {
    if (!this.obj) return;
    while (this.next >= 0 && this.next < PASSES.length && s > PASSES[this.next] + 300) this.next++;
    if (this.next >= 0 && this.next < PASSES.length && s > PASSES[this.next]) { this.start(this.next % 2 ? -1 : 1, STOPS[this.next][0]); this.next++; }
    if (this.t < 0) return;
    this.t += dt; const k = this.t / TIME; if (k > 1) { this.t = -1; this.obj.visible = false; return; }
    const o = this.obj, u = k * 2 - 1, d = this.dir * (117 + 60 * u + REACH * u * u * u); /* quick in and out, slow while the banner is over the road, between the towers */ toWorld(s + AHEAD, d, _p);
    o.visible = true; o.position.set(_p.x, _p.y + HEIGHT + Math.sin(this.t * 0.8) * 1.5, _p.z); o.rotation.set(0, _p.h - (this.dir * Math.PI) / 2, Math.sin(this.t * 0.7) * 0.05); this.cloth.userData.wave.value = this.t;
  }
}
