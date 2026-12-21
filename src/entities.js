// Everything that moves or can be hit: rivals, traffic, cyclists, couriers, geese, cones, pickups...
import * as THREE from 'three';
import { ZONES, zoneAt, toWorld, rng, ROAD_HALF, BIKE_LANE_D, LANES, START_S, FINISH_S } from './track.js';
import * as M from './models.js';
import { model } from './assets.js';

export const RIVALS = [
  { name: 'Poutine Pierre', color: '#1a5fb4', roof: 'hockey', skill: 0.95 },
  { name: 'Moose McGee', color: '#2e7d32', roof: 'canoe', skill: 0.92 },
  { name: 'Sorry Sam', color: '#ffbe0b', roof: 'skis', skill: 0.9 },
  { name: 'Hoser Hank', color: '#8338ec', roof: 'tree', skill: 0.88 },
  { name: 'Timbit Tina', color: '#ff6b9d', roof: 'kayak', skill: 0.86 },
  { name: 'Double-D Dave', color: '#6d4c41', roof: 'bike', skill: 0.84 },
  { name: 'Eh-Team Ana', color: '#00b4d8', roof: 'none', skill: 0.82 },
];

const COURIERS = [
  { name: 'Skip the Dashes', color: '#ff6a00' },
  { name: 'DoorDosh', color: '#e4002b' },
  { name: 'Ubr Yeets', color: '#06c167' },
  { name: 'Instacrt', color: '#43b02a' },
];

// kind -> size (len along road, width) and behaviour
const KINDS = {
  cyclist: { len: 1.8, wid: 0.8, light: true, pts: 150, label: 'CYCLIST!' },
  courier: { len: 1.8, wid: 0.9, light: true, pts: 200, label: 'DELIVERY YEET!' },
  cone: { len: 0.7, wid: 0.7, light: true, pts: 50, label: 'CONE!' },
  goose: { len: 0.9, wid: 0.7, light: true, pts: 120, label: 'HONK!' },
  raccoon: { len: 1.1, wid: 0.6, light: true, pts: 180, label: 'TRASH PANDA!' },
  hay: { len: 1.4, wid: 1.4, light: true, pts: 80, label: 'YEEHAW!' },
  couch: { len: 1.0, wid: 2.2, light: true, pts: 250, label: 'MOVING DAY!' },
  moose: { len: 3.0, wid: 1.4, heavy: true, label: 'MOOSE WINS' },
  streetcar: { len: 15, wid: 2.6, heavy: true, label: 'SORRY!' },
  bus: { len: 12, wid: 2.6, heavy: true, label: 'SORRY!' },
  plow: { len: 8, wid: 3.4, heavy: true, label: 'SORRY!' },
  pothole: { len: 2.2, wid: 2.2, ground: true },
  ice: { len: 14, wid: 6, ground: true },
  puddle: { len: 4, wid: 3.5, ground: true },
  coffee: { len: 1.6, wid: 1.6, pickup: true },
  timbits: { len: 1.6, wid: 1.6, pickup: true },
};

export class Entities {
  constructor(scene, quality) {
    this.scene = scene;
    this.q = quality;
    this.list = [];
    this.flying = [];
    this.rivals = [];
    this.groundMats = {
      pothole: new THREE.MeshBasicMaterial({ color: '#2a2a2a', transparent: true, opacity: 0.9 }),
      ice: new THREE.MeshPhongMaterial({ color: '#cfefff', transparent: true, opacity: 0.55, shininess: 120, specular: '#ffffff' }),
      puddle: new THREE.MeshPhongMaterial({ color: '#6f8fa8', transparent: true, opacity: 0.7, shininess: 100 }),
    };
  }

  reset() {
    for (const e of this.list) if (e.obj) this.scene.remove(e.obj);
    for (const f of this.flying) this.scene.remove(f.obj);
    for (const r of this.rivals) this.scene.remove(r.obj);
    this.list = []; this.flying = []; this.rivals = [];
    this.spawnAll();
    RIVALS.forEach((cfg, i) => {
      const obj = M.rivalCar(cfg.color, cfg.roof, this.q.labels ? cfg.name : '');
      this.scene.add(obj);
      // nobody lines up beside you: the pack is already spread out down the road ahead
      const col = [1, 3, 0, 2, 1, 3, 2][i % 7];
      this.rivals.push({ ...cfg, obj, s: START_S + 45 + i * 55, d: LANES[col], v: 0, lane: col, targetD: LANES[col], bump: 0, done: false, finishTime: 0 });
    });
  }

  spawnAll() {
    const r = rng(4242);
    const add = (kind, s, d, extra = {}) => this.list.push({ kind, s, d, vs: 0, vd: 0, obj: null, hit: false, ...KINDS[kind], ...extra });
    for (const z of ZONES) {
      const s0 = Math.max(z.start + 30, START_S + 140), s1 = Math.min(z.end - 10, FINISH_S - 60);
      const city = !!z.city;
      for (let s = s0; s < s1; s += 18 + r() * 30) {
        const roll = r();
        const side = r() < 0.5 ? -1 : 1;
        const lane = LANES[(r() * 4) | 0];
        if (z.id === 'niagara') {
          if (roll < 0.25) add('cyclist', s, side * BIKE_LANE_D, { vs: 4 + r() * 3, color: pick(r, ['#e63946', '#3a86ff', '#ffbe0b', '#2ec4b6']) });
          else if (roll < 0.38) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          else if (roll < 0.46) add('bus', s, LANES[(r() * 4) | 0], { vs: 11, color: '#c8102e', label: 'FALLS TOUR', brand: 'WEGO-ISH' });
          else if (roll < 0.66) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (roll < 0.78) for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
          else if (roll < 0.86) add('courier', s, side * BIKE_LANE_D, { vs: 7, courier: pick(r, COURIERS) });
        } else if (z.id === 'qew') {
          if (roll < 0.3) add('bus', s, LANES[(r() * 4) | 0], { vs: 16, color: '#1f8a4c', label: 'GO 12', go: true });
          else if (roll < 0.45) for (let i = 0; i < 5; i++) add('cone', s + i * 3, lane);
          else if (roll < 0.6) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (roll < 0.7) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          s += 15;
        } else if (z.id === 'toronto') {
          if (roll < 0.25) add('cyclist', s, side * BIKE_LANE_D, { vs: 5 + r() * 3, color: pick(r, ['#e63946', '#3a86ff', '#ffbe0b']) });
          else if (roll < 0.45) add('courier', s, side * BIKE_LANE_D, { vs: 7 + r() * 3, courier: pick(r, COURIERS) });
          else if (roll < 0.53) add('raccoon', s, -side * 12.5, { vd: side * (5 + r() * 2), trigger: 45 });
          else if (roll < 0.6) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          else if (roll < 0.63) add('streetcar', s, LANES[r() < 0.5 ? 1 : 2], { vs: 11 });
          else if (roll < 0.67) add('bus', s, LANES[(r() * 4) | 0], { vs: 13, color: '#1f8a4c', label: 'GO 40', go: true });
          else if (roll < 0.76) add('pothole', s, lane);
          else if (roll < 0.86) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
        } else if (z.id === 'montreal') {
          if (roll < 0.32) add('cyclist', s, side * BIKE_LANE_D, { vs: 5 + r() * 3, color: pick(r, ['#c8102e', '#1a5fb4', '#fff', '#2a9d8f']), bixi: true });
          else if (roll < 0.45) add('courier', s, side * BIKE_LANE_D, { vs: 7 + r() * 3, courier: pick(r, COURIERS) });
          else if (roll < 0.62) { const n = 4 + ((r() * 6) | 0); for (let i = 0; i < n; i++) add('cone', s + i * 2.5, lane + Math.sin(i) * 1.2); }
          else if (roll < 0.7) add('couch', s, lane);
          else if (roll < 0.79) add('bus', s, LANES[(r() * 4) | 0], { vs: 12, color: '#1a5fb4', label: 'STM 747' });
          else if (roll < 0.86) add('pothole', s, lane);
          else add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
        } else if (z.id === 'calgary') {
          if (roll < 0.15) add('cyclist', s, side * BIKE_LANE_D, { vs: 4 + r() * 2, color: '#ffd23f' });
          else if (roll < 0.3) add('hay', s, lane);
          else if (roll < 0.42) add('ice', s, lane);
          else if (roll < 0.5) add('plow', s, LANES[(r() * 4) | 0], { vs: 10 });
          else if (roll < 0.56) add('moose', s, lane, { vd: 0.4 * side });
          else if (roll < 0.66) add('courier', s, side * BIKE_LANE_D, { vs: 6, courier: pick(r, COURIERS) });
          else if (roll < 0.76) add('pothole', s, lane);
          else if (roll < 0.88) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
        } else if (z.id === 'vancouver') {
          if (roll < 0.25) add('cyclist', s, side * BIKE_LANE_D, { vs: 5 + r() * 3, color: pick(r, ['#2a9d8f', '#ffd23f', '#ff6b9d']) });
          else if (roll < 0.42) add('courier', s, side * BIKE_LANE_D, { vs: 7 + r() * 3, courier: pick(r, COURIERS) });
          else if (roll < 0.55) add('puddle', s, lane);
          else if (roll < 0.62) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          else if (roll < 0.68) add('bus', s, LANES[(r() * 4) | 0], { vs: 12, color: '#0b7a75', label: '99 B-LINE', brand: 'COAST' });
          else if (roll < 0.76) add('raccoon', s, -side * 12.5, { vd: side * 5, trigger: 45 });
          else if (roll < 0.88) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
        } else {
          // highways: fewer things, geese and moose and pickups
          if (z.id === 'hwy401' && roll > 0.85) add('bus', s, LANES[(r() * 4) | 0], { vs: 16, color: '#1f8a4c', label: 'GO 401', go: true });
          else if (roll < 0.15) for (let i = 0; i < 6; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.5 * side, honk: true });
          else if (roll < 0.25 && z.id !== 'hwy401') add('moose', s, lane, { vd: 0.4 * side });
          else if (roll < 0.35 && z.id === 'rockies') add('ice', s, lane);
          else if (roll < 0.5) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (roll < 0.6) for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
          if (!city) s += 20;
        }
      }
    }
    this.list.sort((a, b) => a.s - b.s);
  }

  makeObj(e) {
    let o;
    switch (e.kind) {
      case 'cyclist': o = M.cyclist(e.color, e.bixi ? '#c8102e' : '#2bb3a0'); break;
      case 'courier': o = M.cyclist(e.courier.color, '#333', e.courier); break;
      case 'cone': o = M.trafficCone(); break;
      case 'goose': o = M.goose(); break;
      case 'raccoon': o = M.raccoon(); break;
      case 'hay': o = M.hayBale(); break;
      case 'couch': o = M.couch(); break;
      case 'moose': o = M.moose(); break;
      case 'streetcar': o = M.streetcar(); break;
      case 'bus': o = (e.go ? model('bus_go') : e.brand !== 'TTC' ? model('bus_city') : null) || M.bus(e.color, e.label, e.go, e.brand); break;
      case 'plow': o = M.snowplow(); break;
      case 'coffee': o = M.coffeeCup(); break;
      case 'timbits': o = M.timbits(); break;
      default: {
        o = new THREE.Mesh(e.kind === 'pothole' ? new THREE.CircleGeometry(1, 12) : new THREE.PlaneGeometry(1, 1), this.groundMats[e.kind]);
        o.rotation.order = 'YXZ';
        o.userData.flat = true;
        o.scale.set(e.wid / (e.kind === 'pothole' ? 2 : 1), e.len / (e.kind === 'pothole' ? 2 : 1), 1);
      }
    }
    this.scene.add(o);
    return o;
  }

  // Player state p: {s, d, v}. Returns events array.
  update(dt, p, time, events) {
    const near0 = p.s - 60, near1 = p.s + this.q.entityView;
    for (const e of this.list) {
      if (e.s > near1 + 200) break;
      if (e.hit) continue;
      // trigger-based movers (raccoons dart only when you approach)
      if (e.trigger) { if (e.s - p.s < e.trigger) e.moving = true; }
      else e.moving = true;
      if (e.moving) {
        e.s += e.vs * dt; e.d += e.vd * dt;
        if (e.honk && Math.abs(e.d) > ROAD_HALF - 1) e.vd *= -1;
        if (e.kind === 'moose' && Math.abs(e.d) > ROAD_HALF - 3) e.vd *= -1;
        if (e.kind === 'raccoon' && Math.abs(e.d) > 14) e.hit = true, e.gone = true;
      }
      const vis = e.s > near0 && e.s < near1;
      if (vis && !e.obj) e.obj = this.makeObj(e);
      if (!vis && e.obj) { this.scene.remove(e.obj); e.obj = null; }
      if (e.obj) {
        const w = toWorld(e.s, e.d);
        if (e.obj.userData.flat) {
          e.obj.position.set(w.x, e.kind === 'ice' ? 0.04 : 0.035, w.z);
          e.obj.rotation.set(-Math.PI / 2, w.h, 0);
        } else {
          e.obj.position.set(w.x, 0, w.z);
          let face = 0;
          if (e.vd && Math.abs(e.vd) > Math.abs(e.vs)) face = e.vd > 0 ? -Math.PI / 2 : Math.PI / 2;
          e.obj.rotation.y = w.h + face;
          if (e.obj.userData.spin) { e.obj.userData.spin.rotation.y = time * 2.5; e.obj.userData.spin.position.y = 1.1 + Math.sin(time * 3) * 0.2; }
          if (e.kind === 'goose') e.obj.position.y = Math.abs(Math.sin(time * 8 + e.s)) * 0.1;
        }
      }
      // collision with player
      const ds = Math.abs(e.s - p.s), dd = Math.abs(e.d - p.d);
      if (ds < (e.len + p.len) / 2 && dd < (e.wid + p.wid) / 2) this.collide(e, p, events, true);
      // rivals knock things too
      for (const rv of this.rivals) {
        if (e.hit || e.ground || e.heavy) continue;
        if (Math.abs(e.s - rv.s) < (e.len + 4.3) / 2 && Math.abs(e.d - rv.d) < (e.wid + 1.95) / 2) {
          if (e.pickup) { e.hit = true; this.removeObj(e); }
          else this.launch(e, rv.v, rv.d);
        }
      }
    }
    // flying debris
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      f.vel.y -= 22 * dt;
      f.obj.position.addScaledVector(f.vel, dt);
      f.obj.rotation.x += f.spin.x * dt; f.obj.rotation.z += f.spin.z * dt;
      if (f.obj.position.y < -2 || f.t > 3.5) { this.scene.remove(f.obj); this.flying.splice(i, 1); }
    }
    // free memory for things far behind
    while (this.list.length && this.list[0].s < p.s - 400) { const e = this.list.shift(); if (e.obj) this.scene.remove(e.obj); }
  }

  removeObj(e) { if (e.obj) { this.scene.remove(e.obj); e.obj = null; } }

  launch(e, speed, fromD) {
    e.hit = true;
    if (!e.obj) e.obj = this.makeObj(e);
    const w = toWorld(e.s, e.d);
    const fwd = new THREE.Vector3(Math.sin(w.h), 0, Math.cos(w.h));
    const right = new THREE.Vector3(-Math.cos(w.h), 0, Math.sin(w.h));
    const side = Math.sign(e.d - fromD) || (Math.random() < 0.5 ? -1 : 1);
    const vel = fwd.multiplyScalar(speed * 0.9 + 4).addScaledVector(right, side * (4 + Math.random() * 5));
    vel.y = 9 + speed * 0.22 + Math.random() * 4;
    this.flying.push({ obj: e.obj, vel, spin: { x: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 14 }, t: 0 });
    e.obj = null;
  }

  collide(e, p, events, isPlayer) {
    if (e.ground) {
      if (e.kind === 'pothole' && !e.bumped) { e.bumped = true; events.push({ type: 'pothole' }); }
      if (e.kind === 'ice') events.push({ type: 'ice' });
      if (e.kind === 'puddle' && !e.bumped) { e.bumped = true; events.push({ type: 'puddle' }); }
      return;
    }
    if (e.pickup) { e.hit = true; this.removeObj(e); events.push({ type: 'pickup', kind: e.kind }); return; }
    if (e.heavy) {
      if (p.hitCooldown > 0) return;
      events.push({ type: 'crash', kind: e.kind, label: e.label, ahead: e.s > p.s, dir: Math.sign(p.d - e.d) || 1 });
      return;
    }
    if (p.v < 4) { // too slow: just nudge it
      e.d += Math.sign(e.d - p.d || 1) * 0.6;
      return;
    }
    this.launch(e, p.v, p.d);
    events.push({ type: 'knock', kind: e.kind, pts: e.pts, label: e.label });
  }
}

function pick(r, arr) { return arr[(r() * arr.length) | 0]; }
