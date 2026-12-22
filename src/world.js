// Scenery: road, sidewalks, buildings, shops, trees, landmarks, sky, weather.
import * as THREE from 'three';
import { ZONES, LOOP, HILL, LOYOLA, MCGILL, SHERIDAN, MOHAWK, MALL, inMall, roadClear, zoneAt, frame, toWorld, rng, ROAD_HALF, START_S, FINISH_S, TOTAL, LANES } from './track.js';
import { JOKE_BOARDS } from './gags.js';
import { CAMPUS_LANDMARKS, campusBlock, onCampus } from './campus.js';
import { stadium, loopBlock } from './stadium.js';
import { mountRoyal, hillBlock } from './royal.js';
import { loyola, loyolaBlock } from './loyola.js';
import { mcgill, mcgillBlock } from './mcgill.js';
import { sheridan, mohawk, collegeBlock } from './colleges.js';
import { mallBlock } from './mall.js';
import { niagaraGorge, CLIFTON, RIVER_Y, BANK, CLOCK_S, bankHeight } from './niagara.js';
import { PROPS, makeProp, preloadProps } from './props.js';
import { hasModel, model } from './assets.js';
import { bake, defineProto, getProto, InstanceSet, Instancer, makeHandle, TURNS } from './instancer.js';
import { PEOPLE, walkerKey } from './library.js';
import { crosswalkTexture, manholeTexture, riverTexture, roadTexture, curbTexture, sidewalkTexture, signTexture, checkerTexture, dotTexture } from './textures.js';
import * as M from './models.js';
import { Weather } from './weather.js';
import { setYaw } from './matrix.js';
import { roadMaterial } from './street.js';
import { SWARMS, DRIVE_THRUS, DT_LEN } from './entities.js';

// ---------- Themes ----------
function cnTowerAny(r) {
  if (!hasModel('cn_tower')) return M.cnTower(r);
  const g = new THREE.Group(); const t = model('cn_tower'); t.scale.setScalar(0.5); g.add(t); return g;
}

// Blender-built street buildings used per city (front row)
// front row of Toronto, built from the Downtown City kit (tools/street)
// every row is exactly one 60 m block wide
const STREET_ROWS = [
  ['victorian', 'condo', 'warehouse', 'stone'], ['narrow', 'corner', 'quoins', 'victorian', 'stone'], ['loft', 'stone', 'condo', 'victorian'],
  ['warehouse', 'narrow', 'corner', 'narrow', 'stone'], ['quoins', 'loft', 'condo', 'corner'], ['narrow', 'warehouse', 'quoins', 'narrow', 'loft'],
];
const GLB_SETS = {
  montreal: ['bldg_greystone', 'bldg_greystone', 'bldg_victorian', 'bldg_condo'],
  calgary: ['bldg_modern', 'bldg_condo', 'bldg_victorian'],
  vancouver: ['bldg_modern', 'bldg_condo', 'bldg_modern'],
};

// Toronto bus terminal span (metres after the start of the Toronto zone)
const TERM0 = 720, TERM1 = 1020, BAY_GAP = 10;

export const THEMES = {
  niagara:   { sky: '#2f8fe0', horizon: '#cfe6f5', fog: '#d9e9f2', ground: '#6fae4c', light: 1.3, tree: 'summer', walk: '#c4c0b6', curb: ['#c9c7c1', '#b3b1ab'], road: 'summer', weather: null, park: true,
               walls: ['#e9e2d0', '#8ca7b8', '#cfd8dc'], wins: ['#2d5b73', '#30475e'], people: 'summer' },
  qew:       { sky: '#56b3e9', horizon: '#fde9c6', fog: '#d4e8ef', ground: '#86bb5c', light: 1.25, tree: 'summer', road: 'summer', weather: null, highway: true },
  toronto:   { sky: '#2f7fcc', horizon: '#dfe3e2', fog: '#c3d3de', ground: '#8dbb5f', light: 1.2, tree: 'summer', walk: '#c9c2b6', curb: ['#c9c7c1', '#b3b1ab'], road: 'tracks', weather: null,
               walls: ['#c96f4a', '#e3c9a8', '#8ca7b8', '#d9a441', '#6b7b8c', '#b85c38', '#e9e2d0'], wins: ['#30475e', '#2d4059'], people: 'summer' },
  hwy401:    { sky: '#6dbde8', horizon: '#fbe9c8', fog: '#d4e8ee', ground: '#8dbb5f', light: 1.2, tree: 'summer', road: 'summer', weather: null, highway: true },
  montreal:  { sky: '#7fb2d6', horizon: '#f6d7b0', fog: '#ead8c0', ground: '#a27a3a', light: 1.1, tree: 'fall', walk: '#bdb7ac', curb: ['#c9c7c1', '#b3b1ab'], road: 'fall', weather: 'leaves',
               walls: ['#9c4f3a', '#7a8b99', '#c2a27c', '#5b6f7c', '#a85a3f', '#e0d2bc', '#6f4e37'], wins: ['#2b3a4a', '#3b2f2f'], people: 'fall' },
  prairies:  { sky: '#6fc0ee', horizon: '#fff1c9', fog: '#efe3c4', ground: '#cfa94a', light: 1.2, tree: 'prairie', road: 'fall', weather: 'leaves', highway: true },
  calgary:   { sky: '#9fb7cf', horizon: '#eef2f6', fog: '#e3e9ef', ground: '#f3f6fa', light: 1.05, tree: 'snowpine', walk: '#e6ebf0', curb: ['#c9c7c1', '#b3b1ab'], road: 'snow', weather: 'snow',
               walls: ['#8d99ae', '#b0a08a', '#6c7a89', '#c9b79c', '#4f5d75', '#d6d0c4'], wins: ['#203040', '#2c3e50'], people: 'winter' },
  rockies:   { sky: '#8fb8d8', horizon: '#eef4f8', fog: '#dde8ef', ground: '#dfe9ef', light: 1.1, tree: 'snowpine', road: 'snow', weather: 'snow', highway: true },
  vancouver: { sky: '#8a9eab', horizon: '#c9d3d9', fog: '#a7b6bf', ground: '#4f8a4b', light: 0.95, tree: 'blossom', walk: '#a9aeb3', curb: ['#c9c7c1', '#b3b1ab'], road: 'rain', weather: 'rain',
               walls: ['#9aa5ab', '#5e7c8a', '#c7d0d4', '#3d5a6c', '#8a9a8f', '#d5dbdd'], wins: ['#1f3b4d', '#26485a'], people: 'rain' },
};

// Shops & signs per city (parody names!)
const SHOPS = {
  toronto: [
    [['Dollarorama'], '#00a651', '#ffd200'], [['TB Bank'], '#1a8a3a', '#fff'],
    [['Scotiabonk'], '#ec111a', '#fff'], [['Shoppers Drug Fart'], '#d1001c', '#fff'], [['The 6ix Pizza'], '#111', '#ffd23f'],
    [['Hudsons Bae'], '#1c3f94', '#f4f1e6'], [['Raptorz Fan Shop'], '#6d0f9e', '#fff'], [['Honest Ed-ish', 'Bargains!'], '#ffd23f', '#d62828'],
    [['Swiss Chaletz'], '#c8102e', '#fff'], [['Canadian Tyre'], '#d62828', '#fff', { leaf: '#2e7d32' }], [['Loblaws-ish'], '#f26522', '#fff'],
  ],
  montreal: [
    [['Poulet Rougé'], '#c8102e', '#fff'], [['PFC', 'Poulet Frit Colonel'], '#b4121b', '#fff'], [['St-Bagelteur', 'Bagels'], '#3b2f2f', '#f2c14e'],
    [['Schwartzy\'s', 'Smoked Meat'], '#1b1b1b', '#fff'], [['La Poutine Royale'], '#1a5fb4', '#ffd23f'], [['Dépanneur', 'Bière · Vin'], '#fff', '#c8102e'],
    [['Parlez-vous', 'français ?'], '#1a5fb4', '#fff'], [['Do you speak French?', 'Non? Désolé!'], '#fff', '#1a5fb4'],
    [['Fromagerie', 'Cheese curds'], '#ffd23f', '#3b2f2f'], [['Allô Pizza'], '#1b8a3a', '#fff'], [['Boulangerie'], '#6f4e37', '#f4f1e6'],
  ],
  calgary: [
    [['Petey\'s Drive-In'], '#c8102e', '#fff'], [['Boston Pizzaa'], '#a0001c', '#fff'], [['Co-opp'], '#00529b', '#fff'],
    [['Stampede!', 'Yahoo!'], '#ffd23f', '#7a4a21'], [['Cowboyz Boots'], '#7a4a21', '#ffd23f'],
    [['Ski Rentals', 'Banff 1hr'], '#1c3f94', '#fff'], [['Oil & Gas Tower'], '#2d3436', '#f4f1e6'], [['Go Flamez Go'], '#c8102e', '#ffd23f'],
  ],
  vancouver: [
    [['JapaDawg'], '#111', '#ffd23f'], [['Lululimon', 'Yoga pants'], '#d7263d', '#fff'], [['Starbux'], '#00704a', '#fff'],
    [['Starbux', 'another one'], '#00704a', '#fff'], [['Sushi 4 Ever'], '#fff', '#d7263d'], [['Rain Jacket Depot'], '#ffd23f', '#1f3b4d'],
    [['Kombucha Bar'], '#2a9d8f', '#fff'], [['Canucks Fan Shop'], '#00205b', '#fff'],
  ],
};
const BILLBOARDS = {
  qew: [[['Toronto', '45 km'], '#1b6e3a', '#fff'], [['GO Train', 'Every 15 min-ish'], '#1f8a4c', '#fff'], [['CN Tower', 'Next exit'], '#1c3f94', '#fff'], [['Sorry for the', 'construction!'], '#ff6a00', '#111']],
  hwy401: [[['Montréal', '120 km'], '#1b6e3a', '#fff'], [['BIENVENUE', 'AU QUÉBEC'], '#1a5fb4', '#fff'], [['Next Tim Hortons', '2 km'], '#b4121b', '#fff'], [['Sorry for the', 'construction!'], '#ff6a00', '#111'], [['401 Traffic', 'Since 1968'], '#ffd23f', '#111']],
  prairies: [[['Saskatchewan', 'Land of Living Skies'], '#1b6e3a', '#fff'], [['Calgary', 'Still 800 km'], '#1b6e3a', '#fff'], [['It\'s flat, eh?'], '#ffd23f', '#111'], [['Wheat.', 'That\'s it.'], '#d9b24c', '#3b2f2f'], [['Manitobaa', 'Friendly!'], '#1c3f94', '#fff']],
  rockies: [[['Banff', 'National Park'], '#5b3a1e', '#f2c14e'], [['Lake Louise', '10 km'], '#1b6e3a', '#fff'], [['Watch for', 'MOOSE'], '#ffd23f', '#111'], [['Vancouver', '300 km'], '#1b6e3a', '#fff'], [['Chains Required', '(lol)'], '#1a5fb4', '#fff']],
};

// big sports boards over the sidewalk: [zone, metres into it, side (+1 right), picture 0-3 in billboards.jpg]
const BOARDS = [['toronto', 150, 1, 0], ['toronto', 390, -1, 1], ['toronto', 700, 1, 0], ['toronto', 1050, -1, 0], ['toronto', 1290, 1, 1], ['toronto', 1810, -1, 0],
  ['montreal', 210, 1, 2], ['montreal', 990, -1, 3], ['montreal', 2240, -1, 2], ['montreal', 2590, 1, 3]]
  .map(([z, off, side, pic]) => ({ s: ZONES.find((q) => q.id === z).start + off, side, pic })).concat(JOKE_BOARDS);
// trees right in front of a board are left out so it can be read from the road
const hidesBoard = (s, side) => BOARDS.some((b) => b.side === side && s > b.s - 34 && s < b.s + 5);

// Landmarks: [zone, offset s into zone, side d, builder, scale]
const GORGE = -RIVER_Y; // depth of the Niagara gorge below the Parkway
const glbOr = (name, fb) => { const o = model(name); if (!o) return null; /* not loaded yet: try again next frame */ const g = new THREE.Group(); g.add(o); return g; };
// landmarks that must show through the haze: only a little of the haze colour is mixed in
function skyline(o) { o?.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.fog = false; m.material.color?.lerp(new THREE.Color('#c4d2dc'), 0.22); } }); return o; }
// offsets that lie beyond what a shortened stretch has left are pulled in, in proportion
const LONG = { calgary: 3000, vancouver: 3000 * 2280 / 2160, prairies: 1000, rockies: 1000 };
const LANDMARKS = [...CAMPUS_LANDMARKS,
  // [zone, metres into zone, side offset d, builder, scale, {rot, view, behind}]
  ['niagara', 600, 0, niagaraGorge, 1, { world: true, view: 1500, behind: 620 }],
  ...CLIFTON.map(([off, d, build]) => ['niagara', off, ROAD_HALF + d, build, 1, { rot: Math.PI / 2 + 0.38, view: 520, behind: 60 }]),
  ['niagara', 312, 52, M.ferrisWheel, 1, { rot: -Math.PI / 2 + 0.5 }],
  ['niagara', 700, 150, M.skylonTower, 1.1, { view: 2200 }],
  ['niagara', 20, 24, () => M.bigSign(['Clifton Hilarious', 'Wax Museum · Fudge · Arcade'], '#8338ec', '#ffd23f', 16), 1, { rot: 2.6 }],
  ['niagara', 545, 25, () => M.bigSign(['Niagara Parkway', 'Montréal 650 km'], '#1b6e3a', '#fff', 14), 1, { rot: 2.6 }],
  ['niagara', 880, 25, () => M.bigSign(['Honeymoon Capital', 'of the World!'], '#e63946', '#fff', 15), 1, { rot: 2.6 }],
  ['toronto', 230, 46, () => glbOr('mall', M.domeStadium), 1, { rot: -Math.PI / 2 }],
  ['toronto', 520, -95, () => glbOr('twist_towers', M.domeStadium), 1, { view: 2500, rot: 0.4 }],
  ['toronto', 520, 0, () => skyline(cnTowerAny()), 0.8, { at: [-16, 700], view: 2000, behind: 60 }], // closes the view down the opening street
  ['toronto', 900, -260, M.rollerCoaster, 1.3],
  ['toronto', LOOP.mid, LOOP.r, stadium, 1, { world: true, view: 1300, behind: 700 }], ['toronto', LOOP.mid - 40, -100, cnTowerAny, 0.8, { view: 1300, behind: 500 }],
  ['montreal', HILL.s0 + 580 - ZONES.find((z) => z.id === 'montreal').start, 0, mountRoyal, 1, { world: true, view: 1500, behind: 1250 }], ['montreal', 2480, -110, M.basilica, 1.2], ['qew', 160, 0, sheridan, 1, { world: true, view: 700, behind: 220 }], ['qew', 460, 0, mohawk, 1, { world: true, view: 700, behind: 220 }], ['montreal', 480, 0, mcgill, 1, { world: true, view: 800, behind: 260 }], ['montreal', 2970, 0, loyola, 1, { world: true, view: 900, behind: 260 }],
  ['prairies', 250, 90, M.grainElevator, 1.3], ['prairies', 650, -110, () => M.grainElevator('MANITOBAA'), 1.3],
  ['calgary', 500, 140, M.calgaryTower, 1], ['calgary', 1400, -160, M.saddledome, 1],
  ['calgary', 1900, 110, M.pumpjack, 1.5], ['calgary', 1980, 130, M.pumpjack, 1.5],
  ['rockies', 600, 130, () => M.lake('#2ec4b6', 220, 140), 1],
  ['vancouver', 700, 180, M.geoDome, 1], ['vancouver', 1300, -260, M.suspensionBridge, 1.1],
  ['vancouver', 1500, -60, (r) => M.cherryPark(r), 1], ['vancouver', 2000, 32, M.steamClock, 1.2],
];

const MOUNTAINS_S = ZONES.find((z) => z.id === 'prairies').end - 400;
const CH = 60;          // chunk length in metres
const STEP = 4;         // road mesh resolution
export const CHUNK = CH;

const TREE_GLB = { summer: 'tree_summer', fall: 'tree_fall', blossom: 'tree_cherry', bare: 'tree_winter', pine: 'pine', snowpine: 'pine_snow', prairie: 'tree_fall' };
const FACE = (side) => (side > 0 ? Math.PI / 2 : -Math.PI / 2);
const PEOPLE_THEME = { calgary: 'winter', vancouver: 'rain', montreal: 'fall' };
const GLASS_TINTS = [0xc9d3d8, 0xb7c7cf, 0xd8d2c4, 0xe9e9e6, 0xb9b2a6, 0x9fb4bd, 0xa86b52, 0xc7a27c];
const _vel = new THREE.Vector3(), _w = {}, _a = {}, _c1 = new THREE.Color();

// the camera's view on the map: its direction and half its width, a little wider so that it still holds after a small turn
const _seen = { x: 0, z: 0, sin: 0, cos: 0 };
function viewFromAbove(camera) {
  const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]), v = Math.tan(camera.fov * Math.PI / 360);
  const far = l - v * Math.abs(e[9]); if (far < 0.3) return null; // looking steeply up or down: everything around may be in view
  const a = Math.atan(v * camera.aspect / far) + 0.1; if (a > 1.5) return null;
  _seen.x = -e[8] / l; _seen.z = -e[10] / l; _seen.sin = Math.sin(a); _seen.cos = Math.cos(a); return _seen;
}

export class World {
  constructor(scene, quality, jobs) {
    this.scene = scene; this.q = quality; this.jobs = jobs;
    preloadProps();
    this.chunks = new Map();
    this.statics = new Instancer(scene);   // the street
    this.lastSeen = new Array(TURNS).fill(null); this.lastCopy = null; this.turn = 0; this.dirty = true;
    this.frustum = new THREE.Frustum(); this._pm = new THREE.Matrix4(); this._sph = new THREE.Sphere(new THREE.Vector3(), 62);
    this.landmarks = LANDMARKS.map(([zid, off, d, build, scale, o = {}], i) => {
      const z = ZONES.find((zz) => zz.id === zid);
      return { i, s: z.start + (LONG[zid] && off > 900 | zid === 'prairies' | zid === 'rockies' ? off * z.len / LONG[zid] : off), d, build, scale, seed: 77 + i, obj: null, rot: o.rot ?? Math.PI, view: o.view ?? 1500, behind: o.behind ?? 500, at: o.at, faceS: o.faceS !== undefined ? z.start + o.faceS : undefined, y: o.y || 0, world: o.world };
    });
    this.matCache = new Map();
    this.time = 0;
    this.buildSky(); this.buildGround(); this.buildBackdrop(); this.buildWeather();
    const h0 = hexes(THEMES.toronto);
    this.env = { sky: h0.sky.clone(), horizon: h0.horizon.clone(), fog: h0.fog.clone(), ground: h0.ground.clone(), light: 1.2 };
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1800, 32, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#5fb7ec') }, bottom: { value: new THREE.Color('#fde7c0') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, t: { value: 0 }, amount: { value: 0.5 }, glow: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      // high wispy clouds and a sun halo, worked out per pixel: no pictures, no puffy balls
      fragmentShader: `uniform vec3 top, bottom, sunDir; uniform float t, amount, glow; varying vec3 vP;
        float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
        void main(){ vec3 d = normalize(vP); float up = clamp(d.y * 1.9 + 0.03, 0.0, 1.0); vec3 c = mix(bottom, top, pow(up, 0.62)); c = mix(c, top * 0.72, smoothstep(0.35, 1.0, d.y));
          float s = max(dot(d, sunDir), 0.0); c += vec3(1.0, 0.82, 0.55) * (pow(s, 9.0) * 0.22 + pow(s, 60.0) * 0.35 + smoothstep(0.9993, 0.9997, s) * 6.0) * glow;
          if (d.y > 0.015) { vec2 p = d.xz / (d.y + 0.16) * vec2(1.05, 1.5) + t * 0.004; float w = fbm(p + fbm(p * 1.7) * 0.9); float k = smoothstep(1.0 - amount * 0.86, 1.18 - amount * 0.5, w * 1.35) * smoothstep(0.015, 0.16, d.y);
            c = mix(c, mix(vec3(0.80, 0.84, 0.90), vec3(1.12, 1.07, 1.0), smoothstep(0.35, 0.8, w + s * 0.15)) * (0.55 + 0.5 * glow), k * 0.85); }
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = 5; // after the city, so hidden sky costs nothing
    this.scene.add(this.sky);
  }

  // Distant mountain range on the horizon. It follows the camera like the sky, so it never gets close.
  buildBackdrop() {
    this.backdrop = new THREE.Group();
    const r = rng(31);
    const rock = new THREE.MeshBasicMaterial({ color: '#7d8fa6', fog: false, transparent: true, opacity: 1 });
    const snow = new THREE.MeshBasicMaterial({ color: '#f4f8fc', fog: false, transparent: true, opacity: 1 });
    const far = new THREE.MeshBasicMaterial({ color: '#a9b8c9', fog: false, transparent: true, opacity: 1 });
    this.backdropMats = [rock, snow, far];
    const coneG = new THREE.ConeGeometry(1, 1, 5);
    for (let layer = 0; layer < 2; layer++) {
      const R = layer ? 1500 : 1300, n = layer ? 34 : 28;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.1;
        const h = (layer ? 260 : 180) + r() * 220, w = 140 + r() * 140;
        const m = new THREE.Mesh(coneG, layer ? far : rock);
        m.scale.set(w, h, w); m.position.set(Math.cos(a) * R, h / 2 - 10, Math.sin(a) * R); m.rotation.y = r() * 3;
        this.backdrop.add(m);
        if (!layer) { const c = new THREE.Mesh(coneG, snow); c.scale.set(w * 0.34, h * 0.34, w * 0.34); c.position.set(m.position.x, h - h * 0.17 - 10 + 1, m.position.z); c.rotation.y = m.rotation.y; this.backdrop.add(c); }
      }
    }
    this.backdrop.renderOrder = -1;
    this.backdrop.visible = false;
    this.scene.add(this.backdrop);
  }


  buildGround() {
    this.groundMat = new THREE.MeshLambertMaterial({ color: '#6aa84f', polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.3;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }

  buildWeather() { this.weather = new Weather(this.scene); }

  // ---------- Chunks ----------
  // add one instance of a named proto to a chunk (quietly skipped if that model could not be loaded)
  inst(c, name, s, d, rot = 0, sc = 1, y = 0, tint = 0xffffff, sy = sc, sz = sc) {
    const p = getProto(name); if (!p) return;
    toWorld(s, d, _w);
    c.set.add(p, _w.x, y + _w.y, _w.z, _w.h + rot, sc, sy, sz, tint);
  }
  // the same at a point in the world
  instAt(c, name, p, ry, sc = 1, y = 0) { const q = getProto(name); if (q) c.set.add(q, p.x, y, p.z, ry, sc); }
  // a building of `name` with its front to the road, starting at s; returns its width
  building(c, name, s, side, tint) {
    const p = getProto(name); if (!p) return 0;
    const w = p.size.x, depth = Math.min(p.size.z, 16);
    toWorld(s + w / 2, side * (ROAD_HALF + 6.6 + depth / 2), _w); toWorld(s + w / 2, 0, _a);
    c.set.add(p, _w.x, 0, _w.z, Math.atan2(_a.x - _w.x, _a.z - _w.z), 1, 1, 1, tint);
    return w;
  }
  tower(c, s, d, w, h, dep, tint) {
    toWorld(s, d, _w); if (!roadClear(_w.x, _w.z, s, ROAD_HALF + 14 + Math.max(w, dep) / 2)) return; // never on another part of the road
    c.set.add(getProto('tower'), _w.x, h / 2, _w.z, _w.h, dep, h, w, tint);
  }

  // Builds a 60 m block. Written as a generator: the job queue runs it a slice at a time.
  * buildChunk(ci) {
    const s0 = ci * CH, s1 = Math.min(TOTAL, s0 + CH);
    const zone = zoneAt(s0 + 1), th = THEMES[zone.id];
    const g = new THREE.Group(), r = rng(1000 + ci * 7), city = !!zone.city;
    const mid = toWorld(s0 + CH / 2, 0);
    const c = { ci, g, set: new InstanceSet(), walkers: [], mid: new THREE.Vector3(mid.x, mid.y + 8, mid.z), anim: null };
    const loop = s1 > LOOP.s0 && s0 < LOOP.s1, hill = s1 > HILL.s0 && s0 < HILL.s1;
    const mall = inMall(s0);
    const loy = s0 >= LOYOLA.s0 && s0 < LOYOLA.s1, mcg = s0 >= MCGILL.s0 && s0 < MCGILL.s1, col = (s0 >= SHERIDAN.s0 && s0 < SHERIDAN.s1) || (s0 >= MOHAWK.s0 && s0 < MOHAWK.s1);
    const terminal = zone.id === 'toronto' && s0 >= zone.start + TERM0 && s1 <= zone.start + TERM1;

    // road, curbs, pavements
    if (!mall) g.add(this.ribbon(s0, s1, -ROAD_HALF, ROAD_HALF, 0.02, this.getRoadMat(th.road), 1, false, 44));
    const cm = this.getMat('curb' + (th.curb || ['#d8d8d8', '#888']).join(), () => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: curbTexture(...(th.curb || ['#e8e8e8', '#9a9a9a'])) }));
    g.add(this.ribbon(s0, s1, -ROAD_HALF - 0.8, -ROAD_HALF, 0.28, cm, 1, true), this.ribbon(s0, s1, ROAD_HALF, ROAD_HALF + 0.8, 0.28, cm, 1, true), this.wall(s0, s1, -ROAD_HALF, 0.28, cm), this.wall(s0, s1, ROAD_HALF, 0.28, cm));
    for (let s = s0 + 2; s < s1; s += 10) {
      const k = frame(s).k;
      if (Math.abs(k) > 1 / 120) { const side = k > 0 ? 1 : -1; this.inst(c, side > 0 ? 'chevronL' : 'chevronR', s, side * (ROAD_HALF + 1.6), Math.PI); }
    }
    if (hill || mall || loy || mcg || col) { /* bring their own paths and walls */ }
    else if (city && !th.park) {
      const wm = this.getMat('walk' + th.walk, () => new THREE.MeshLambertMaterial({ map: sidewalkTexture(th.walk, th.walkStyle) }));
      g.add(this.ribbon(s0, s1, -ROAD_HALF - 7.4, -ROAD_HALF - 0.6, 0.16, wm, 6, false, 6), this.ribbon(s0, s1, ROAD_HALF + 0.6, ROAD_HALF + 7.4, 0.16, wm, 6, false, 6));
    } else {
      const sm = this.getMat('shoulder' + zone.id, () => new THREE.MeshLambertMaterial({ color: th.road === 'snow' ? '#e4ebf1' : '#8e8a7e' }));
      g.add(this.ribbon(s0, s1, -ROAD_HALF - 3, -ROAD_HALF - 0.6, 0.05, sm, 1), this.ribbon(s0, s1, ROAD_HALF + 0.6, ROAD_HALF + 3, 0.05, sm, 1));
    }
    yield;
    if (th.road === 'snow') for (let s = s0 + 3; s < s1; s += 6 + r() * 4) for (const side of [-1, 1]) this.inst(c, 'snowbank', s, side * (ROAD_HALF + 1.6), 0, 0.8 + r() * 0.5);

    if (th.park) { this.parkway(c, s0, s1, th, r, ci); yield; }
    // next to the Parkway the global ground sinks into the gorge, so neighbouring highway chunks bring their own grass
    { const nz = ZONES.find((z) => z.id === 'niagara');
      if (!th.park && s1 > nz.start - 800 && s0 < nz.end + 800) {
        const gm2 = this.getMat('nearGrass', () => new THREE.MeshLambertMaterial({ color: '#7fb85a' }));
        g.add(this.ribbon(s0, s1, -700, -ROAD_HALF - 0.8, -0.25, gm2, 1, false, 40), this.ribbon(s0, s1, ROAD_HALF + 0.8, 700, -0.25, gm2, 1, false, 40));
      } }

    if (hill) { hillBlock(this, c, s0, s1, r); yield; }
    else if (mall) yield* mallBlock(this, c, s0, s1, r);
    else if (loy) { loyolaBlock(this, c, s0, s1, r); yield; }
    else if (mcg) { mcgillBlock(this, c, s0, s1, r); yield; }
    else if (col) { collegeBlock(this, c, s0, s1, r); yield; }
    else if (loop) { loopBlock(this, c, s0, s1, r); yield; }
    else if (terminal) { yield* this.busTerminal(c, s0, s1, r, zone); }
    else if (city && !th.park) {
      this.cityBlock(c, s0, s1, zone, th, r); yield;
      if (s0 < FINISH_S) this.streetLife(c, s0, s1, zone, th, r, ci); yield; // past the finish the pavements belong to the crowd
    } else if (!th.park) this.highway(c, s0, s1, zone, th, r, ci);

    for (const b of BOARDS) if (b.s >= s0 && b.s < s1) this.board(c, b);
    // gates and drive-thrus
    if (START_S >= s0 && START_S < s1) g.add(this.gate(START_S, ['START · DOWNTOWN TORONTO'], '#c8102e', '#fff', true));
    if (FINISH_S >= s0 && FINISH_S < s1) g.add(this.gate(FINISH_S, ['FINISH · VANCOUVER'], '#111', '#fff', true));
    { const tz = ZONES.find((z) => z.id === 'toronto'), ts = tz.start + TERM0 + 4; if (ts >= s0 && ts < s1) g.add(this.gate(ts, ['UNION STATION BUS TERMINAL'], '#1b7a3e', '#fff', false)); }
    for (const t of DRIVE_THRUS) if (t >= s0 && t < s1) g.add(this.driveThru(t));
    for (const w of SWARMS) if (w.s0 - 40 >= s0 && w.s0 - 40 < s1) g.add(this.gate(w.s0 - 40, ['DELIVERY RUSH HOUR'], '#06c167', '#fff', false));
    for (const z of ZONES) if (z.city && z.start > 0 && z.start >= s0 && z.start < s1) g.add(this.gate(z.start + 5, [z.welcome.toUpperCase()], '#c8102e', '#fff', false));
    yield;

    // weld what is unique to this block into one mesh per material
    const keep = g.children.filter((o) => o.userData.keep); for (const o of keep) g.remove(o);
    const parts = bake(g); for (const o of [...g.children]) g.remove(o); // never drawn, so there is nothing to free on the graphics card
    for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.receiveShadow = true; m.castShadow = p.mat === parts[0].mat && !p.mat.map && !p.noShadow; m.matrixAutoUpdate = false; g.add(m); }
    for (const o of keep) g.add(o);
    c.set.seal();
    return c;
  }

  // Toronto: shops shoulder to shoulder, never the same one twice in a row, glass towers behind
  streetFront(c, s0, s1, r, sides = [-1, 1]) {
    for (const side of sides) {
      let s = s0;
      for (const name of STREET_ROWS[(c.ci * 2 + (side > 0 ? 3 : 0)) % STREET_ROWS.length]) {
        const p = getProto('st_' + name), w = p.meta.w; toWorld(s + w / 2, side * (ROAD_HALF + 7.2), _w); toWorld(s + w / 2, 0, _a);
        const ry = Math.atan2(_a.x - _w.x, _a.z - _w.z), bx = _w.x - Math.sin(ry) * 6.4, bz = _w.z - Math.cos(ry) * 6.4;
        // shadows are cast as if no house were taller than 12 m, so the sun always reaches the road
        c.set.add(p, _w.x, 0.14, _w.z, ry); c.set.add(getProto('blocker'), bx, 0, bz, ry, w - 0.3, Math.min(12, p.size.y - 1.2), 11.6);
        s += w;
      }
      for (let t = s0 + r() * 8; t < s1; t += 19 + r() * 15) {
        const h = 38 + r() * r() * 120, w = 15 + r() * 13, dep = 15 + r() * 9;
        this.tower(c, t, side * (ROAD_HALF + 30 + dep / 2 + r() * 26), w, h, dep, GLASS_TINTS[(r() * GLASS_TINTS.length) | 0]);
      }
    }
  }

  // storefront row, towers behind, picture props
  cityBlock(c, s0, s1, zone, th, r) {
    if (zone.id === 'toronto' && getProto('st_victorian')) return this.streetFront(c, s0, s1, r);
    const set = GLB_SETS[zone.id], campus = onCampus(s0);
    if (campus) campusBlock(this, c, s0, s1);
    for (const side of [-1, 1]) {
      let resv = null;
      if (!campus && s0 < FINISH_S) for (const pr of PROPS) {
        if (resv || !pr.zones.includes(zone.id) || r() >= pr.chance) continue;
        const ps = s0 + 8 + r() * Math.max(1, (s1 - s0) - pr.width - 16); resv = [ps - 1, ps + pr.width + 1];
        const pg = makeProp(pr, th.road === 'snow' ? 'snow' : 'default'), mid = ps + pr.width / 2, pos = toWorld(mid, side * (ROAD_HALF + 6.8)), aim = toWorld(mid - 12, 0);
        pg.position.set(pos.x, 0, pos.z); pg.lookAt(aim.x, 0, aim.z); c.g.add(pg);
        if (pg.userData.update) (c.anim ||= []).push(pg);
      }
      let s = s0 + r() * 3, guard = 0;
      while (!campus && s < s1 - 6 && guard++ < 12) {
        const name = set[(r() * set.length) | 0], p = getProto(name), w = p ? p.size.x : 14;
        if (s + w > s1 + 4) { if (guard > 8) break; continue; }
        if (resv && s + w > resv[0] && s < resv[1]) { s = resv[1] + 0.5; continue; }
        this.building(c, name, s, side);
        s += w + 0.4 + r() * 1.2;
      }
      // second row: taller towers for depth
      const farH = { toronto: [35, 130], vancouver: [30, 110], calgary: [25, 95], montreal: [14, 40] }[zone.id] || [15, 40];
      for (let t = s0 + r() * 10; t < s1 && !campus; t += 16 + r() * 18) {
        const h = farH[0] + r() * r() * (farH[1] - farH[0]), w = 14 + r() * 16, dep = 14 + r() * 10;
        this.tower(c, t, side * (ROAD_HALF + 34 + dep / 2 + r() * 30), w, h, dep, GLASS_TINTS[(r() * GLASS_TINTS.length) | 0]);
      }
    }
  }

  streetLife(c, s0, s1, zone, th, r, ci) {
    const curbD = ROAD_HALF + 1.3, treeD = ROAD_HALF + 3.0, shopD = ROAD_HALF + 5.4, id = zone.id;
    const lan = { toronto: 'lantern_maple', montreal: 'lantern_maple', vancouver: 'lantern_van' }[id] || 'street_light';
    for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) {
      this.inst(c, lan, s, side * (ROAD_HALF + 1.0), FACE(side));
      if (id !== 'calgary' && r() < 0.6) this.inst(c, 'st_basket', s, side * (ROAD_HALF + 1.25), 0, 1.1, 4.2);
    }
    for (let s = s0 + 4 + r() * 6; s < s1; s += 9 + r() * 6) for (const side of [-1, 1]) {
      if (r() < (onCampus(s) ? 0.26 : 0.85) && !hidesBoard(s, side)) {
        this.inst(c, TREE_GLB[id === 'calgary' && r() < 0.45 ? 'bare' : th.tree], s, side * treeD, r() * 6, 1.2 + r() * 0.5);
        this.inst(c, 'grate', s, side * treeD, 0, 1, 0.14);
      } else if (id !== 'calgary') this.inst(c, r() < 0.5 ? 'planter_box' : 'bush', s, side * treeD, 0, 1, 0.16);
    }
    for (const side of [-1, 1]) {
      let s = s0 + 3 + r() * 6;
      while (s < s1 - 3) {
        const k = r(); let len = 3;
        const at = (n, rot = FACE(side), d = curbD) => this.inst(c, n, s, side * d, rot, 1, 0.14);
        if (k < 0.16) at('hydrant'); else if (k < 0.27) at('mailbox'); else if (k < 0.4) at('news:' + ((r() * 3) | 0)); else if (k < 0.55) at('recycle_bin');
        else if (k < 0.72) for (let i = 0; i < 3; i++) this.inst(c, 'bike_rack', s + (i - 1) * 1.1, side * curbD, 0, 1, 0.14);
        else if (k < 0.8) { at('shelter:' + id, FACE(side), ROAD_HALF + 2.6); len = 5; }
        else if (k < 0.86) at('flag:' + (id === 'montreal' && r() < 0.5 ? 'quebec' : 'canada'));
        s += len + 3 + r() * 6;
      }
      let t = s0 + 5 + r() * 10;
      while (t < s1 - 5) {
        const k = r();
        if (id !== 'calgary' && k < 0.35) this.inst(c, 'patio:' + ((r() * 3) | 0), t, side * shopD, side > 0 ? 0 : Math.PI, 1, 0.16);
        else if (k < 0.55 && id !== 'calgary') this.inst(c, 'fruit:' + ((r() * 2) | 0), t, side * shopD, side > 0 ? 0 : Math.PI, 1, 0.16);
        else if (k < 0.8) this.inst(c, 'bench', t, side * shopD, FACE(side), 1, 0.16);
        t += 8 + r() * 10;
      }
    }
    if (ci % 3 === 1) this.crossing(c, s0 + 30, r);
    for (let i = 0; i < 2; i++) {
      const mh = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), this.getMat('manhole', () => new THREE.MeshLambertMaterial({ map: manholeTexture() })));
      const f = toWorld(s0 + r() * CH, LANES[(r() * 4) | 0] + (r() - 0.5)); mh.rotation.set(-Math.PI / 2, f.h, 0, 'YXZ'); mh.position.set(f.x, 0.035, f.z); c.g.add(mh);
    }
    if (id === 'toronto') this.wires(c, s0, s1);
    this.crowd(c, s0, r, PEOPLE_THEME[id] || 'summer', (onCampus(s0) ? 16 : 2) + ((r() * 9) | 0));
  }

  board(c, { s, side, pic, joke }) {
    const g = new THREE.Group(), W = 10, H = 5, y = 9.4;
    const mat = this.getMat(joke ? 'jokes' : 'boards', () => { const t = new THREE.TextureLoader().load(`assets/textures/${joke ? 'jokes' : 'billboards'}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.3 }); });
    const geo = new THREE.PlaneGeometry(W, H), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + (pic % 2)) / 2, joke ? uv.getY(i) : (uv.getY(i) + (pic < 2 ? 1 : 0)) / 2);
    const face = new THREE.Mesh(geo, mat); face.position.set(0, y, 0.2); g.add(face);
    M.box(g, W + 0.5, H + 0.5, 0.3, '#23282d', 0, y, 0); M.box(g, W + 0.5, 0.12, 1, '#3a4148', 0, y - H / 2 - 0.3, 0.5);
    M.cyl(g, 0.3, y - H / 2, '#3a4148', 0, (y - H / 2) / 2, -0.35); for (const x of [-3.6, 0, 3.6]) M.box(g, 0.5, 0.14, 0.3, '#fff3d0', x, y - H / 2 - 0.16, 0.95);
    this.place(g, s, side * (ROAD_HALF + 1.5), Math.PI + side * 0.16); c.g.add(g);
  }

  crossing(c, sx, r) {
    for (const off of [-3, 3]) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD_HALF - 0.5, 3.2), this.getMat('xwalk', () => new THREE.MeshLambertMaterial({ map: crosswalkTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
      const f = frame(sx + off); cw.rotation.set(-Math.PI / 2, f.h, 0, 'YXZ'); cw.position.set(f.x, 0.04, f.z); c.g.add(cw);
    }
    for (const side of [-1, 1]) {
      this.inst(c, 'signal_mast', sx - side * 6, side * (ROAD_HALF + 1.2), side > 0 ? Math.PI : 0);
      this.inst(c, 'ped_signal', sx + side * 5, side * (ROAD_HALF + 1.0), FACE(side));
      if (r() < 0.7) this.inst(c, 'parking_sign', sx + side * 14, side * (ROAD_HALF + 0.8), FACE(side));
    }
  }
  wires(c, s0, s1) {
    const g = c.g;
    for (let s = s0; s < s1; s += 10) for (const d of [-2.2, 2.2]) this.place(M.box(g, 0.022, 0.022, 10.2, '#33363a', 0, 6.2, 0), s + 5, d);
    for (let s = s0 + 10; s < s1; s += 30) { this.place(M.box(g, 2 * ROAD_HALF + 2, 0.022, 0.022, '#33363a', 0, 6.35, 0), s, 0); for (const side of [-1, 1]) this.place(M.cyl(g, 0.075, 6.8, '#2c3033', 0, 3.4, 0), s, side * (ROAD_HALF + 0.8)); }
  }
  // decorative walkers; how many are drawn depends on the graphics setting, never the gameplay
  crowd(c, s0, r, theme, n, dBase = ROAD_HALF + 3.8, dSpread = 1.4) {
    for (let i = 0; i < n; i++) {
      const side = r() < 0.5 ? -1 : 1, v = (r() < 0.5 ? -1 : 1) * (1.1 + r() * 0.6), key = walkerKey(theme, (r() * PEOPLE) | 0);
      const w = { key, h: null, rank: r(), s: s0 + r() * CH, d: side * (dBase + r() * dSpread), v, ph: r() };
      c.walkers.push(w);
    }
  }

  highway(c, s0, s1, zone, th, r, ci) {
    for (let s = s0 + r() * 6; s < s1; s += 6 + r() * 10) for (const side of [-1, 1]) if (r() < 0.6) {
      const kind = th.tree === 'prairie' ? (r() < 0.2 ? 'fall' : null) : r() < 0.6 ? (th.tree === 'snowpine' ? 'snowpine' : 'pine') : th.tree;
      if (kind) this.inst(c, TREE_GLB[kind], s, side * (ROAD_HALF + 8 + r() * 40), r() * 6, 1 + r() * 0.5);
    }
    if (zone.id === 'prairies') for (const side of [-1, 1]) { const f = M.wheatField(CH, 50); this.place(f, s0 + CH / 2, side * (ROAD_HALF + 32), 0); c.g.add(f); }
    if (ci % 4 === 0 && BILLBOARDS[zone.id]) {
      const list = BILLBOARDS[zone.id], bb = list[(ci / 4) % list.length | 0], side = (ci / 4) % 2 ? 1 : -1, bg = new THREE.Group();
      M.box(bg, 0.5, 7, 0.5, '#555', -4, 3.5, 0); M.box(bg, 0.5, 7, 0.5, '#555', 4, 3.5, 0);
      M.sign(bg, bb[0], bb[1], bb[2], 12, 0, 8.5, 0.3, 0, { w: 512, h: 192, border: '#ffffff' });
      this.place(bg, s0 + 20, side * (ROAD_HALF + 9), side > 0 ? 2.3 : -2.3); c.g.add(bg);
    }
  }

  // Niagara Parkway: balustrade promenade on the gorge edge, the river far below, parkland and hotels on the right
  parkway(c, s0, s1, th, r, ci) {
    const g = c.g;
    const rm = this.getMat('river', () => { const t = riverTexture('#1f6f73', 'rgba(255,255,255,0.45)').clone(); t.needsUpdate = true; t.repeat.set(1, 1); this.riverTex = t; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25 }); });
    const rockM = this.getMat('gorgeRock', () => new THREE.MeshLambertMaterial({ color: '#8b7f6c', side: THREE.DoubleSide, map: sidewalkTexture('#8b7f6c', 'stone') }));
    const grassM = this.getMat('parkGrass', () => new THREE.MeshLambertMaterial({ color: '#2f6424' }));
    g.add(this.ribbon(s0, s1, -190, -ROAD_HALF - 8, -GORGE, rm, 1, false, 40), this.wallStrip(s0, s1, -ROAD_HALF - 7.9, -GORGE, 0, rockM), this.ribbon(s0, s1, ROAD_HALF + 4, ROAD_HALF + 700, -0.22, grassM, 1, false, 40));
    if (s1 > BANK[0] && s0 < BANK[1]) for (let s = Math.max(s0, BANK[0]); s < Math.min(s1, BANK[1]); s += 4 + r() * 4) { // woods on the bank past the Horseshoe
      const d = -ROAD_HALF - 25 - r() * 24; this.inst(c, r() < 0.7 ? 'tree_summer' : 'pine', s, d, r() * 6, 1.1 + r() * 0.8, bankHeight(s, d) - 0.3);
      if (r() < 0.6 && Math.abs(s - CLOCK_S) > 16) this.inst(c, 'flowerbed', s, -ROAD_HALF - 11 - r() * 4, r() * 6, 1, bankHeight(s, -ROAD_HALF - 12) - 0.1);
    }
    for (let s = s0; s < s1; s += 6) this.inst(c, 'balpost', s, -ROAD_HALF - 7.2);
    for (let s = s0 + 5; s < s1; s += 18) for (const side of [-1, 1]) {
      const dd = side < 0 ? -ROAD_HALF - 6.2 : ROAD_HALF + 1.0;
      this.inst(c, 'lantern_maple', s, dd, side < 0 ? Math.PI / 2 : -Math.PI / 2); this.inst(c, 'st_basket', s, dd, 0, 1.1, 4.2);
    }
    for (let s = s0 + r() * 8; s < s1; s += 5 + r() * 9) this.inst(c, 'stand:' + ((r() * 4) | 0), s, -ROAD_HALF - 6.1 + r() * 0.6, Math.PI / 2 + (r() - 0.5) * 0.8, 1, 0.16);
    for (let s = s0 + r() * 8; s < s1; s += 7 + r() * 6) {
      if (r() < 0.85) this.inst(c, r() < 0.8 ? 'tree_summer' : 'pine', s, ROAD_HALF + 48 + r() * 26, r() * 6, 1.6 + r() * 0.8);
      if (r() < 0.12) this.inst(c, 'tree_summer', s, ROAD_HALF + 7.5, r() * 6, 0.8);
      if (r() < 0.7) this.inst(c, 'flowerbed', s, ROAD_HALF + 5.5, r() < 0.5 ? 0 : Math.PI);
    }
    this.tower(c, s0 + 15 + r() * 30, ROAD_HALF + 84 + r() * 34, 24 + r() * 14, 34 + r() * 60, 20, [0xe9e2d0, 0xcfd8dc, 0xd8c3a5][(r() * 3) | 0]);
    const wk = this.getMat('walk' + th.walk, () => new THREE.MeshLambertMaterial({ map: sidewalkTexture(th.walk, th.walkStyle) }));
    g.add(this.ribbon(s0, s1, ROAD_HALF + 0.8, ROAD_HALF + 4, 0.16, wk, 6, false, 3), this.ribbon(s0, s1, -ROAD_HALF - 7.9, -ROAD_HALF - 0.8, 0.16, wk, 6, false, 3));
  }

  // Tim's drive-thru canopy over the right-hand lane
  driveThru(s) {
    const g = new THREE.Group(), d = LANES[3], L = DT_LEN;
    for (const ds of [0, L]) for (const dd of [-2.7, 2.7]) { const p = M.box(g, 0.4, 4.6, 0.4, '#5a2a1a', 0, 2.3, 0); this.place(p, s + ds, d + dd, 0); }
    // roof as short pieces so it follows the road's curve
    for (let x = 0; x < L; x += 2) {
      const r = M.box(g, 6.2, 0.5, 2.1, '#c8102e', 0, 4.85, 0); this.place(r, s + x + 1, d, 0);
      const t = M.box(g, 6.3, 0.18, 2.1, '#f4f1e6', 0, 4.5, 0); this.place(t, s + x + 1, d, 0);
    }
    // red lane under the canopy and the pickup window on the kerb side
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, L + 4), M.mat('#8c3a2e'));
    lane.rotation.order = 'YXZ'; const f = toWorld(s + L / 2, d); lane.position.set(f.x, 0.03, f.z); lane.rotation.set(-Math.PI / 2, f.h, 0); g.add(lane);
    const booth = M.box(g, 1.6, 3, 4, '#6b3a24', 0, 1.5, 0); this.place(booth, s + L / 2, ROAD_HALF + 0.9, 0);
    const win = M.box(g, 0.1, 1.1, 2.2, '#ffe7a8', 0, 1.7, 0); this.place(win, s + L / 2, ROAD_HALF + 0.05, 0);
    const st = signTexture(["TIM'S DRIVE-THRU", 'FULL BOOST →'], '#c8102e', '#ffffff', { w: 512, h: 160, leaf: '#ffffff' });
    for (const [ds, rot] of [[-0.2, Math.PI], [L + 0.2, 0]]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(6, 6 / st.aspect), new THREE.MeshBasicMaterial({ map: st.tex }));
      const w = toWorld(s + ds, d); b.position.set(w.x, 4.6 + 6 / st.aspect / 2 + 0.15, w.z); b.rotation.y = w.h + rot; g.add(b);
    }
    return g;
  }

  gate(s, lines, bg, fg, checker) {
    const g = new THREE.Group();
    const f = frame(s);
    for (const side of [-1, 1]) {
      const p = M.box(g, 1.2, 9, 1.2, '#f4f1e6', 0, 4.5, 0);
      this.place(p, s, side * (ROAD_HALF + 1.5), 0);
    }
    const st = signTexture(lines, bg, fg, { w: 1024, h: 128, leaf: '#ffffff' });
    for (const back of [0, Math.PI]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD_HALF + 3, (2 * ROAD_HALF + 3) / st.aspect), new THREE.MeshBasicMaterial({ map: st.tex }));
      b.position.set(f.x, 8.2, f.z); b.rotation.y = f.h + Math.PI + back;
      g.add(b);
    }
    if (checker) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD_HALF, 3), new THREE.MeshLambertMaterial({ map: checkerTexture() }));
      c.rotation.x = -Math.PI / 2; c.rotation.z = f.h; // lay flat, aligned across the road
      c.rotation.order = 'YXZ'; c.rotation.set(-Math.PI / 2, f.h, 0, 'YXZ');
      c.position.set(f.x, 0.05, f.z);
      g.add(c);
    }
    return g;
  }


  // A big city bus terminal: angled bays under long canopies, bay signs, waiting passengers, glass concourse behind.
  * busTerminal(c, s0, s1, r, zone) {
    const g = c.g, H = 6.2, D0 = ROAD_HALF + 2.6, D1 = ROAD_HALF + 21;
    const concrete = this.getMat('termwalk', () => new THREE.MeshLambertMaterial({ map: sidewalkTexture('#cfcac0', 'slab') }));
    const asphalt = this.getMat('termasph', () => new THREE.MeshStandardMaterial({ color: '#7d8186', roughness: 0.9 }));
    const roofM = this.getMat('termroof', () => new THREE.MeshStandardMaterial({ color: '#eef1f2', roughness: 0.6, side: THREE.DoubleSide }));
    const roofUnder = this.getMat('termroofu', () => new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.6, side: THREE.DoubleSide }));
    const firstBay = Math.round((s0 - (zone.start + TERM0)) / BAY_GAP);
    for (const side of [-1, 1]) {
      const sd = (a, b) => (side > 0 ? [a, b] : [-b, -a]);
      g.add(this.ribbon(s0, s1, ...sd(ROAD_HALF + 0.6, D0), 0.16, concrete, 2, false, 6), this.ribbon(s0, s1, ...sd(D0, D1 - 3), 0.04, asphalt, 1, false, 44), this.ribbon(s0, s1, ...sd(D1 - 3, D1 + 8), 0.16, concrete, 4, false, 6),
        this.ribbon(s0, s1, ...sd(ROAD_HALF + 1.2, D1 + 4), H + 0.35, roofM, 1), this.ribbon(s0, s1, ...sd(ROAD_HALF + 1.2, D1 + 4), H, roofUnder, 1));
      for (let s = s0; s < s1; s += 10) {
        this.place(M.box(g, 0.6, 0.9, 10.05, '#1b7a3e', 0, H + 0.2, 0), s + 5, side * (ROAD_HALF + 1.2));
        this.place(M.box(g, 0.2, 0.25, 10.05, '#f4f4f0', 0, H + 0.75, 0), s + 5, side * (ROAD_HALF + 1.2));
      }
      for (let s = s0 + 6; s < s1; s += 12) for (const dd of [D0 + 0.6, D1 - 1.5]) { this.place(M.cyl(g, 0.2, H, '#d9dde0', 0, H / 2, 0), s, side * dd); this.place(M.cyl(g, 0.34, 0.4, '#9aa3a8', 0, 0.2, 0), s, side * dd); }
      this.tower(c, (s0 + s1) / 2, side * (D1 + 9), s1 - s0 + 0.2, 11, 10, 0xc9d3d8);
      this.place(M.box(g, 10.6, 0.6, s1 - s0 + 0.2, '#1b7a3e', 0, 11.2, 0), (s0 + s1) / 2, side * (D1 + 9));
      yield;
      let n = 0;
      for (let s = s0 + BAY_GAP / 2; s < s1; s += BAY_GAP, n++) {
        const bayNo = firstBay + n + 1 + (side > 0 ? 0 : 40), sgn = new THREE.Group();
        M.box(sgn, 0.08, 0.8, 0.08, '#333', 0, H - 0.4, 0);
        M.sign(sgn, [String(bayNo)], '#1b7a3e', '#fff', 1.3, 0, H - 1.25, 0.06, 0, { w: 128, h: 128 });
        this.place(sgn, s, side * (D0 + 0.2)); sgn.rotation.y += Math.PI; g.add(sgn);
        this.place(M.box(g, 0.15, 0.02, 14, '#f2f0e6', 0, 0.06, 0), s - BAY_GAP / 2, side * (D0 + 8), side > 0 ? Math.PI / 2 - 0.6 + Math.PI : -Math.PI / 2 + 0.6 + Math.PI);
        if (r() < 0.85) this.inst(c, 'citybus', s, side * (D0 + 8.5), side > 0 ? Math.PI / 2 - 0.6 : -Math.PI / 2 + 0.6, 1, 0, [0x1b7a3e, 0x1b7a3e, 0xc8102e][(r() * 3) | 0]);
        const rl = new THREE.Group(); M.box(rl, 0.06, 0.06, BAY_GAP - 3, '#222', 0, 1.0, 0); M.box(rl, 0.06, 0.06, BAY_GAP - 3, '#222', 0, 0.55, 0);
        for (let z = -(BAY_GAP - 3) / 2; z <= (BAY_GAP - 3) / 2; z += 1.1) M.box(rl, 0.06, 1.0, 0.06, '#222', 0, 0.6, z);
        this.place(rl, s + 1.5, side * (ROAD_HALF + 1.4)); g.add(rl);
        const np = 1 + ((r() * 3) | 0);
        for (let i = 0; i < np; i++) this.inst(c, 'stand:' + ((r() * 4) | 0), s + (r() - 0.5) * 6, side * (D1 - 2 + r() * 2.5), (side > 0 ? -1 : 1) * Math.PI / 2 + (r() - 0.5) * 0.8, 1, 0.16);
        if (n % 2 === 0) this.inst(c, 'bench', s + 3, side * (D1 + 1.5), side > 0 ? -Math.PI / 2 : Math.PI / 2, 1, 0.16);
      }
      yield;
    }
    this.crowd(c, s0, r, 'summer', 3, ROAD_HALF + 1.7, 0.4);
  }


  place(obj, s, d, rot = 0) {
    toWorld(s, d, _w); obj.position.x = _w.x; obj.position.y += _w.y; obj.position.z = _w.z; obj.rotation.y = _w.h + rot;
  }

  // a vertical strip along the road at offset d, from height y0 to y1 (gorge walls, cliffs)
  wallStrip(s0, s1, d, y0, y1, material) {
    const rows = Math.ceil((s1 - s0) / STEP) + 1;
    const pos = new Float32Array(rows * 6), uv = new Float32Array(rows * 4), idx = [];
    for (let i = 0; i < rows; i++) {
      const s = Math.min(s1, s0 + i * STEP), a = toWorld(s, d);
      pos.set([a.x, a.y + y0, a.z, a.x, a.y + y1, a.z], i * 6);
      uv.set([s / 6, 0, s / 6, (y1 - y0) / 6], i * 4);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material); m.receiveShadow = true;
    return m;
  }

  ribbon(s0, s1, d0, d1, y, material, uRepeat = 1, vertical = false, vScale = 22) {
    const rows = Math.ceil((s1 - s0) / STEP) + 1;
    const pos = new Float32Array(rows * 2 * 3), uv = new Float32Array(rows * 2 * 2);
    const idx = [];
    for (let i = 0; i < rows; i++) {
      const s = Math.min(s1, s0 + i * STEP);
      const a = toWorld(s, d0), b = toWorld(s, d1);
      pos.set([a.x, a.y + y, a.z, b.x, b.y + y, b.z], i * 6);
      const v = vertical ? s / 2 : s / vScale;
      uv.set([0, v, uRepeat === 6 ? (d1 - d0) / vScale : 1, v], i * 4);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // make sure triangles face up (counter-clockwise seen from above)
    // first triangle is (a0, a1, b0): a0 at offset 0, b0 at 3, a1 at 6
    const x0 = pos[0], z0 = pos[2], x1 = pos[6], z1 = pos[8], x2 = pos[3], z2 = pos[5];
    const cy = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
    if (cy < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.setIndex(idx);
    const nrm = new Float32Array(rows * 2 * 3);
    for (let i = 0; i < rows * 2; i++) nrm[i * 3 + 1] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    return m;
  }

  wall(s0, s1, d, h, material) {
    const rows = Math.ceil((s1 - s0) / STEP) + 1;
    const pos = new Float32Array(rows * 2 * 3), uv = new Float32Array(rows * 2 * 2);
    const idx = [];
    for (let i = 0; i < rows; i++) {
      const s = Math.min(s1, s0 + i * STEP);
      const a = toWorld(s, d);
      pos.set([a.x, a.y, a.z, a.x, a.y + h, a.z], i * 6);
      uv.set([0, s / 2, 1, s / 2], i * 4);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return new THREE.Mesh(geo, material);
  }


  getRoadMat(theme) {
    // fall and rain roads are wet: a glossy PBR surface that picks up the sky reflections
    const wet = theme === 'fall' || theme === 'rain';
    return this.getMat('road' + theme, () => roadMaterial(roadTexture(theme), wet ? { rough: 0.5, wet: 0.8, tone: 0.78 } : theme === 'tracks' ? { shade: 0.9, wet: 0.35 } : theme === 'snow' ? { tone: 0.78, snow: 0.95, wet: 0.3 } : { tone: 0.78 }));
  }
  getMat(key, make) {
    if (!this.matCache.has(key)) this.matCache.set(key, make());
    return this.matCache.get(key);
  }


  // ---------- Streaming ----------
  range(s) { return [Math.max(0, Math.floor((s - 80) / CH)), Math.min(Math.floor((TOTAL - 1) / CH), Math.floor((s + this.q.view + (s > HILL.s0 - 100 && s < HILL.s1 - 200 ? 240 : 0)) / CH))]; }
  request(s, v = 0) {
    const [c0, c1] = this.range(s + v * 1.2); // look further ahead the faster you go
    for (let ci = Math.max(0, Math.floor((s - 80) / CH)); ci <= c1; ci++) if (!this.chunks.has(ci)) {
      const key = 'chunk:' + ci;
      if (!this.jobs.has(key)) this.jobs.add(key, 10 + ci - c0, () => this.buildChunk(ci), (c) => { this.chunks.set(ci, c); this.scene.add(c.g); this.dirty = true; });
    }
  }
  ready(s, blocks) { const c0 = Math.max(0, Math.floor((s - 60) / CH)); for (let i = c0; i < c0 + blocks; i++) if (!this.chunks.has(i)) return false; return true; }
  disposeChunk(c) {
    c.g.traverse((o) => o.geometry?.dispose());
    this.scene.remove(c.g);
  }
  // back to the start line: blocks that are still valid are kept, so a restart is instant
  reset(s = 0) {
    const [c0, c1] = this.range(s);
    this.jobs.cancel((k) => k.startsWith('chunk:'));
    for (const [ci, c] of this.chunks) if (ci < c0 || ci > c1) { this.disposeChunk(c); this.chunks.delete(ci); }
    this.dirty = true;
  }

  updateLandmarks(s) {
    for (const l of this.landmarks) {
      const near = l.s > s - l.behind && l.s < s + l.view;
      if (near && !l.obj && !l.ready) { this.queueLandmark(l, 30); this.jobs.raise('land:' + l.i, 30); }
      if (l.ready && near !== !!l.obj) { if (near) { l.obj = l.ready; this.scene.add(l.obj); } else { this.scene.remove(l.obj); l.obj = null; } }
      if (l.obj && l.obj.userData.beam) l.obj.userData.beam.rotation.x = Math.sin(this.time * 1.5) * 0.25;
      if (l.obj && l.obj.userData.update && Math.abs(l.s - s) < 900) l.obj.userData.update(this.time);
    }
  }
  queueLandmark(l, prio) {
    const self = this;
    this.jobs.add('land:' + l.i, prio, function* () {
      let o = l.build(rng(l.seed)); if (o?.next) o = yield* o; if (!o) return null;
      yield;
      if (l.world) { // comes in world coordinates already, in a still part to merge and a part that moves
        const b = new THREE.Group(); yield; for (const p of bake(o.still)) b.add(new THREE.Mesh(p.geo, p.mat)); yield;
        b.add(o.move); b.userData.update = o.update; return b;
      }
      if (!o.userData.update && !o.userData.beam) { const b = new THREE.Group(); for (const p of bake(o)) { const m = new THREE.Mesh(p.geo, p.mat); m.receiveShadow = true; b.add(m); } o = b; }
      o.scale.setScalar(l.scale); self.place(o, l.s, l.d, l.rot); o.position.y += l.y; if (l.at) { o.position.x = l.at[0]; o.position.z = l.at[1]; }
      if (l.faceS !== undefined) { const t = toWorld(l.faceS, 0); o.rotation.y = Math.atan2(t.x - o.position.x, t.z - o.position.z); }
      yield; return o;
    }, (o) => { if (o && self.onLandmark) self.onLandmark(o).then(() => { l.ready = o; }); else l.ready = o; });
  }
  // Build one block of every zone and throw it away: draws all the road, wall and shop pictures now, not mid-race.
  * prewarm(upload, compile) {
    const tz = ZONES.find((z) => z.id === 'toronto');
    for (const s of [...ZONES.map((z) => z.start + z.len * 0.5), tz.start + TERM0 + CH, tz.start + TERM0, MALL.s0 + 150, LOOP.s0 + 10, LOOP.s1 - 10, DRIVE_THRUS[0], LOOP.mid, HILL.s0 + 580]) {
      const c = yield* this.buildChunk(Math.floor(s / CH));
      const seen = new Set(); c.g.traverse((o) => { if (o.isMesh) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap']) if (o.material[k]) seen.add(o.material[k]); });
      for (const t of seen) if (t.image && (t.image.width || t.image.data)) { upload(t); yield; }
      compile(c.g); yield; // shaders too: one that is first built mid-race stops the game for a tenth of a second
      c.g.traverse((o) => o.geometry?.dispose()); yield;
    }
  }
  prebuildLandmarks() { for (const l of this.landmarks) if (!l.ready) this.queueLandmark(l, 60 + l.i); }

  // copy the visible street into the instanced meshes, one group of objects a frame, and only when the view has moved
  refresh(camera, q, dyn) {
    camera.updateMatrixWorld(); this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this._pm);
    const cx = camera.position.x, cz = camera.position.z;
    const yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    for (const c of this.chunks.values()) {
      this._sph.center.copy(c.mid); const dx = c.mid.x - cx, dz = c.mid.z - cz;
      c.g.visible = c.visible = dx * dx + dz * dz < 8100 || this.frustum.intersectsSphere(this._sph);
    }
    if (this.dirty) { this.dirty = false; this.lastSeen.fill(null); }
    const seen = viewFromAbove(camera), stale = (l, far, turned) => !l || (l.x - cx) ** 2 + (l.z - cz) ** 2 > far * far || Math.abs(yaw - l.yaw) > turned;
    const cut = stale(this.lastCopy, 25, 0.3); this.lastCopy = { x: cx, z: cz, yaw }; // a new scene: everything at once
    this.turn = (this.turn + 1) % TURNS;
    for (let t = 0; t < TURNS; t++) {
      if (!cut && (t !== this.turn || !stale(this.lastSeen[t], 3, 0.02))) continue;
      this.lastSeen[t] = this.lastCopy; this.statics.begin(t);
      for (const c of this.chunks.values()) if (c.visible) this.statics.addSet(c.set, cx, cz, q, seen, t);
      this.statics.commit(t);
    }
    // walkers: only their position moves here, the walking itself happens on the graphics card
    for (const c of this.chunks.values()) if (c.visible) for (const w of c.walkers) {
      if (w.rank > q.crowd) continue;
      toWorld(w.s + w.v * this.time, w.d, _w); // time-based, so skipped frames never matter
      const dx = _w.x - cx, dz = _w.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > 150 * 150) continue;
      if (!w.h) { const p = getProto(w.key); if (!p) continue; w.h = makeHandle(p, 0xffffff, w.ph, Math.abs(w.v) * 0.85); }
      setYaw(w.h.m, _w.x, _w.y + 0.16, _w.z, _w.h + (w.v > 0 ? 0 : Math.PI)); dyn.addOne(w.h, d2, q);
    }
  }

  // ---------- Per-frame ----------
  update(dt, s, camera, v = 0, sunDir = null) {
    this.time += dt;
    const [c0, c1] = this.range(s);
    for (const [ci, c] of this.chunks) if (ci < c0 || ci > c1 + 2) { this.disposeChunk(c); this.chunks.delete(ci); this.dirty = true; }
    this.request(s, v);
    // last resort: the block right in front of you must exist
    for (let ci = c0; ci <= Math.floor((s + 120) / CH); ci++) if (!this.chunks.has(ci) && this.jobs.has('chunk:' + ci)) this.jobs.finish('chunk:' + ci);
    this.updateLandmarks(s);
    if (this.riverTex) this.riverTex.offset.y = (-this.time * 0.12) % 1;
    for (const c of this.chunks.values()) if (c.anim && c.visible) for (const o of c.anim) o.userData.update(this.time);

    // environment blend
    const z = zoneAt(s);
    const zi = ZONES.indexOf(z);
    const prev = ZONES[Math.max(0, zi - 1)];
    const t = zi === 0 ? 1 : smooth(Math.min(1, (s - z.start) / 260));
    const A = hexes(THEMES[prev.id]), B = hexes(THEMES[z.id]);
    for (const k of ['sky', 'horizon', 'fog', 'ground']) this.env[k].copy(A[k]).lerp(B[k], t);
    this.env.light = THEMES[prev.id].light + (THEMES[z.id].light - THEMES[prev.id].light) * t;
    this.skyMat.uniforms.top.value.copy(this.env.sky);
    this.skyMat.uniforms.bottom.value.copy(this.env.horizon);
    this.groundMat.color.copy(this.env.ground);
    this.scene.fog.color.copy(this.env.fog);

    this.sky.position.copy(camera.position);
    // mountains fade in from the end of the prairies to Vancouver
    const mStart = MOUNTAINS_S;
    const mAmt = Math.max(0, Math.min(1, (s - mStart) / 400));
    this.backdrop.visible = mAmt > 0.01;
    if (this.backdrop.visible) {
      this.backdrop.position.set(camera.position.x, 0, camera.position.z);
      for (const m of this.backdropMats) m.opacity = mAmt;
      this.backdropMats[0].color.copy(this.env.fog).lerp(_c1.set('#6f7f96'), 0.55);
      this.backdropMats[2].color.copy(this.env.fog).lerp(_c1.set('#8a9ab0'), 0.3);
    }
    { const u = this.skyMat.uniforms; u.t.value = this.time; if (sunDir) u.sunDir.value.copy(sunDir); u.glow.value = Math.max(0.35, Math.min(1, this.env.light - 0.2)); u.amount.value = { rain: 0.95, snow: 0.85 }[THEMES[z.id].weather] || 0.52; }
    this.ground.position.x = camera.position.x; this.ground.position.z = camera.position.z;
    { const z = zoneAt(s); this.ground.position.y = z.id === 'niagara' ? -GORGE - 1 : -0.3; }

    // weather
    let wkind = THEMES[z.id].weather;
    if (z.id === 'vancouver' && Math.floor(s / 700) % 2 === 1) wkind = 'blossom';
    const f = frame(s, _a); _vel.set(f.fx * v, 0, f.fz * v);
    if (this.weatherNow) wkind = this.weatherNow; // the Daily Drive can bring its own
    this.weather.update(dt, wkind, 1, this.q.particles, camera.position, _vel, Math.min(1, this.env.light));
  }
}
function smooth(t) { return t * t * (3 - 2 * t); }
const hexCache = new Map();
function hexes(th) {
  if (hexCache.has(th)) return hexCache.get(th);
  const o = { sky: new THREE.Color(th.sky), horizon: new THREE.Color(th.horizon), fog: new THREE.Color(th.fog), ground: new THREE.Color(th.ground) };
  hexCache.set(th, o);
  return o;
}
