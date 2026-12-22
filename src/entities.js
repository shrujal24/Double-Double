// Everything that moves or can be hit: rivals, traffic, cyclists, couriers, geese, cones, pickups...
import * as THREE from 'three';
import { carHandle, busHandle } from './traffic.js';
import { ZONES, zoneAt, toWorld, slopeAt, NO_BRIDGE, LOYOLA, rng, ROAD_HALF, BIKE_LANE_D, LANES, START_S, FINISH_S } from './track.js';
import * as M from './models.js';
import { getProto, defineProto, makeHandle } from './instancer.js';
import { RIDERS } from './library.js';
import { setYaw } from './matrix.js';
import { GAG_KINDS, addGags, stepGag } from './gags.js';
import { NORMAL, twistDice } from './daily.js';

export const SOLO = true;
export const RIVALS = [
  { name: 'Poutine Pierre', color: '#1a5fb4', roof: 'hockey', skill: 0.95 },
  { name: 'Moose McGee', color: '#2e7d32', roof: 'canoe', skill: 0.92 },
  { name: 'Sorry Sam', color: '#ffbe0b', roof: 'skis', skill: 0.9 },
  { name: 'Hoser Hank', color: '#8338ec', roof: 'tree', skill: 0.88 },
  { name: 'Tom-bit Tina', color: '#ff6b9d', roof: 'kayak', skill: 0.86 },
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
const SWARM_AT = { toronto: 1150, montreal: 2290, vancouver: 1150 };
export const SWARMS = ZONES.filter((z) => ['toronto', 'montreal', 'vancouver'].includes(z.id)).map((z) => ({ zone: z.id, s0: z.start + SWARM_AT[z.id], s1: z.start + SWARM_AT[z.id] + SWARM_LEN }));
export const inSwarm = (s) => SWARMS.find((w) => s >= w.s0 - 10 && s <= w.s1 + 10);
// Tom Hortuns drive-thru lanes over the right lane in the cities: drive under the canopy for a full boost
export const DT_LEN = 26;
export const DRIVE_THRUS = [];
for (const z of ZONES) if (z.city) for (let s = Math.max(z.start + 420, START_S + 300); s < Math.min(z.end, FINISH_S + 120) - 200; s += 850) if (!inSwarm(s) && !inSwarm(s + DT_LEN) && !NO_BRIDGE.some((q) => s > q.s0 - 60 && s < q.s1 + 60)) DRIVE_THRUS.push(s);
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
  bolt: { len: 2.2, wid: 2.2, pickup: true }, // fills the boost and makes it stronger for a while
  leaf: { len: 2.6, wid: 2.6, pickup: true }, // maple coins: points for the player and the school
  ...GAG_KINDS,
};

const ACTIVE = 560; // metres ahead in which traffic is simulated: the same on every device, so difficulty never depends on it
const _w = {}, _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), _sc = new THREE.Vector3();

// flat things lying on the road
export function groundProtos() {
  const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mats = { ice: new THREE.MeshStandardMaterial({ color: '#d7effa', transparent: true, opacity: 0.6, roughness: 0.06, metalness: 0.1, depthWrite: false }), puddle: new THREE.MeshStandardMaterial({ color: '#5d7688', transparent: true, opacity: 0.72, roughness: 0.04, metalness: 0.2, depthWrite: false }), syrup: new THREE.MeshBasicMaterial({ color: '#7a3305', transparent: true, opacity: 0.93, depthWrite: false }) };
  for (const k in mats) defineProto(k, [{ parts: [{ geo: k !== 'ice' ? new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2) : flat(), mat: mats[k], noShadow: true }] }], { shadow: false });
}

export class Entities {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality; this.tick = 0;
    this.list = []; this.flying = []; this.free = []; this.rivals = []; this.sticky = []; this.dropped = []; this.race = NORMAL;
    this.drop = (kind, s, d) => this.dropped.push({ kind, s, d: Math.max(-ROAD_HALF + 1.5, Math.min(ROAD_HALF - 1.5, d)), vs: 0, vd: 0, h: null, hit: false, ...KINDS[kind] });
  }

  // race: which day's traffic and twist to put on the road (see daily.js)
  reset(race = NORMAL) {
    this.race = race;
    for (const r of this.rivals) this.scene.remove(r.obj);
    this.list = []; this.flying.length = 0; this.rivals = []; this.tick = 0; this.sticky = []; this.dropped = [];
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
    const r = rng(this.race.seed);
    const add = (kind, s, d, extra = {}) => this.list.push({ kind, s, d, vs: 0, vd: 0, h: null, hit: false, ...KINDS[kind], ...extra });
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
    addGags(add);
    // boost bolts all along the route, always in a lane; their own dice, so nothing else moves because of them
    { const q = rng(this.race.day ? 909 + this.race.day : 909); for (let s = START_S + 190; s < FINISH_S - 90; s += 170 + q() * 130) add('bolt', s, LANES[(q() * 4) | 0]); }
    // maple coins: rows of five to follow, sometimes changing lanes on the way
    { const q = rng(this.race.seed + 77); for (let s = START_S + 120; s < FINISH_S - 120; s += 250 + q() * 90) { const li = (q() * 4) | 0, to = q() < 0.45 ? li + (li === 0 ? 1 : li === 3 ? -1 : q() < 0.5 ? 1 : -1) : li; for (let i = 0; i < 5; i++) add('leaf', s + i * 9, LANES[li] + (LANES[to] - LANES[li]) * i / 4); } }
    // the twist of the day
    this.race.twist?.extra?.(twistDice(this.race.day))({ add, s0: START_S + 100, s1: FINISH_S - 90 });
    // nothing blocks the view of the tower on the way into Loyola, or the way through the arch
    const wall = new Set(['arrowboard', 'chevron', 'barricade', 'jersey', 'water']); this.list = this.list.filter((e) => !(wall.has(e.kind) && e.s > LOYOLA.s0 - 60 && e.s < LOYOLA.front + 60));
    // keep the drive-thru lanes clear
    this.list = this.list.filter((e) => !DRIVE_THRUS.some((t) => e.s > t - 30 && e.s < t + DT_LEN + 10 && Math.abs(e.d - LANES[3]) < 3));
    this.list.sort((a, b) => a.s - b.s);
  }

  // a flyover went up here: ground clutter in its footprint is removed (traffic keeps driving over it)
  clearRange(s0, s1) {
    for (const e of this.list) {
      if (e.s < s0) continue; if (e.s > s1) break;
      if (e.hit || e.swarm) continue;
      if (e.ground || e.pickup || !e.vs) { e.hit = true; e.gone = true; }
    }
  }

  // the instanced prototype that draws an entity (null while its model is still loading)
  protoFor(e) {
    const season = SEASON[zoneAt(e.s).id] || 'summer', v = Math.abs(Math.floor(e.s * 7.3)) % RIDERS;
    switch (e.kind) {
      case 'cyclist': return getProto(e.bixi ? `bixi:${v}` : `cyc:${season}:${v}`);
      case 'courier': return getProto(`cour:${season}:${FOOD[v % FOOD.length]}`);
      case 'raccoon': return getProto('raccoon');
      case 'pizzacoon': return getProto('raccoon_pizza');
      case 'arrowboard': return getProto('arrow_board');
      case 'water': return getProto('water_barrier');
      case 'chevron': return getProto('chevron_sign');
      case 'bus': return getProto('citybus');
      case 'dcar': return getProto(`dcar:${e.brand}`);
      case 'moped': return getProto(`moped:${e.brand}:${e.var}`);
      default: return getProto(e.kind);
    }
  }
  handle(e) {
    if (!e.h && (e.kind === 'dcar' || e.kind === 'bus')) e.h = e.kind === 'dcar' ? carHandle(e) : busHandle(e);
    if (!e.h) { const own = this.protoFor(e), p = own || (GAG_KINDS[e.kind] ? null : getProto('cone')); if (!p) return null; if (!own) return makeHandle(p); /* its model is still on the way */ e.h = makeHandle(p, 0xffffff, (e.s * 0.37) % 1, e.vs ? (4 + e.vs * 0.6) / 6.283 : 0); }
    return e.h;
  }

  // ---------- simulation: runs at a fixed rate, identical on every device and graphics setting ----------
  step(dt, p, time, events, fly) {
    const list = this.list, far = p.s + ACTIVE;
    if (++this.tick % 90 === 0) { // forget what is far behind or already gone
      let n = 0; for (const e of list) if (!(e.s < p.s - 400 || (e.hit && !e.flying))) list[n++] = e;
      list.length = n;
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.s > far) break;
      // keep the list sorted along the road (it is nearly sorted already), so "nearby" is a short slice of it
      for (let j = i; j > 0 && list[j - 1].s > e.s; j--) { list[j] = list[j - 1]; list[j - 1] = e; }
      if (e.hit) continue;
      if (e.trigger) { if (e.s - p.s < e.trigger) e.moving = true; } else e.moving = true;
      if (e.moving) {
        e.s += e.vs * dt; e.d += e.vd * dt;
        if (e.honk && Math.abs(e.d) > ROAD_HALF - 1) e.vd *= -1;
        if (e.kind === 'moose' && Math.abs(e.d) > ROAD_HALF - 3) e.vd *= -1;
        if (e.kind === 'raccoon' && Math.abs(e.d) > 14) { e.hit = true; e.gone = true; continue; }
      }
      if (GAG_KINDS[e.kind] && stepGag(e, dt, p, events, this.drop)) continue;
      const ds = Math.abs(e.s - p.s);
      // a close call: something big passes within a hand's breadth, untouched
      if (e.len > 2.6 && ds < 30 && !e.pickup && !e.ground && !e.swarm) {
        if (e.s > p.s) e.ahead = true;
        else if (e.ahead) { e.ahead = false; const gap = Math.abs(e.d - p.d) - (e.wid + p.wid) / 2; if (gap > 0 && gap < 0.85 && p.v - e.vs > 24 && Math.abs((p.y || 0) - (fly ? fly.arcY(e.s) : 0)) < 1) events.push({ type: 'near', side: Math.sign(e.d - p.d) }); }
      }
      if (ds < 24 && ds < (e.len + p.len) / 2 && Math.abs(e.d - p.d) < (e.wid + p.wid) / 2) {
        const ey = e.ground || !fly ? 0 : fly.arcY(e.s);
        if (Math.abs((p.y || 0) - ey) < 1.6) this.collide(e, p, events, true);
      }
      for (const rv of this.rivals) {
        if (e.hit || e.ground || e.heavy) continue;
        if (Math.abs(e.s - rv.s) < (e.len + 4.3) / 2 && Math.abs(e.d - rv.d) < (e.wid + 1.95) / 2) { if (e.pickup) e.hit = true; else this.launch(e, rv.v, rv.d); }
      }
    }
    if (this.dropped.length) { // things that fell off a truck during this step join the road in order
      for (const e of this.dropped) { let i = list.length; while (i && list[i - 1].s > e.s) i--; list.splice(i, 0, e); if (e.kind === 'syrup') this.sticky.push(e); }
      this.dropped.length = 0; if (this.sticky.length > 24) this.sticky.splice(0, this.sticky.length - 24);
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt; f.vel.y -= 22 * dt; f.pos.addScaledVector(f.vel, dt);
      f.rot.x += f.spin.x * dt; f.rot.z += f.spin.z * dt;
      if (f.pos.y < f.floor - 2 || f.t > 3.5) { this.flying.splice(i, 1); this.free.push(f); }
    }
  }

  // ---------- drawing: `back` seconds behind the simulation, so motion is smooth at any refresh rate ----------
  draw(back, p, time, fly, cx, cz, q, dyn) {
    const near0 = p.s - 60, near1 = p.s + q.entityView;
    for (const e of this.list) {
      if (e.s > near1) break;
      if (e.hit || e.s < near0) continue;
      const h = this.handle(e); if (!h) continue;
      const mv = e.moving ? back : 0; toWorld(e.s - e.vs * mv, e.d - e.vd * mv, _w);
      const dx = _w.x - cx, dz = _w.z - cz;
      if (e.kind === 'ice' || e.kind === 'puddle' || e.kind === 'syrup' || e.kind === 'pothole') {
        setYaw(h.m, _w.x, _w.y + (e.kind === 'pothole' ? 0.03 : 0.045), _w.z, _w.h, 1, slopeAt(e.s));
        const sx = e.kind === 'pothole' ? e.wid / 2.2 : e.wid, sz = e.kind === 'pothole' ? e.wid / 2.2 : e.len;
        for (let i = 0; i < 3; i++) { h.m[i] *= sx; h.m[8 + i] *= sz; }
      } else {
        let y = _w.y + (fly ? fly.arcY(e.s) : 0), ry = _w.h;
        if (e.vd && Math.abs(e.vd) > Math.abs(e.vs)) ry += e.vd > 0 ? -Math.PI / 2 : Math.PI / 2;
        if (e.kind === 'pizzacoon') ry += Math.PI;
        if (e.yaw) ry += e.yaw;
        if (e.pickup) { ry = time * 2.5; y += Math.sin(time * 3) * 0.2; }
        else if (e.kind === 'goose') y = _w.y + Math.abs(Math.sin(time * 8 + e.s)) * 0.1;
        setYaw(h.m, _w.x, y, _w.z, ry, 1, e.pickup || ry !== _w.h ? 0 : slopeAt(e.s));
      }
      dyn.addOne(h, dx * dx + dz * dz, q);
    }
    for (const f of this.flying) {
      _q.setFromEuler(f.rot); _p.copy(f.pos).addScaledVector(f.vel, -back); _m.compose(_p, _q, f.sc === 1 ? ONE : _sc.setScalar(f.sc)); _m.toArray(f.h.m);
      dyn.addOne(f.h, (_p.x - cx) ** 2 + (_p.z - cz) ** 2, q);
    }
  }

  launch(e, speed, fromD) {
    e.hit = true;
    const h = this.handle(e); if (!h) return;
    this.throwHandle(h, e.s, e.d, speed, fromD);
  }
  // send any drawn object flying (also used for police cruisers); the flight records are recycled
  throwHandle(h, s, d, speed, fromD, sc = 1) {
    const f = this.free.pop() || { pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(0, 0, 0, 'YXZ'), spin: { x: 0, z: 0 } };
    toWorld(s, d, _w);
    const side = Math.sign(d - fromD) || (Math.random() < 0.5 ? -1 : 1), fw = speed * 0.9 + 4, sw = side * (4 + Math.random() * 5);
    f.h = h; f.t = 0; f.floor = _w.y; f.sc = sc; f.pos.set(_w.x, h.m[13], _w.z);
    f.vel.set(Math.sin(_w.h) * fw - Math.cos(_w.h) * sw, 9 + speed * 0.22 + Math.random() * 4, Math.cos(_w.h) * fw + Math.sin(_w.h) * sw);
    f.rot.set(0, _w.h, 0); f.spin.x = (Math.random() - 0.5) * 14; f.spin.z = (Math.random() - 0.5) * 14;
    this.flying.push(f);
  }

  collide(e, p, events, isPlayer) {
    if (e.ground) {
      if (e.kind === 'pothole' && !e.bumped) { e.bumped = true; events.push({ type: 'pothole' }); }
      if (e.kind === 'ice') events.push({ type: 'ice' });
      if (e.kind === 'syrup' && !e.bumped) { e.bumped = true; events.push({ type: 'sticky' }); }
      if (e.kind === 'puddle' && !e.bumped) { e.bumped = true; events.push({ type: 'puddle' }); }
      return;
    }
    if (e.pickup) { e.hit = true; events.push({ type: 'pickup', kind: e.kind }); return; }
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
    events.push({ type: 'knock', kind: e.kind, pts: e.pts, label: e.label, big: e.big, swarm: e.swarm, d: e.d });
  }
}

function pick(r, arr) { return arr[(r() * arr.length) | 0]; }
