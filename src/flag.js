// Campus Wars: the flag on top of the CN Tower carries the colours and the name of the school that won last week.
import * as THREE from 'three';
import { ZONES, LOOP, toWorld } from './track.js';
import { drawLeaf } from './textures.js';

const TOP = 219, W = 92, H = 46, start = ZONES.find((z) => z.id === 'toronto').start;
export class TowerFlags {
  constructor(scene) {
    const t = { value: 0 }, c = document.createElement('canvas'); c.width = 512; c.height = 256; this.q = c.getContext('2d'); this.time = t;
    this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: this.map, side: THREE.DoubleSide, fog: false });
    mat.onBeforeCompile = (s) => { s.uniforms.ft = t; s.vertexShader = 'uniform float ft;\nvarying float vShade;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; { float x = uv.x, p = x * 9.0 - ft * 4.2; transformed.z += sin(p) * 5.0 * x; transformed.y -= x * x * 3.0; vShade = 0.9 + 0.16 * cos(p) * min(1.0, x * 3.0); }`);
      s.fragmentShader = 'varying float vShade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade;'); };
    const flag = new THREE.PlaneGeometry(W, H, 26, 1).translate(W / 2, TOP + 33, 0), pole = new THREE.CylinderGeometry(0.9, 1.1, 60, 8).translate(0, TOP + 28, 0), steel = new THREE.MeshBasicMaterial({ color: '#e8ebee', fog: false });
    const l = toWorld(LOOP.mid - 40, -100);
    this.places = [[-16, 700, start - 100, start + 760], [l.x, l.z, LOOP.s0 - 260, LOOP.s1 + 120]].map(([x, z, s0, s1]) => { const g = new THREE.Group(); g.add(new THREE.Mesh(flag, mat), new THREE.Mesh(pole, steel)); g.position.set(x, 0, z); g.visible = false; scene.add(g); return { g, s0, s1 }; });
    this.show(null);
  }
  // school: from schools.js, or null for the maple leaf
  show(s, note = '') {
    if (this.key === `${s?.id}${note}`) return; this.key = `${s?.id}${note}`; const q = this.q, w = 512, h = 256, font = (n) => `${n}px "Lilita One", "Arial Black", sans-serif`;
    if (!s) { q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); q.fillStyle = '#d52b1e'; q.fillRect(0, 0, 128, h); q.fillRect(384, 0, 128, h); drawLeaf(q, 256, 132, 88, '#d52b1e'); }
    else {
      q.fillStyle = s.bg; q.fillRect(0, 0, w, h); q.strokeStyle = s.fg; q.lineWidth = 10; q.strokeRect(14, 14, w - 28, h - 28); q.fillStyle = s.fg; q.textAlign = 'center'; q.textBaseline = 'middle';
      q.font = font(118); const k = Math.min(1, 440 / q.measureText(s.short).width); q.font = font(Math.max(46, 118 * k)); q.fillText(s.short, w / 2, 122, 450); q.font = font(34); q.fillText(note, w / 2, 208, 440);
    }
    this.map.needsUpdate = true;
  }
  // turned so that it can be read from where you are
  draw(time, s, cam) { this.time.value = time; for (const p of this.places) { p.g.visible = s > p.s0 && s < p.s1; if (p.g.visible) p.g.rotation.y = Math.atan2(cam.position.x - p.g.position.x, cam.position.z - p.g.position.z); } }
}
