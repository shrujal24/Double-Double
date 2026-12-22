// Wanted level and police chase. Knocking people and vehicles flying raises your heat; heat turns into
// 1-5 stars; each star puts another cruiser on your tail. Stay well ahead of them for a while to lose
// a star. If a cruiser catches you, you're BUSTED: you lose speed and points and the heat resets.
import { toWorld, LANES, ROAD_HALF } from './track.js';
import * as M from './models.js';

const STAR_AT = [1, 4, 8, 13, 20];
const HEAT = { cyclist: 1, courier: 1, moped: 1, dcar: 1.5, streetcar: 2, ctrain: 2, plow: 1.5, police: 3 };

export class Police {
  constructor(scene) { this.scene = scene; this.cops = []; this.reset(); }
  reset() {
    for (const c of this.cops || []) this.scene.remove(c.obj);
    this.cops = []; this.heat = 0; this.stars = 0; this.evadeT = 0; this.spawnT = 0; this.bustT = 0; this.flash = 0;
  }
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
  update(dt, p, vmax, fly, events, time) {
    // flash every cruiser's light bar together (shared materials)
    this.flash += dt * 7;
    const on = Math.sin(this.flash) > 0;
    M.POLICE_LIGHTS.red.color.set(on ? '#ff2020' : '#3a0000');
    M.POLICE_LIGHTS.blue.color.set(on ? '#000a3a' : '#2050ff');
    this.bustT -= dt;
    // keep the right number of cruisers on your tail
    const want = Math.min(4, this.stars);
    this.spawnT -= dt;
    if (this.cops.length < want && this.spawnT <= 0 && this.bustT <= 0) {
      const obj = M.policeCar(); this.scene.add(obj);
      const lane = LANES[(Math.random() * 4) | 0];
      this.cops.push({ obj, s: p.s - 150 - Math.random() * 40, d: lane, v: Math.max(p.v, 30), y: 0, vy: 0, air: false });
      this.spawnT = 4;
      if (this.cops.length === 1) events.push({ type: 'police' });
    }
    let nearest = Infinity;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i];
      const gap = p.s - c.s;
      // chase speed grows with the stars; boosting still gets you away
      let vt = vmax * (0.97 + this.stars * 0.055);
      if (gap < 25) vt = Math.min(vt, p.v + 6);
      if (gap < -20) vt = p.v * 0.7; // overshot you: back off
      c.v += Math.max(-25 * dt, Math.min(22 * dt, vt - c.v));
      const td = gap < 45 ? p.d : LANES.reduce((a, b) => (Math.abs(b - p.d) < Math.abs(a - p.d) ? b : a));
      c.d += Math.max(-7 * dt, Math.min(7 * dt, td - c.d));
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
      const w = toWorld(c.s, c.d);
      c.obj.position.set(w.x, y, w.z);
      c.obj.rotation.y = w.h - Math.atan2(td - c.d, Math.max(c.v, 6)) * 0.4;
      if (gap > 0) nearest = Math.min(nearest, gap);
      // contact with the player
      const ds = p.s - c.s, dd = Math.abs(p.d - c.d);
      if (Math.abs(ds) < (p.len + 4.4) / 2 && dd < (p.wid + 1.9) / 2 && Math.abs(p.y - y) < 1.5) {
        if (ds < 0 && p.v > c.v + 6) { // you rear-ended a cruiser: it goes flying
          events.push({ type: 'copYeet', obj: c.obj, v: p.v, d: c.d, s: c.s }); this.cops.splice(i, 1);
          this.knock('police', false);
        } else if (this.bustT <= 0) {
          events.push({ type: 'busted' }); this.bust(); return;
        }
      }
      if (gap > 520) this.remove(i);
    }
    // evading: stay well clear of the cruisers (or have none in sight) for a while to drop a star
    if (this.stars > 0) {
      if (nearest > 170) this.evadeT += dt; else this.evadeT = Math.max(0, this.evadeT - dt * 0.5);
      if (this.evadeT > 7) { this.evadeT = 0; this.dropStar(); events.push({ type: 'evade', stars: this.stars }); }
    }
  }
  dropStar() {
    this.stars = Math.max(0, this.stars - 1);
    this.heat = this.stars ? STAR_AT[this.stars - 1] : 0;
    while (this.cops.length > Math.min(4, this.stars)) this.remove(this.cops.length - 1);
  }
  remove(i) { this.scene.remove(this.cops[i].obj); this.cops.splice(i, 1); }
  bust() {
    for (let i = this.cops.length - 1; i >= 0; i--) this.remove(i);
    this.heat = 0; this.stars = 0; this.evadeT = 0; this.bustT = 6;
  }
  nearestGap(s) { let n = Infinity; for (const c of this.cops) n = Math.min(n, Math.abs(s - c.s)); return n; }
}
