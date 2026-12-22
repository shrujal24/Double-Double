// Motorbikes: the Sorry Boys, a very polite motorcycle club that lets you ride along, and three sport bikes that dare you
// to race them to a flag. Both always start in the same places, so every player (and the Daily Drive) meets them alike.
import { ZONES, LANES, ROAD_HALF, START_S, FINISH_S, toWorld, slopeAt } from './track.js';
import { getProto, makeHandle } from './instancer.js';
import { setYaw } from './matrix.js';
import { box, sign } from './models.js';
import * as THREE from 'three';

const at = (id, off) => ZONES.find((z) => z.id === id).start + off;
export const CLUBS = [at('qew', 40), at('prairies', 20), at('calgary', 1180)];
export const RACES = [at('niagara', 230), at('calgary', 230), at('vancouver', 250)].map((s0) => ({ s0, s1: s0 + 850 }));
export const CRUISERS = 4, SPORTS = 3;
const FORM = [[0, 0], [-7, 1], [-14, 0], [-21, 1], [-28, 0], [-35, 1], [-42, 0], [-49, 1]]; // metres behind the leader, column
const EDGE = ROAD_HALF - 1.2, _w = {};
const go = (v, to, most) => v + Math.max(-most, Math.min(most, to - v));

// tip a drawn bike over to one side, about the line where its tyres touch the road
export function lean(m, a) {
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < 3; i++) { const x = m[i], y = m[4 + i]; m[i] = c * x + s * y; m[4 + i] = c * y - s * x; }
}

export class Bikers {
  constructor() { this.riders = []; this.reset(); }
  reset(s = 0) {
    this.riders.length = 0; this.mode = null; this.t = 0; this.rumble = 0;
    this.clubs = CLUBS.filter((x) => x > s); this.races = RACES.filter((r) => r.s0 > s); this.race = null; this.flag = null;
  }
  get racing() { return this.mode === 'race'; }

  update(dt, p, fly, list, events) {
    this.list = list;
    if (this.mode && this.races.length && p.s > this.races[0].s0 && this.flag === null) { this.riders.length = 0; this.mode = null; } // the next dare does not wait for stragglers
    if (!this.mode) {
      if (this.clubs.length && p.s > this.clubs[0] - 190) this.gather(this.clubs.shift(), p);
      else if (this.races.length && p.s > this.races[0].s0) { const r = this.races.shift(); if (p.s < r.s0 + 300) this.dare(r, p, events); }
    }
    if (!this.riders.length) { this.rumble = 0; this.mode = null; return; }
    this.t += dt; if (this.mode === 'club') this.club(dt, p, events); else this.sprint(dt, p, events);
    let near = 0;
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const r = this.riders[i], was = r.d; r.s += r.v * dt; r.d = go(r.d, Math.max(-EDGE, Math.min(EDGE, r.to)), r.side * dt);
      const turn = (r.d - was) / Math.max(1e-4, dt); r.vd += (turn - r.vd) * Math.min(1, dt * 7);
      const gap = r.s - p.s; near = Math.max(near, 1 - Math.abs(gap) / 90);
      if (Math.abs(gap) < 3.4 && Math.abs(r.d - p.d) < 1.45 && Math.abs((p.y || 0) - fly.arcY(r.s)) < 1.6 && p.v > 4) { this.riders.splice(i, 1); this.bump(r, p, events); continue; }
      if (gap < (this.mode === 'club' ? -70 : -150) || gap > 480 || r.s > FINISH_S - 30) this.riders.splice(i, 1);
    }
    this.rumble = near;
  }
  // keep a bike out of the way of what is on the road in front of it
  dodge(r, list, look) {
    let hit = null;
    for (const e of list) {
      if (e.s < r.s) continue; if (e.s > r.s + look) break;
      if (!e.hit && !e.pickup && !e.ghost && (!e.ground || e.kind === 'pothole') && Math.abs(e.d - r.to) < (e.wid + 1.3) / 2 && e.vs < r.v) { hit = e; break; }
    }
    if (hit) { const a = hit.d - (hit.wid + 2.2) / 2, b = hit.d + (hit.wid + 2.2) / 2; r.to = a < -EDGE ? b : b > EDGE ? a : Math.abs(a - r.d) < Math.abs(b - r.d) ? a : b; r.hold = 0.5; }
    return !!hit;
  }

  // ---------- the club ----------
  gather(s, p) {
    this.mode = 'club'; this.t = 0; this.met = false; this.bond = 0; this.angry = false; this.done = false;
    for (let i = 0; i < FORM.length; i++) this.riders.push({ kind: `biker:${i % CRUISERS}`, i, s: s + 50 + FORM[i][0], d: LANES[0] + FORM[i][1] * 3, to: LANES[0] + FORM[i][1] * 3, v: 48, vd: 0, side: 4, ph: i * 1.7 });
  }
  club(dt, p, events) {
    const lead = this.riders[0], mid = this.riders[this.riders.length >> 1], gap = mid.s - p.s;
    if (!this.met && gap < 45) { this.met = true; this.t = 0; events.push({ type: 'bike', what: 'club' }); }
    const along = this.met && !this.angry && this.t < 7; // they match your speed and make room for you on the right
    if (along && Math.abs(gap) < 34 && p.d > LANES[1] + 0.4) { this.bond += dt; if (this.bond > 4 && !this.done) { this.done = true; events.push({ type: 'bike', what: 'member' }); } }
    const want = along ? Math.max(40, Math.min(100, p.v + (4 - gap) * 0.55)) : this.met && this.t > 7 ? 30 : this.angry ? 66 : 46; // after a while they turn back for a coffee
    for (const r of this.riders) {
      const slot = lead.s + (FORM[r.i][0] - FORM[lead.i][0]);
      r.v = go(r.v, this.angry ? want + (r.i % 3) * 9 : want + (r === lead ? 0 : (slot - r.s) * 0.8), 26 * dt);
      if (!this.angry) r.to = LANES[0] + FORM[r.i][1] * 3 + Math.sin(this.t * 0.9 + r.i * 0.5) * 0.35;
      else if ((r.flee = (r.flee ?? 0) - dt) < 0) { r.flee = 0.5 + (r.i % 3) * 0.2; r.to = (r.i % 2 ? 1 : -1) * (3 + ((r.i * 37) % 5)); r.side = 9; }
    }
  }

  // ---------- the race ----------
  dare(race, p, events) {
    this.mode = 'race'; this.race = race; this.t = 0; this.place = 1; this.out = 0; this.flag = race.s1;
    [[-34, LANES[0]], [-40, LANES[3]], [-48, LANES[1]]].forEach(([b, d], i) => this.riders.push({ kind: `racer:${i}`, i, s: p.s + b, d, to: d, v: p.v + 14, vd: 0, side: 9, ph: i * 2.1, hold: 0 }));
    events.push({ type: 'bike', what: 'dare' });
  }
  sprint(dt, p, events) {
    const racing = this.flag !== null; let ahead = 0;
    for (const r of this.riders) {
      const gap = r.s - p.s; if (racing ? gap > 0 : r.beat) ahead++;
      // about as fast as you without a boost; the leader waits a little and the last one hurries a little, so it stays close
      const pace = [83, 80.5, 78][r.i] + Math.sin(this.t * 0.8 + r.ph) * 5, want = !racing ? 44 : gap > 26 ? Math.min(pace, p.v + 3) : gap < -22 ? Math.max(pace, Math.min(106, p.v + 7)) : pace;
      r.v = go(r.v, Math.max(34, want), 32 * dt);
      if ((r.hold -= dt) < 0 && !this.dodge(r, this.list, 55)) { r.hold = 0.7 + ((r.i * 7 + (this.t * 3 | 0)) % 5) * 0.2; r.to = LANES[(r.i * 2 + ((this.t / 1.6) | 0)) % 4] + (r.i - 1) * 0.7; if (Math.abs(r.to - p.d) < 2 && Math.abs(gap) < 22) r.to += r.d > p.d ? 2.4 : -2.4; }
    }
    this.place = ahead + 1; this.left = Math.max(0, this.flag - p.s);
    if (!racing) return;
    for (const r of this.riders) if (r.s >= this.flag) r.beat = true;
    if (p.s >= this.flag) { this.flag = null; events.push({ type: 'bike', what: 'result', place: 1 + this.riders.filter((r) => r.beat).length, all: 1 + this.riders.length }); }
    else if (this.riders.length === 0 || this.riders.every((r) => r.s - p.s > 170)) { this.flag = null; events.push({ type: 'bike', what: 'gone' }); }
  }
  bump(r, p, events) {
    events.push({ type: 'bike', what: 'hit', club: this.mode === 'club', h: r.h, s: r.s, d: r.d });
    if (this.mode === 'club' && !this.angry) { this.angry = true; events.push({ type: 'bike', what: 'scatter' }); }
    if (this.mode === 'race' && !this.riders.length && this.flag !== null) { this.flag = null; events.push({ type: 'bike', what: 'last' }); }
  }

  draw(back, time, fly, cx, cz, q, dyn) {
    for (const r of this.riders) {
      if (!r.h) { const proto = getProto(r.kind); if (!proto) continue; r.h = makeHandle(proto); }
      const s = r.s - r.v * back; toWorld(s, r.d - r.vd * back, _w);
      const y = fly.arcY(s); setYaw(r.h.m, _w.x, _w.y + y, _w.z, _w.h - Math.atan2(r.vd, Math.max(r.v, 12)) * 0.9, 1.14, y ? (fly.arcY(s + 1) - fly.arcY(s - 1)) / 2 : slopeAt(s));
      lean(r.h.m, Math.max(-0.6, Math.min(0.6, r.vd * 0.062)) + Math.sin(time * 1.7 + r.ph) * 0.012);
      dyn.addOne(r.h, (_w.x - cx) ** 2 + (_w.z - cz) ** 2, q);
    }
    if (this.race && this.race.s1 > START_S) { // the arch at the end of the race
      const g = getProto('bikeflag'); if (!g) return; if (!this.gate) this.gate = makeHandle(g);
      toWorld(this.race.s1, 0, _w); setYaw(this.gate.m, _w.x, _w.y + fly.arcY(this.race.s1), _w.z, _w.h, 1); dyn.addOne(this.gate, (_w.x - cx) ** 2 + (_w.z - cz) ** 2, q);
    }
  }
}

// a chequered banner across the road
export function bikeFlag() {
  const g = new THREE.Group(), W = ROAD_HALF * 2 + 3;
  for (const x of [-W / 2, W / 2]) { box(g, 0.34, 7.6, 0.34, '#c8102e', x, 3.8, 0); box(g, 1.1, 0.3, 1.1, '#2a2d31', x, 0.15, 0); }
  box(g, W, 0.16, 0.3, '#2a2d31', 0, 7.5, 0); box(g, W, 1.9, 0.1, '#fff4dc', 0, 6.4, 0);
  const n = 24, c = W / n; for (const face of [-0.06, 0.06]) for (const row of [0, 1, 4, 5]) for (let i = 0; i < n; i++) if ((i + row) % 2) box(g, c, 0.24, 0.02, '#17191b', -W / 2 + (i + 0.5) * c, 5.6 + row * 0.24 + (row > 3 ? 0.36 : 0), face);
  for (const [z, ry] of [[-0.09, Math.PI], [0.09, 0]]) sign(g, ['BIKE RACE FINISH'], '#c8102e', '#fff4dc', 7.6, 0, 6.4, z, ry, { w: 1024, h: 108 });
  return g;
}
