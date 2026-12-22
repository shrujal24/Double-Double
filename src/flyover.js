// Broken flyovers: the whole road climbs onto an unfinished overpass with a missing span.
// Hit the kicker fast enough to jump the gap, or drop into it. Spawned ahead of the player at
// race time (first one about 12 s in, then every 30 s) and thrown away once passed.
import * as THREE from 'three';
import { toWorld, frame, ROAD_HALF } from './track.js';
import { signTexture } from './textures.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import * as M from './models.js';

export const H = 6;                        // deck height
// layout, metres from the start of the up-ramp
const UP = 70, DECK1 = 120, KICK = 136, GAP = 158, DECK2 = 205, LEN = 275, KICK_H = 1.7;
export const FLY_LEN = LEN;
const W = ROAD_HALF * 2 + 1.2;

const smooth = (t) => t * t * (3 - 2 * t);
// height and slope of the drivable surface at offset x (null = the gap)
function surface(x) {
  if (x < 0 || x > LEN) return { h: 0, k: 0 };
  if (x < UP) { const t = x / UP; return { h: H * smooth(t), k: (H * 6 * t * (1 - t)) / UP }; }
  if (x < DECK1) return { h: H, k: 0 };
  if (x < KICK) { const t = (x - DECK1) / (KICK - DECK1); return { h: H + KICK_H * t * t, k: (2 * KICK_H * t) / (KICK - DECK1) }; }
  if (x < GAP) return null;
  if (x < DECK2) return { h: H, k: 0 };
  const t = (x - DECK2) / (LEN - DECK2); return { h: H * (1 - smooth(t)), k: -(H * 6 * t * (1 - t)) / (LEN - DECK2) };
}

const mats = {
  slab: new THREE.MeshLambertMaterial({ color: '#b8b2a7' }),
  top: new THREE.MeshLambertMaterial({ color: '#5d6066' }),
  paint: new THREE.MeshLambertMaterial({ color: '#f2f0e6' }),
  rebar: new THREE.MeshLambertMaterial({ color: '#6b4a32' }),
};
let stripeMat = null;
function stripes() {
  if (stripeMat) return stripeMat;
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#ffc400'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#1b1b1b';
  for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  stripeMat = new THREE.MeshLambertMaterial({ map: t });
  return stripeMat;
}
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function boxAt(list, s, d, y, w, h, l, pitch = 0, yawAdd = 0) {
  const f = toWorld(s, d);
  _e.set(-pitch, f.h + yawAdd, 0); _q.setFromEuler(_e);
  _m.compose(_p.set(f.x, y, f.z), _q, _s.set(w, h, l));
  list.push(BOXG.clone().applyMatrix4(_m));
}

export class Flyovers {
  constructor(scene, jobs) { this.scene = scene; this.jobs = jobs; this.list = []; }
  reset() { this.jobs.cancel((k) => k.startsWith('fly:')); for (const f of this.list) this.dispose(f); this.list = []; }
  dispose(f) {
    this.scene.remove(f.obj);
    f.obj.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
  }

  // world-space height of the road (and whether it is solid) at s
  at(s) {
    for (const f of this.list) { const x = s - f.a; if (x >= 0 && x <= LEN) return surface(x); }
    return { h: 0, k: 0 };
  }
  // the arc rivals and police follow over the gap
  arcY(s) {
    for (const f of this.list) {
      const x = s - f.a;
      if (x >= KICK && x < GAP) { const t = (x - KICK) / (GAP - KICK); return H + KICK_H * (1 - t) + Math.sin(t * Math.PI) * 2.6; }
      if (x >= 0 && x <= LEN) return surface(x).h;
    }
    return 0;
  }
  gapAt(s) { for (const f of this.list) { const x = s - f.a; if (x >= KICK && x < GAP) return f; } return null; }
  covers(s0, s1) { return this.list.some((f) => s1 > f.a - 20 && s0 < f.a + LEN + 20); }
  gapEnd(f) { return f.a + GAP; }

  // the road surface exists at once; the concrete is modelled over the next few frames, long before you arrive
  spawn(a) {
    const f = { a, obj: new THREE.Group(), cups: [] };
    this.list.push(f); this.scene.add(f.obj);
    this.jobs.add('fly:' + a, 1, () => this.build(f));
    return f;
  }
  * build(f) {
    const a = f.a;
    const slab = [], top = [], paint = [], bars = [], rebar = [];
    for (let x = 0; x < LEN; x += 3) {
      const x1 = Math.min(LEN, x + 3), xm = (x + x1) / 2;
      if (!((x / 3) % 12)) yield;
      if (xm >= KICK && xm < GAP) continue;
      const sf = surface(xm); if (!sf) continue;
      const pitch = Math.atan(sf.k), y = sf.h;
      boxAt(slab, a + xm, 0, y - 0.55, W, 1.0, 3.15, pitch);
      boxAt(top, a + xm, 0, y - 0.02, W - 0.6, 0.06, 3.1, pitch);
      if ((x / 3) % 3 === 0) for (const d of [-2.2 * 2, 0, 2.2 * 2]) boxAt(paint, a + xm, d === 0 ? 0 : d, y + 0.02, d === 0 ? 0.25 : 0.14, 0.02, 2.2, pitch);
      for (const sd of [-1, 1]) boxAt(bars, a + xm, sd * (W / 2 - 0.25), y + 0.45, 0.5, 0.9, 3.12, pitch);
      // pillars under the deck
      if (x % 21 === 0 && sf.h > 1.6) for (const d of [-6.5, 0, 6.5]) { boxAt(slab, a + xm, d, (sf.h - 1) / 2, 1.1, sf.h - 1, 1.1); }
      if (x % 21 === 0 && sf.h > 1.6) boxAt(slab, a + xm, 0, sf.h - 1.25, W - 1, 0.6, 1.6);
    }
    // the broken edges: jagged chunks and bent rebar sticking out over the gap
    for (const [edge, dir] of [[KICK, 1], [GAP, -1]]) {
      const sf = surface(edge + (dir > 0 ? -0.5 : 0.5)), y = sf.h;
      for (let d = -W / 2 + 1; d < W / 2 - 0.5; d += 1.4) {
        const len = 0.4 + Math.random() * 1.3;
        boxAt(slab, a + edge + dir * len / 2, d, y - 0.4 - Math.random() * 0.3, 1.2, 0.7, len, 0, (Math.random() - 0.5) * 0.4);
        if (Math.random() < 0.7) boxAt(rebar, a + edge + dir * (len + 0.6), d + 0.3, y - 0.45, 0.06, 0.06, 1.6 + Math.random(), (Math.random() - 0.3) * 0.6 * dir);
      }
    }
    yield;
    const g = f.obj;
    const add = (list, mat, shadow) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = shadow; m.receiveShadow = true; m.userData.own = true; g.add(m); for (const x of list) x.dispose(); };
    add(slab, mats.slab, true); yield; add(top, mats.top, false); add(paint, mats.paint, false); add(bars, stripes(), true); add(rebar, mats.rebar, false);
    // signs: a joke progress sign at the foot of the ramp and a warning before the gap
    const sign = (lines, bg, fg, s, y, w) => {
      const st = signTexture(lines, bg, fg, { w: 512, h: 160, border: fg });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w / st.aspect), new THREE.MeshBasicMaterial({ map: st.tex, side: THREE.DoubleSide, fog: true }));
      p.userData.own = true; const f = toWorld(s, -ROAD_HALF + 2.5); p.position.set(f.x, y, f.z); p.rotation.y = f.h + Math.PI; g.add(p);
      const post = new THREE.Mesh(BOXG, mats.rebar); post.scale.set(0.15, y, 0.15); post.position.set(f.x, y / 2, f.z); g.add(post);
    };
    sign(['CROSSTOWN FLYOVER', '2011 · 2015 · 2020 · SOON'], '#ffc400', '#1b1b1b', a - 30, 4.2, 6);
    sign(['BRIDGE OUT', 'FLOOR IT!'], '#d62828', '#ffffff', a + DECK1 - 25, H + 3.2, 4.5);
    // three coffees hanging over the gap: grab them mid-air
    yield;
    const cups = f.cups;
    for (let i = 0; i < 3; i++) {
      const c = M.coffeeCup(); const s = a + KICK + (GAP - KICK) * (0.25 + i * 0.25), d = [-4.4, 0, 4.4][(Math.random() * 3) | 0];
      const y = H + KICK_H + 2.2 + Math.sin((0.25 + i * 0.25) * Math.PI) * 1.4;
      const f = toWorld(s, d); c.position.set(f.x, y, f.z); g.add(c); cups.push({ obj: c, s, d, y, got: false });
    }
  }

  update(p, events, time) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      for (const c of f.cups) {
        if (c.got) continue;
        c.obj.rotation.y = time * 2.5;
        if (Math.abs(c.s - p.s) < 2.6 && Math.abs(c.d - p.d) < 2 && Math.abs(c.y - (p.y + 1)) < 2.4) { c.got = true; c.obj.visible = false; events.push({ type: 'pickup', kind: 'coffee', air: true }); }
      }
      if (p.s > f.a + LEN + 150) { this.dispose(f); this.list.splice(i, 1); }
    }
  }
}
export const FLY = { UP, DECK1, KICK, GAP, DECK2, LEN, KICK_H };
