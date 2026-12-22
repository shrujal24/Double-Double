// Code-built street furniture, animated people and traffic, each registered once as an instanced proto.
// Everything here is a job: it is prepared in slices behind the loading screen or while the menu is up.
import * as THREE from 'three';
import { rng } from './track.js';
import * as M from './models.js';
import { model, hasModel, protoWithLods, simplifyPart, whenLoaded } from './assets.js';
import { bake, defineProto, defineAnimated, LITE } from './instancer.js';
import { groundProtos } from './entities.js';
import { towerMaterial } from './towers.js';
import { bikeFlag, CRUISERS, SPORTS } from './bikers.js';
import { walker, stander, sitter, SITTERS, ridersReady, pedaller, plainRider } from './people.js';
import { STUDENTS } from './concordia.js';
import { openCar, ponyCar, heistTruck, barrel, diploma } from './gags.js';

const small = [[1, 30], [0.3, Infinity]], mid = [[1, 45], [0.3, 110], [0.12, Infinity]];
export const PEOPLE = LITE ? 6 : 10, RIDERS = 3;
const seasons = ['summer', 'fall', 'winter', 'rain'];
export const walkerKey = (theme, i) => `walk:${{ cowboy: 'winter' }[theme] || theme}:${i % (theme === 'student' ? STUDENTS : PEOPLE)}`;

// returns the sliced work if the models are in, otherwise does it in one go when they arrive
function afterModels(names, make) {
  if (names.every(hasModel)) return make();
  whenLoaded(names, () => { if (names.every(hasModel)) for (const _ of make()) { /* run to the end */ } });
}
// anything baked by defineAnimated has to be one untextured surface: brand boxes are added as a rigid second proto
function strip(o) { const kill = []; o.traverse((m) => { if (m.isMesh && (m.material.map || m.material.transparent)) kill.push(m); }); for (const m of kill) m.parent.remove(m); return o; }
function wrap(child) { const g = new THREE.Group(); g.add(child); return g; }

// a bicycle and the person pedalling it: two parts of one thing, because only the person moves
function* onSaddle(name, bike, i, season, color) {
  const parts = bake(bike), { part, anim } = yield* pedaller(i, season, color), plain = parts.filter((p) => !p.mat.map); yield; // the name on the bag can only be read from near
  const far = bake(wrap(bike).add(plainRider(part.geo, color))).filter((p) => !p.mat.map).map((p) => simplifyPart(p, 0.15)); yield;
  const p = defineProto(name, [{ dist: 26, parts: [...parts, part] }, { dist: 50, parts: [...plain.map((q) => simplifyPart(q, 0.3)), part] }, { dist: Infinity, parts: far }], { view: 300 }); p.anim = anim;
}
function* scooterWithRider(name, g) {
  const who = g.userData.rider, parts = bake(g); yield;
  const near = (k) => [...parts.map((p) => simplifyPart(p, k)), ...(who ? [who.paint({ ...who.part, geo: who.part.geo.clone() })] : [])];
  const all = who ? bake(wrap(g).add(plainRider(who.part.geo, who.color))) : parts, far = (k) => all.map((p) => simplifyPart(p, k)).filter((p) => p.geo.index.count); yield;
  defineProto(name, [{ dist: 14, parts: near(0.8) }, { dist: 28, parts: near(0.3) }, { dist: 70, parts: far(0.12) }, { dist: Infinity, parts: far(0.04) }], { view: Infinity });
}

export function* buildLibrary(list) { for (const f of list) { const steps = f(); if (steps?.next) yield* steps; yield; } }

// [name, builder] in the order the route needs them
export function libraryJobs() {
  const core = [], later = [];
  const put = (l, name, build, lods = small, opts = {}) => l.push(() => protoWithLods(name, build(), lods, { view: 240, ...opts }));
  core.push(() => defineProto('tower', [{ parts: [{ geo: new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0), mat: towerMaterial() }] }], { shadow: false }));
  put(core, 'mailbox', () => M.mailbox());
  [['#1c3f94', 'THE DAILY EH'], ['#c8102e', 'LA PRESSE-ISH'], ['#2a9d8f', 'METRO NEWS']].forEach(([c, l], i) => put(core, 'news:' + i, () => M.newsBox(c, l)));
  const ads = { toronto: [['Tom-bitz', 'Now in Maple!'], '#b4121b'], montreal: [['Poutine', 'Festival'], '#1a5fb4'], calgary: [['Stampede', 'July 2026'], '#7a4a21'], vancouver: [['Rain?', 'What rain?'], '#2a9d8f'] };
  for (const z in ads) put(z === 'toronto' ? core : later, 'shelter:' + z, () => M.busShelter(...ads[z]), mid);
  ['#c8102e', '#1a5fb4', '#2a9d8f'].forEach((c, i) => put(core, 'patio:' + i, () => M.patio(rng(5 + i), c), mid));
  for (const i of [0, 1]) put(core, 'fruit:' + i, () => M.fruitStand(rng(9 + i)), mid);
  put(core, 'grate', () => M.treeGrate(), [[1, Infinity]], { view: 90, shadow: false });
  for (const k of ['canada', 'quebec']) put(k === 'canada' ? core : later, 'flag:' + k, () => { const f = M.flagPole(k); f.userData.update(0.8); return f; }, [[1, Infinity]]);
  put(later, 'snowbank', () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) M.sph(g, 1.3 + i * 0.25, '#fbfdff', (i % 2) * 0.5, 0, i * 1.5 - 2.4, { ry: 0.5 + (i % 3) * 0.12 }); return g; }, small, { shadow: false });
  put(core, 'chevronL', () => chevronSign(-1), [[1, Infinity]]); put(core, 'chevronR', () => chevronSign(1), [[1, Infinity]]);
  put(core, 'coffee', () => M.coffeeCup(), [[1, Infinity]]); put(core, 'timbits', () => M.timbits(), [[1, Infinity]]);
  put(core, 'leaf', () => M.mapleCoin(), [[1, Infinity]], { shadow: false });
  put(core, 'bolt', () => M.boostBolt(), [[1, Infinity]], { shadow: false });
  put(later, 'hay', () => M.hayBale(), [[1, Infinity]]); put(later, 'couch', () => M.couch(), [[1, Infinity]]);
  put(later, 'bus:ttc', () => M.bus('#da291c', 'TTC 97', false, 'TTC'), mid);
  for (const n of [['balpost', () => { const g = new THREE.Group(); M.box(g, 0.7, 1.25, 0.7, '#d6ccb4', 0, 0.62, 0); M.box(g, 0.85, 0.14, 0.85, '#d6ccb4', 0, 1.3, 0); M.box(g, 0.12, 0.08, 6, '#1c1f22', 0, 1.05, 3); M.box(g, 0.12, 0.06, 6, '#1c1f22', 0, 0.3, 3); for (let k = 1; k < 10; k++) M.box(g, 0.04, 0.8, 0.04, '#1c1f22', 0, 0.68, k * 0.6); return g; }]]) put(later, n[0], n[1], [[1, 60], [0.5, Infinity]]);
  put(later, 'flowerbed', () => { const g = new THREE.Group(), r = rng(3); for (let k = 0; k < 7; k++) { const x = (r() - 0.5) * 5, z = (r() - 0.5) * 2; M.sph(g, 0.55 + r() * 0.3, ['#3f7f35', '#4c8f3e'][k % 2], x, 0.35, z, { ry: 0.45 }); for (let f = 0; f < 6; f++) M.sph(g, 0.13, ['#ffffff', '#f6f1ff', '#e63946', '#ff8fab', '#ffd23f'][(r() * 5) | 0], x + (r() - 0.5) * 1.1, 0.75 + r() * 0.2, z + (r() - 0.5) * 0.9, { ico: true }); } return g; }, small);

  // people: a few looks per season, walking, drawn by the graphics card
  for (const s of seasons) for (let i = 0; i < PEOPLE; i++) {
    (s === 'summer' ? core : later).push(() => walker(`walk:${s}:${i}`, i * 5 + seasons.indexOf(s) * 2, s));
  }
  for (let i = 0; i < 4; i++) core.push(() => { stander('stand:' + i, i * 4 + 1, 'summer'); });
  // students: a backpack in one of four colours, walking, standing about and sitting on benches
  for (let i = 0; i < STUDENTS; i++) later.push(() => walker(`walk:student:${i}`, i * 3 + 2, 'fall', 4 + (i % 4)));
  for (let i = 0; i < 4; i++) later.push(() => { stander('stand:pack:' + i, i * 4 + 3, 'fall', 4 + ((i + 1) % 4)); });
  for (let i = 0; i < SITTERS; i++) later.push(() => { sitter('stand:sit:' + i, i); });
  // cyclists: pedalling riders
  const ped = (name, make, list, i, season, color) => list.push(() => afterModels(['bicycle', 'bixi'], () => {
    if (ridersReady()) return onSaddle(name, make(true), i, season, color);
    const c = strip(make()), g = wrap(c), [l0, l1] = c.userData.legs || [];
    return defineAnimated(name, g, (k) => { if (!l0) return; const ph = k * Math.PI * 2; l0.rotation.x = -0.9 - Math.sin(ph) * 0.38; l1.rotation.x = -0.9 + Math.sin(ph) * 0.38; l0.userData.shin.rotation.x = 1 + Math.cos(ph) * 0.38; l1.userData.shin.rotation.x = 1 - Math.cos(ph) * 0.38; }, 10, { view: 300 });
  }));
  const shirts = ['#e63946', '#3a86ff', '#ffbe0b'];
  for (const s of seasons) for (let i = 0; i < RIDERS; i++) {
    ped(`cyc:${s}:${i}`, (bare) => M.cyclist(shirts[i], '#2bb3a0', null, { season: s, bare }), s === 'summer' ? core : later, i, s, shirts[i]);
    if (s === 'fall') ped(`bixi:${i}`, (bare) => M.cyclist(shirts[i], '#c8102e', null, { season: s, bixi: true, bare }), later, i + 3, s, shirts[i]);
  }
  for (const s of seasons) for (const b of FOOD) ped(`cour:${s}:${b}`, (bare) => M.cyclist(M.BRANDS[b].bg, '#333', { name: M.BRANDS[b].name, color: M.BRANDS[b].bg }, { season: s, bare }), s === 'summer' ? core : later, FOOD.indexOf(b) + 1, s, M.BRANDS[b].bg);
  for (const b of Object.keys(M.BRANDS)) { put(core, `dcar:${b}`, () => M.deliveryCar(b, 0), mid, { view: Infinity }); put(core, `topper:${b}`, () => M.roofSign(b), [[1, Infinity]], { shadow: false }); } // (the box car only stands in if the traffic model fails to load)
  for (const b of FOOD) for (let i = 0; i < 3; i++) core.push(() => afterModels(['scooter'], () => scooterWithRider(`moped:${b}:${i}`, M.moped(b, i))));
  put(core, 'bikeflag', bikeFlag, [[1, Infinity]], { view: Infinity, shadow: false });
  for (let i = 0; i < CRUISERS; i++) core.push(() => afterModels(['cruiser'], function* () { protoWithLods(`biker:${i}`, M.biker(i), [[1, 10], [0.4, 24], [0.14, 55], [0.05, Infinity]], { view: Infinity }); }));
  for (let i = 0; i < SPORTS; i++) core.push(() => afterModels(['sportbike'], function* () { protoWithLods(`racer:${i}`, M.racer(i), [[1, 10], [0.4, 24], [0.14, 55], [0.05, Infinity]], { view: Infinity }); }));
  for (const [n, file, make] of [['vip', 'open_car', openCar], ['pony', 'pony', ponyCar]]) core.push(() => afterModels([file], function* () { protoWithLods(n, make(), [[1, 45], [0.35, Infinity]], { view: Infinity }); }));
  put(core, 'heist', heistTruck, [[1, 45], [0.35, Infinity]], { view: Infinity }); put(core, 'barrel', barrel, [[1, 40], [0.4, Infinity]]); put(later, 'diploma', diploma, [[1, Infinity]]);
  // stands in for whole buildings in the shadow pass only, so a street of shops costs one draw call there
  core.push(() => defineProto('blocker', [{ parts: [{ geo: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) }] }], {}));
  put(core, 'coplights', () => M.copLights(), [[1, Infinity]], { shadow: false, view: Infinity });
  put(core, 'police', () => M.policeCar(), mid, { view: Infinity });
  core.push(groundProtos);
  return { core, later };
}
export const FOOD = ['yeets', 'dosh', 'skip'];

import { chevronTexture } from './textures.js';
function chevronSign(dir) {
  const ch = new THREE.Group();
  M.box(ch, 0.15, 1.2, 0.15, '#13293d', -1.2, 0.6, 0); M.box(ch, 0.15, 1.2, 0.15, '#13293d', 1.2, 0.6, 0);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshLambertMaterial({ map: chevronTexture(dir), side: THREE.DoubleSide }));
  sg.position.y = 1.9; ch.add(sg); return ch;
}
export { bake, model };
