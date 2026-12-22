// Everything that moves or can be hit: rivals, traffic, cyclists, couriers, geese, cones, pickups...
import * as THREE from 'three';
import { ZONES, zoneAt, toWorld, rng, ROAD_HALF, BIKE_LANE_D, LANES, START_S, FINISH_S } from './track.js';
import * as M from './models.js';
import { model } from './assets.js';

export const SOLO = true;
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

// rush-hour stretches packed with delivery riders: plough through them without losing speed
export const SWARM_LEN = 230;
export const SWARMS = ZONES.filter((z) => ['toronto', 'montreal', 'vancouver'].includes(z.id)).map((z) => ({ zone: z.id, s0: z.start + (z.id === 'toronto' ? 1150 : 1300), s1: z.start + (z.id === 'toronto' ? 1150 : 1300) + SWARM_LEN }));
export const inSwarm = (s) => SWARMS.find((w) => s >= w.s0 - 10 && s <= w.s1 + 10);
// Tim's drive-thru lanes over the right lane in the cities: drive under the canopy for a full boost
export const DT_LEN = 26;
export const DRIVE_THRUS = [];
for (const z of ZONES) if (z.city) for (let s = Math.max(z.start + 420, START_S + 300); s < z.end - 200; s += 850) if (!inSwarm(s) && !inSwarm(s + DT_LEN)) DRIVE_THRUS.push(s);
const BRAND_IDS = ['ubr', 'yeets', 'dosh', 'skip'];
const FOOD = ['yeets', 'dosh', 'skip'];

const SEASON = { montreal: 'fall', prairies: 'fall', calgary: 'winter', rockies: 'winter', vancouver: 'rain' };

// kind -> size (len along road, width) and behaviour
const KINDS = {
  cyclist: { len: 1.8, wid: 0.8, light: true, pts: 150, label: 'CYCLIST!' },
  courier: { len: 1.8, wid: 0.9, light: true, pts: 200, label: 'DELIVERY YEET!' },
  cone: { len: 0.7, wid: 0.7, light: true, pts: 50, label: 'CONE!' },
  goose: { len: 0.9, wid: 0.7, light: true, pts: 120, label: 'HONK!' },
  raccoon: { len: 1.1, wid: 0.6, light: true, pts: 180, label: 'TRASH PANDA!' },
  hay: { len: 1.4, wid: 1.4, light: true, pts: 80, label: 'YEEHAW!' },
  couch: { len: 1.0, wid: 2.2, light: true, pts: 250, label: 'MOVING DAY!' },
  // everything but buses goes flying now; big things give big points but cost a little speed
  moose: { len: 3.0, wid: 1.4, light: true, big: true, pts: 400, label: 'MOOSE MISSILE!' },
  streetcar: { len: 30, wid: 2.6, light: true, big: true, pts: 800, label: 'STREETCAR SURFING!' },
  ctrain: { len: 30, wid: 2.6, light: true, big: true, pts: 800, label: 'C-TRAIN TOSS!' },
  dcar: { len: 4.4, wid: 1.95, light: true, pts: 350, label: 'RIDE CANCELLED!' },
  moped: { len: 1.9, wid: 0.8, light: true, pts: 220, label: 'ORDER DELAYED!' },
  pizzacoon: { len: 0.9, wid: 0.7, light: true, pts: 250, label: 'PIZZA PANDA!' },
  arrowboard: { len: 2.6, wid: 2.6, light: true, big: true, pts: 300, label: 'ROAD WORK!' },
  jersey: { len: 3.8, wid: 0.7, light: true, big: true, pts: 150, label: 'BONK!' },
  water: { len: 1.8, wid: 0.7, light: true, pts: 90, label: 'SPLASH!' },
  barricade: { len: 0.7, wid: 2.1, light: true, pts: 120, label: 'BARRICADE!' },
  bollard: { len: 0.4, wid: 0.4, light: true, pts: 40, label: 'BOLLARD!' },
  chevron: { len: 0.8, wid: 1.3, light: true, pts: 80, label: 'CHEVRON!' },
  bus: { len: 12, wid: 2.6, heavy: true, label: 'SORRY!' },
  plow: { len: 8, wid: 3.4, light: true, big: true, pts: 600, label: 'PLOW YEET!' },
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
    // solo run: no rival racers (Shrujal's call); the cops are your competition now
    if (SOLO) return;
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
    // a lane-closure work zone: arrow-board trailer, chevrons, a cone taper, jersey barriers, water barriers
    const works = (s, li) => {
      const d = LANES[li], nb = li < 2 ? li + 1 : li - 1, edge = (d + LANES[nb]) / 2;
      add('arrowboard', s, d);
      add('chevron', s + 4, d + (edge - d) * 0.55);
      add('barricade', s + 7, d);
      for (let i = 0; i < 10; i++) add('cone', s - 18 + i * 2.2, d + (edge - d) * Math.min(1, i / 8) * 0.9);
      for (let i = 0; i < 6; i++) add(i % 2 ? 'water' : 'jersey', s + 12 + i * 4.4, d);
      for (let i = 0; i < 8; i++) add('cone', s + 12 + i * 4.4, edge * 0.92 + d * 0.08);
      if (r() < 0.6) add('pothole', s + 22 + r() * 10, LANES[nb]);
    };
    const racc = (s, side) => (r() < 0.4 ? add('pizzacoon', s, LANES[(r() * 4) | 0]) : add('raccoon', s, -side * 12.5, { vd: side * (5 + r() * 2), trigger: 45 }));
    for (const z of ZONES) if (z.city && z.id !== 'calgary') {
      for (let s = Math.max(z.start + 40, START_S + 160); s < Math.min(z.end - 20, FINISH_S - 60); s += 40 + r() * 50)
        for (const side of [-1, 1]) if (r() < 0.7) for (let i = 0; i < 4; i++) add('bollard', s + i * 4, side * 8.4);
    }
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
          else if (roll < 0.53) racc(s, side);
          else if (roll < 0.6) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          else if (roll < 0.63) add('streetcar', s, LANES[r() < 0.5 ? 1 : 2], { vs: 11 });
          else if (roll < 0.67) add('bus', s, LANES[(r() * 4) | 0], { vs: 13, color: '#1f8a4c', label: 'GO 40', go: true });
          else if (roll < 0.76) add('pothole', s, lane);
          else if (roll < 0.86) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else { works(s, (r() * 4) | 0); s += 50; }
        } else if (z.id === 'montreal') {
          if (roll < 0.32) add('cyclist', s, side * BIKE_LANE_D, { vs: 5 + r() * 3, color: pick(r, ['#c8102e', '#1a5fb4', '#fff', '#2a9d8f']), bixi: true });
          else if (roll < 0.45) add('courier', s, side * BIKE_LANE_D, { vs: 7 + r() * 3, courier: pick(r, COURIERS) });
          else if (roll < 0.53) { const n = 4 + ((r() * 6) | 0); for (let i = 0; i < n; i++) add('cone', s + i * 2.5, lane + Math.sin(i) * 1.2); }
          else if (roll < 0.62) { works(s, (r() * 4) | 0); s += 50; }
          else if (roll < 0.7) add('couch', s, lane);
          else if (roll < 0.79) add('bus', s, LANES[(r() * 4) | 0], { vs: 12, color: '#1a5fb4', label: 'STM 747' });
          else if (roll < 0.86) add('pothole', s, lane);
          else add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
        } else if (z.id === 'calgary') {
          if (r() < 0.12) add('ctrain', s, LANES[3], { vs: 13 + r() * 3 });
          if (roll < 0.15) add('cyclist', s, side * BIKE_LANE_D, { vs: 4 + r() * 2, color: '#ffd23f' });
          else if (roll < 0.3) add('hay', s, lane);
          else if (roll < 0.42) add('ice', s, lane);
          else if (roll < 0.5) add('plow', s, LANES[(r() * 4) | 0], { vs: 10 });
          else if (roll < 0.56) add('moose', s, lane, { vd: 0.4 * side });
          else if (roll < 0.66) add('courier', s, side * BIKE_LANE_D, { vs: 6, courier: pick(r, COURIERS) });
          else if (roll < 0.76) add('pothole', s, lane);
          else if (roll < 0.88) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (r() < 0.5) { works(s, (r() * 4) | 0); s += 50; }
          else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
        } else if (z.id === 'vancouver') {
          if (roll < 0.25) add('cyclist', s, side * BIKE_LANE_D, { vs: 5 + r() * 3, color: pick(r, ['#2a9d8f', '#ffd23f', '#ff6b9d']) });
          else if (roll < 0.42) add('courier', s, side * BIKE_LANE_D, { vs: 7 + r() * 3, courier: pick(r, COURIERS) });
          else if (roll < 0.55) add('puddle', s, lane);
          else if (roll < 0.62) for (let i = 0; i < 5; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.6 * side, honk: true });
          else if (roll < 0.68) add('bus', s, LANES[(r() * 4) | 0], { vs: 12, color: '#0b7a75', label: '99 B-LINE', brand: 'COAST' });
          else if (roll < 0.76) racc(s, side);
          else if (roll < 0.88) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (r() < 0.5) { works(s, (r() * 4) | 0); s += 50; }
          else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane);
        } else {
          // highways: fewer things, geese and moose and pickups
          if (z.id === 'hwy401' && roll > 0.85) add('bus', s, LANES[(r() * 4) | 0], { vs: 16, color: '#1f8a4c', label: 'GO 401', go: true });
          else if (roll < 0.15) for (let i = 0; i < 6; i++) add('goose', s + i * 1.4, lane + (i % 2) * 1.2 - 0.6, { vd: 0.5 * side, honk: true });
          else if (roll < 0.25 && z.id !== 'hwy401') add('moose', s, lane, { vd: 0.4 * side });
          else if (roll < 0.35 && z.id === 'rockies') add('ice', s, lane);
          else if (roll < 0.5) add(r() < 0.6 ? 'coffee' : 'timbits', s, lane);
          else if (roll < 0.6) { if (r() < 0.4) { works(s, (r() * 4) | 0); s += 50; } else for (let i = 0; i < 4; i++) add('cone', s + i * 3, lane); }
          if (!city) s += 20;
        }
      }
    }
    // delivery traffic everywhere: rideshare / food cars in the lanes, scooters in lanes and bike lanes
    for (const z of ZONES) {
      const s0 = Math.max(z.start + 20, START_S + 120), s1 = Math.min(z.end - 10, FINISH_S - 80);
      for (let s = s0; s < s1; s += (z.city ? 28 : 55) + r() * 40) {
        if (inSwarm(s)) continue;
        const li = (r() * 4) | 0;
        if (r() < 0.55) add('dcar', s, LANES[li], { vs: (z.city ? 9 : 17) + r() * 5, brand: pick(r, BRAND_IDS), ci: (r() * 5) | 0 });
        else add('moped', s, r() < 0.5 && z.city ? (r() < 0.5 ? -1 : 1) * BIKE_LANE_D : LANES[li], { vs: 8 + r() * 4, brand: pick(r, FOOD), var: (r() * 3) | 0 });
      }
      // potholes, potholes everywhere (it's a Canadian spring)
      for (let s = s0 + 60; s < s1; s += 110 + r() * 120) if (!inSwarm(s)) add('pothole', s, LANES[(r() * 4) | 0], r() < 0.3 ? { len: 3.2, wid: 3.2 } : {});
    }
    // the rush-hour swarms
    for (const w of SWARMS) {
      for (let s = w.s0; s < w.s1; s += 3.6) for (let li = 0; li < 4; li++) {
        if (r() > 0.68) continue;
        const sw = { swarm: true, vs: 6 + r() * 3, trigger: 160 };
        if (r() < 0.12) add('dcar', s + r() * 2, LANES[li] + (r() - 0.5), { ...sw, brand: pick(r, BRAND_IDS), ci: (r() * 5) | 0 });
        else add('moped', s + r() * 2, LANES[li] + (r() - 0.5) * 2.4, { ...sw, brand: pick(r, FOOD), var: (r() * 3) | 0 });
      }
    }
    // keep the drive-thru lanes clear
    this.list = this.list.filter((e) => !DRIVE_THRUS.some((t) => e.s > t - 30 && e.s < t + DT_LEN + 10 && Math.abs(e.d - LANES[3]) < 3));
    this.list.sort((a, b) => a.s - b.s);
  }

  // a flyover went up here: ground clutter in its footprint is removed (traffic keeps driving over it)
  clearRange(s0, s1) {
    for (const e of this.list) {
      if (e.s < s0) continue; if (e.s > s1) break;
      if (e.hit || e.swarm) continue;
      if (e.ground || e.pickup || !e.vs) { e.hit = true; e.gone = true; this.removeObj(e); }
    }
  }

  // throw any object (e.g. a police cruiser) into the air
  launchObj(obj, s, d, speed, fromD) {
    const e = { obj, s, d, hit: false }; this.launch(e, speed, fromD);
  }

  makeObj(e) {
    let o;
    switch (e.kind) {
      case 'cyclist': o = M.cyclist(e.color, e.bixi ? '#c8102e' : '#2bb3a0', null, { bixi: e.bixi, season: SEASON[zoneAt(e.s).id] }); break;
      case 'courier': o = M.cyclist(e.courier.color, '#333', e.courier, { season: SEASON[zoneAt(e.s).id] }); break;
      case 'cone': o = model('cone') || M.trafficCone(); break;
      case 'goose': o = model('goose') || M.goose(); break;
      case 'raccoon': o = model('raccoon') || M.raccoon(); break;
      case 'pizzacoon': o = model('raccoon_pizza') || M.raccoon(); o.rotation.order = 'YXZ'; o.userData.turn = Math.PI; break;
      case 'arrowboard': o = model('arrow_board') || M.trafficCone(); break;
      case 'jersey': o = model('jersey') || M.trafficCone(); break;
      case 'water': o = model('water_barrier') || M.trafficCone(); break;
      case 'barricade': o = model('barricade') || M.trafficCone(); break;
      case 'bollard': o = model('bollard') || M.trafficCone(); break;
      case 'chevron': o = model('chevron_sign') || M.trafficCone(); break;
      case 'hay': o = M.hayBale(); break;
      case 'couch': o = M.couch(); break;
      case 'moose': o = M.moose(); break;
      case 'ctrain': o = model('ctrain') || M.streetcar(); break;
      case 'streetcar': o = model('streetcar') || M.streetcar(); break;
      case 'bus': o = (e.go ? model('bus_go') : e.brand !== 'TTC' ? model('bus_city') : null) || M.bus(e.color, e.label, e.go, e.brand); break;
      case 'plow': o = M.snowplow(); break;
      case 'dcar': o = M.deliveryCar(e.brand, e.ci); break;
      case 'moped': o = M.moped(e.brand, e.var); break;
      case 'coffee': o = M.coffeeCup(); break;
      case 'timbits': o = M.timbits(); break;
      default: {
        if (e.kind === 'pothole' && model('pothole')) { o = new THREE.Group(); const m = model('pothole'); m.position.y = 0.025; m.scale.setScalar(e.wid / 2.2); o.add(m); break; }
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
  update(dt, p, time, events, fly) {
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
          e.obj.position.set(w.x, fly ? fly.arcY(e.s) : 0, w.z);
          let face = 0;
          if (e.vd && Math.abs(e.vd) > Math.abs(e.vs)) face = e.vd > 0 ? -Math.PI / 2 : Math.PI / 2;
          e.obj.rotation.y = w.h + face + (e.obj.userData.turn || 0);
          if (e.obj.userData.spin) { e.obj.userData.spin.rotation.y = time * 2.5; e.obj.userData.spin.position.y = 1.1 + Math.sin(time * 3) * 0.2; }
          const lg = e.obj.userData.legs;
          if (lg && lg[0] && e.moving) { const ph = time * (4 + e.vs * 0.6) + e.s * 0.1; lg[0].rotation.x = -0.9 - Math.sin(ph) * 0.38; lg[1].rotation.x = -0.9 + Math.sin(ph) * 0.38; lg[0].userData.shin.rotation.x = 1.0 + Math.cos(ph) * 0.38; lg[1].userData.shin.rotation.x = 1.0 - Math.cos(ph) * 0.38; }
          if (e.kind === 'goose') e.obj.position.y = Math.abs(Math.sin(time * 8 + e.s)) * 0.1;
        }
      }
      // collision with player
      const ds = Math.abs(e.s - p.s), dd = Math.abs(e.d - p.d);
      const ey = e.obj ? e.obj.position.y : 0;
      if (Math.abs((p.y || 0) - ey) < 1.6 && ds < (e.len + p.len) / 2 && dd < (e.wid + p.wid) / 2) this.collide(e, p, events, true);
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
    events.push({ type: 'knock', kind: e.kind, pts: e.pts, label: e.label, big: e.big, swarm: e.swarm });
  }
}

function pick(r, arr) { return arr[(r() * arr.length) | 0]; }
