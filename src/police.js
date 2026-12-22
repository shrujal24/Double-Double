// Wanted level and police chase. Knocking people and vehicles flying raises your heat; heat turns into
// 1-5 stars; each star puts another cruiser on your tail. A chase has three parts: they show up far
// behind and close in, they sit on your tail for a while, then one at a time they try to ram you.
// Every ram fills the capture meter and knocks the cruiser back, so there is always a moment to run;
// the meter drains as soon as you have space. BUSTED only when it is full. Get clear to lose a star.
import { copHandle } from './traffic.js';
import { toWorld, slopeAt, LANES, ROAD_HALF } from './track.js';
import * as THREE from 'three';
import * as M from './models.js';
import { getProto, makeHandle } from './instancer.js';
import { setYaw } from './matrix.js';
import { blink } from './surface.js';

// 5-star police helicopter with a searchlight
function buildHeli() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshLambertMaterial({ color: '#1b2a4a' }));
  body.scale.set(1.3, 1.15, 2.4); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshLambertMaterial({ color: '#f4f4f4' }));
  belly.scale.set(1.32, 0.6, 2.2); belly.position.y = -0.45; g.add(belly);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshLambertMaterial({ color: '#8fc1e3' }));
  glass.scale.set(1.05, 0.8, 1.2); glass.position.set(0, 0.25, 1.35); g.add(glass);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 4.2), body.material); boom.position.set(0, 0.3, -3.6); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.8), body.material); fin.position.set(0, 0.9, -5.5); g.add(fin);
  for (const x of [-0.9, 0.9]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.4), new THREE.MeshLambertMaterial({ color: '#222' })); sk.position.set(x, -1.35, 0); g.add(sk); }
  const rotor = new THREE.Group(); rotor.position.y = 1.35; g.add(rotor);
  for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 11), new THREE.MeshLambertMaterial({ color: '#111' })); b.rotation.y = r; rotor.add(b); }
  const tail = new THREE.Group(); tail.position.set(0.2, 0.9, -5.5); g.add(tail);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.18), new THREE.MeshLambertMaterial({ color: '#111' })); tail.add(tb);
  const lr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), M.POLICE_LIGHTS.red); lr.position.set(-0.4, 1.1, 0); g.add(lr);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), M.POLICE_LIGHTS.blue); lb.position.set(0.4, 1.1, 0); g.add(lb);
  // searchlight beam (apex at the heli) and the bright spot on the road
  const cg = new THREE.ConeGeometry(1, 1, 20, 1, true); cg.translate(0, -0.5, 0); cg.rotateX(Math.PI);
  const beam = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2;
  return { g, rotor, tail, beam, spot };
}
const _w = {}, _up = new THREE.Vector3(0, 1, 0), _dir = new THREE.Vector3();

const STAR_AT = [1, 4, 8, 13, 20];
const FOLLOW = 26;            // metres behind you while they only follow
const PATIENCE = 8;           // seconds a cruiser follows before its first ram
const RAM = 0.3;              // capture meter filled by one ram
const BOXED = 0.2;            // and per second with a cruiser on your bumper while you crawl
const CLEAR = 110, CLEAR_T = 4.5; // this far ahead for this long loses a star
const HEAT = { cyclist: 1, courier: 1, moped: 1, dcar: 1.5, streetcar: 2, ctrain: 2, plow: 1.5, police: 3 };

export class Police {
  constructor(scene) { this.scene = scene; this.cops = []; this.reset(); }
  reset() {
    this.removeHeli();
    this.cops = []; this.heat = 0; this.stars = 0; this.evadeT = 0; this.spawnT = 0; this.bustT = 0; this.flash = 0;
    this.capture = 0; this.ramT = 0;
  }
  // a race that starts with the police already looking for you
  start(stars) { this.stars = stars; this.heat = STAR_AT[stars - 1]; }
  starsFor(h) { let n = 0; for (const t of STAR_AT) if (h >= t) n++; return n; }

  // a knock happened: returns true if the wanted level went up
  knock(kind, swarm) {
    const add = HEAT[kind];
    if (!add) return false;
    this.heat = Math.min(26, this.heat + add * (swarm ? 0.25 : 1));
    this.evadeT = 0;
    const s = this.starsFor(this.heat), up = s > this.stars;
    this.stars = Math.max(this.stars, s);
    return up;
  }

  // p: player {s,d,v,y,len,wid}; vmax: player's normal top speed; fly: flyovers (for heights & the gap)
  update(dt, p, vmax, fly, events, time, sticky = []) {
    this.bustT -= dt;
    // keep the right number of cruisers on your tail
    const want = Math.min(4, this.stars);
    this.spawnT -= dt;
    if (this.cops.length < want && this.spawnT <= 0 && this.bustT <= 0) {
      const lane = LANES[(Math.random() * 4) | 0];
      this.cops.push({ h: copHandle(), s: p.s - 230 - Math.random() * 50, d: lane, v: Math.max(p.v, 30), y: 0, tail: 0, stunT: 0, side: this.cops.length % 2 ? 1 : -1 });
      this.spawnT = 7;
      if (this.cops.length === 1) events.push({ type: 'police' });
    }
    let nearest = Infinity, pressed = false;
    this.ramT -= dt;
    // only one cruiser goes for you at a time: the one that has been on your tail the longest
    let hunter = null;
    if (this.ramT <= 0) for (const c of this.cops) if (c.stunT <= 0 && c.tail > PATIENCE - this.stars && (!hunter || c.tail > hunter.tail)) hunter = c;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i];
      const gap = p.s - c.s;
      c.stunT -= dt;
      if (gap > 0 && gap < 70) c.tail += dt; else if (gap > CLEAR) c.tail = Math.max(0, c.tail - dt * 2);
      const ram = c === hunter, hold = FOLLOW + i * 11;
      // chase speed grows with the stars: clean driving at full speed holds off one or two stars, boosting beats them all
      let vt = vmax * (0.95 + this.stars * 0.035);
      if (gap > 140) vt = Math.max(vt, Math.min(vmax * 1.12, p.v + 14)); // they do catch sight of you
      if (ram) { if (gap < 30) vt = Math.min(vt * 1.05, p.v + 7); }
      else if (gap < hold + 30) vt = Math.min(vt, p.v + (gap - hold) * 0.5);
      // maple syrup on the road glues a cruiser down for a few seconds
      if (!(c.stickT > 0)) for (const z of sticky) if (!z.usedBy?.includes(c) && Math.abs(z.s - c.s) < 4 && Math.abs(z.d - c.d) < 3.2) { (z.usedBy ||= []).push(c); c.stickT = 3.5; c.tail = 0; events.push({ type: 'copStuck' }); break; }
      c.stickT = (c.stickT || 0) - dt; if (c.stickT > 0) { vt = Math.min(vt, p.v * 0.5); c.v = Math.min(c.v, Math.max(vt, c.v - 60 * dt)); }
      if (c.stunT > 0) vt = Math.min(vt, p.v * 0.72);
      if (gap < -8) vt = p.v * 0.7; // overshot you: back off
      c.v += Math.max(-25 * dt, Math.min(22 * dt, Math.max(0, vt) - c.v));
      const near = LANES.reduce((a, b) => (Math.abs(b - p.d) < Math.abs(a - p.d) ? b : a));
      // followers weave from side to side, the one ramming lines up more slowly than you can steer
      const td = ram && gap < 40 ? p.d : near + (gap < 90 ? c.side * (1.6 + Math.sin(time * 0.9 + i * 2) * 0.9) : 0);
      const turn = (ram ? 5.5 : 5) * dt;
      c.d += Math.max(-turn, Math.min(turn, td - c.d));
      c.d = Math.max(-ROAD_HALF + 1.2, Math.min(ROAD_HALF - 1.2, c.d));
      c.s += c.v * dt;
      // flyovers: cruisers either make the jump or drop into the gap
      const fg = fly.gapAt(c.s);
      if (fg && c.fate === undefined) c.fate = c.v > 34 && Math.random() < 0.45;
      if (!fg) c.fate = undefined;
      let y = fly.arcY(c.s);
      if (fg && !c.fate) { c.fall = (c.fall || 0) + dt; y = Math.max(-8, fly.arcY(fg.a + 136) - 30 * c.fall * c.fall); }
      if (c.fall && !fg) { this.remove(i); events.push({ type: 'copDown' }); this.dropStar(); continue; }
      c.y = y;
      c.yaw = -Math.atan2(td - c.d, Math.max(c.v, 6)) * 0.4;
      if (gap > 0) nearest = Math.min(nearest, gap);
      // contact with the player
      const ds = p.s - c.s, dd = Math.abs(p.d - c.d);
      if (Math.abs(ds) < (p.len + 4.4) / 2 && dd < (p.wid + 1.9) / 2 && Math.abs(p.y - y) < 1.5) {
        if (ds < 0 && p.v > c.v + 6) { // you rear-ended a cruiser: it goes flying
          events.push({ type: 'copYeet', h: c.h, v: p.v, d: c.d, s: c.s }); this.cops.splice(i, 1);
          this.knock('police', false);
        } else if (this.bustT <= 0 && c.stunT <= 0) {
          this.capture += RAM; this.ramT = Math.max(3, 5 - this.stars * 0.4); c.stunT = 1.8; c.v = p.v * 0.75; c.s = Math.min(c.s, p.s - (p.len + 4.6) / 2);
          events.push({ type: 'rammed', left: this.capture < 1, pan: Math.sign(c.d - p.d) * 0.4 });
        }
      }
      if (gap > -4 && gap < 13 && p.v < 14 && c.stunT <= 0) pressed = true;
      if (gap > 520) this.remove(i);
    }
    // 5 stars: the helicopter joins in. It hovers over you with a searchlight; only boosting can out-run it.
    if (this.stars >= 5 && !this.heli && this.bustT <= 0) {
      this.heli = buildHeli(); this.heli.s = p.s - 120; this.heli.d = 0;
      this.scene.add(this.heli.g, this.heli.beam, this.heli.spot); events.push({ type: 'heli' });
    }
    if (this.heli && this.stars < 5) this.removeHeli();
    if (this.heli) {
      const hl = this.heli;
      const want = p.s + 6;
      hl.v = Math.min(vmax * 1.06, Math.max(0, (want - hl.s) * 1.5 + p.v * 0.9));
      hl.s += hl.v * dt; hl.d += (p.d * 0.6 + 5 - hl.d) * Math.min(1, dt * 1.5);
      const w = toWorld(hl.s, hl.d), y = 20 + Math.sin(time * 1.3) * 0.8 + p.y + w.y;
      hl.g.position.set(w.x, y, w.z); hl.g.rotation.set(0.12, w.h, Math.sin(time * 0.9) * 0.05);
      hl.rotor.rotation.y += dt * 40; hl.tail.rotation.x += dt * 50;
      // beam from the heli to just behind the truck (or wherever it last saw you)
      hl.lock = p.s - hl.s < 60;
      const t = toWorld(hl.lock ? p.s : hl.s + 25, hl.lock ? p.d : hl.d);
      const ty = t.y + (hl.lock ? p.y : 0); hl.spot.position.set(t.x, ty + 0.06, t.z); hl.spot.scale.setScalar(4.2);
      _dir.set(t.x - w.x, ty - y + 1.4, t.z - w.z);
      const len = _dir.length(); _dir.normalize();
      hl.beam.position.set(w.x, y - 1.4, w.z); hl.beam.quaternion.setFromUnitVectors(_up, _dir); hl.beam.scale.set(4.2, len, 4.2);
      if (hl.lock) nearest = Math.min(nearest, 60); // can't shake the cops while the searchlight is on you
    }

    // the capture meter: rams and being boxed in fill it, open road empties it
    if (this.bustT <= 0 && pressed) this.capture += BOXED * dt;
    else if (this.ramT < 1.6) this.capture = Math.max(0, this.capture - dt * (nearest > 45 ? 0.16 : 0.02));
    if (this.capture >= 1) { events.push({ type: 'busted' }); this.bust(); return; }

    // evading: stay well clear of the cruisers (or have none in sight) for a while to drop a star
    if (this.stars > 0) {
      if (nearest > CLEAR) this.evadeT += dt; else this.evadeT = Math.max(0, this.evadeT - dt * 0.5);
      if (this.evadeT > CLEAR_T) { this.evadeT = 0; this.dropStar(); events.push({ type: 'evade', stars: this.stars }); }
    }
  }
  dropStar() {
    this.stars = Math.max(0, this.stars - 1);
    this.heat = this.stars ? STAR_AT[this.stars - 1] : 0;
    while (this.cops.length > Math.min(4, this.stars)) this.remove(this.cops.length - 1);
  }
  removeHeli() { if (this.heli) { this.scene.remove(this.heli.g, this.heli.beam, this.heli.spot); this.heli = null; } }
  remove(i) { this.cops.splice(i, 1); }
  draw(back, dt, cx, cz, q, dyn) {
    this.flash += dt * 7; blink.value = this.flash;
    const on = Math.sin(this.flash) > 0; M.POLICE_LIGHTS.red.color.set(on ? '#ff2020' : '#3a0000'); M.POLICE_LIGHTS.blue.color.set(on ? '#000a3a' : '#2050ff');
    for (const c of this.cops) { toWorld(c.s - c.v * back, c.d, _w); setYaw(c.h.m, _w.x, _w.y + c.y, _w.z, _w.h + (c.yaw || 0), 1, slopeAt(c.s)); dyn.addOne(c.h, (_w.x - cx) ** 2 + (_w.z - cz) ** 2, q); }
  }
  bust() {
    for (let i = this.cops.length - 1; i >= 0; i--) this.remove(i);
    this.heat = 0; this.stars = 0; this.evadeT = 0; this.bustT = 12; this.capture = 0; this.ramT = 0; this.removeHeli();
  }
  nearestGap(s) { let n = Infinity; for (const c of this.cops) n = Math.min(n, Math.abs(s - c.s)); return n; }
}
