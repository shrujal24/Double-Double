// Scenery: road, sidewalks, buildings, shops, trees, landmarks, sky, weather.
import * as THREE from 'three';
import { ZONES, zoneAt, frame, toWorld, rng, ROAD_HALF, START_S, FINISH_S, TOTAL, LANES } from './track.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { PROPS, makeProp, preloadProps } from './props.js';
import { hasModel, model, modelSize } from './assets.js';
import { crosswalkTexture, manholeTexture, riverTexture, chevronTexture, roadTexture, curbTexture, sidewalkTexture, facadeTexture, signTexture, checkerTexture, dotTexture, leafSpriteTexture } from './textures.js';
import * as M from './models.js';
import { SWARMS, DRIVE_THRUS, DT_LEN } from './entities.js';

// ---------- Themes ----------
function cnTowerAny(r) {
  if (!hasModel('cn_tower')) return M.cnTower(r);
  const g = new THREE.Group(); const t = model('cn_tower'); t.scale.setScalar(0.5); g.add(t); return g;
}

// Blender-built street buildings used per city (front row)
const GLB_SETS = {
  toronto: ['bldg_victorian', 'bldg_condo', 'bldg_modern', 'bldg_condo'],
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
  toronto:   { sky: '#5fb7ec', horizon: '#fde7c0', fog: '#cfe6f0', ground: '#8dbb5f', light: 1.25, tree: 'summer', walk: '#c9c2b6', curb: ['#c9c7c1', '#b3b1ab'], road: 'tracks', weather: null,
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

// Landmarks: [zone, offset s into zone, side d, builder, scale]
const GORGE = 44; // depth of the Niagara gorge below the Parkway
const glbOr = (name, fb) => { const o = model(name); if (!o) return null; /* not loaded yet: try again next frame */ const g = new THREE.Group(); g.add(o); return g; };
const LANDMARKS = [
  // [zone, metres into zone, side offset d, builder, scale, {rot, view, behind}]
  ['niagara', 980, -190, M.niagaraFalls, 1.1, { faceS: 500, view: 1800, behind: 700, y: -GORGE }],
  ['niagara', 300, 70, M.ferrisWheel, 1, { rot: -Math.PI / 2 }],
  ['niagara', 700, 150, M.skylonTower, 1.1, { view: 2200 }],
  ['niagara', 150, 32, () => M.bigSign(['Clifton Hilarious', 'Wax Museum · Fudge · Arcade'], '#8338ec', '#ffd23f', 16), 1, { rot: -2.2 }],
  ['niagara', 560, 32, () => M.bigSign(['Niagara Parkway', 'Montréal 650 km'], '#1b6e3a', '#fff', 14), 1, { rot: -2.2 }],
  ['niagara', 880, 34, () => M.bigSign(['Honeymoon Capital', 'of the World!'], '#e63946', '#fff', 15), 1, { rot: -2.2 }],
  ['toronto', 230, 46, () => glbOr('mall', M.domeStadium), 1, { rot: -Math.PI / 2 }],
  ['toronto', 520, -95, () => glbOr('twist_towers', M.domeStadium), 1, { view: 2500, rot: 0.4 }],
  ['toronto', 1300, -260, M.rollerCoaster, 1.3],
  ['toronto', 2000, 46, cnTowerAny, 0.85], ['toronto', 2060, -95, M.domeStadium, 1],
  ['montreal', 250, -220, M.mountRoyal, 1], ['montreal', 1250, 200, M.olympicTower, 1], ['montreal', 1900, -110, M.basilica, 1.2], ['montreal', 2600, 240, M.mountRoyal, 0.9],
  ['prairies', 250, 90, M.grainElevator, 1.3], ['prairies', 650, -110, () => M.grainElevator('MANITOBAA'), 1.3],
  ['calgary', 500, 140, M.calgaryTower, 1], ['calgary', 1400, -160, M.saddledome, 1],
  ['calgary', 1900, 110, M.pumpjack, 1.5], ['calgary', 1980, 130, M.pumpjack, 1.5],
  ['rockies', 600, 130, () => M.lake('#2ec4b6', 220, 140), 1],
  ['vancouver', 700, 180, M.geoDome, 1], ['vancouver', 1300, -260, M.suspensionBridge, 1.1],
  ['vancouver', 1500, -60, (r) => M.cherryPark(r), 1], ['vancouver', 2000, 32, M.steamClock, 1.2], ['vancouver', 2600, 170, M.sailsPier, 1.2],
  ['vancouver', 2700, 300, () => M.lake('#2f6f8f', 600, 400), 1],
];

const CH = 60;          // chunk length in metres
const STEP = 4;         // road mesh resolution

const TREE_GLB = { summer: 'tree_summer', fall: 'tree_fall', blossom: 'tree_cherry', bare: 'tree_winter', pine: 'pine', snowpine: 'pine_snow' };
// Blender model when loaded, code-built fallback otherwise
const gm = (name, fallback) => model(name) || fallback();
const treeAny = (kind, r) => { const n = TREE_GLB[kind]; return (n && model(n)) || M.tree(kind, r); };

export class World {
  constructor(scene, quality) {
    this.scene = scene;
    preloadProps();
    this.q = quality;
    this.chunks = new Map();
    this.landmarks = LANDMARKS.map(([zid, off, d, build, scale, o = {}], i) => {
      const z = ZONES.find((zz) => zz.id === zid);
      return { s: z.start + off, d, build, scale, seed: 77 + i, obj: null, rot: o.rot ?? Math.PI, view: o.view ?? 1500, behind: o.behind ?? 500, faceS: o.faceS !== undefined ? z.start + o.faceS : undefined, y: o.y || 0 };
    });
    this.walkers = [];
    this.roadMat = new Map();
    this.time = 0;
    this.buildSky();
    this.buildGround();
    this.buildBackdrop();
    this.buildWeather();
    const h0 = hexes(THEMES.toronto);
    this.env = { sky: h0.sky.clone(), horizon: h0.horizon.clone(), fog: h0.fog.clone(), ground: h0.ground.clone(), light: 1.2 };
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1800, 24, 12);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#5fb7ec') }, bottom: { value: new THREE.Color('#fde7c0') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = clamp(vP.y*2.2+0.05,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(t,0.8)),1.0); }',
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    // sun / clouds
    this.clouds = new THREE.Group();
    const cm = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 });
    const r = rng(9);
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(M.GEO.SPH, cm); m.scale.set(60 + r() * 50, 22 + r() * 12, 40 + r() * 30); m.position.set(j * 45 - 70, r() * 10, r() * 20); c.add(m); }
      const a = r() * Math.PI * 2;
      c.position.set(Math.cos(a) * 900, 260 + r() * 140, Math.sin(a) * 900);
      this.clouds.add(c);
    }
    this.scene.add(this.clouds);
    // sun disc with a soft glow
    const glow = new THREE.SpriteMaterial({ map: dotTexture(), color: '#fff2c4', transparent: true, opacity: 0.9, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    this.sun = new THREE.Sprite(glow); this.sun.scale.set(420, 420, 1);
    this.sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffffff', depthWrite: false, fog: false }));
    this.sunCore.scale.set(90, 90, 1);
    this.scene.add(this.sun, this.sunCore);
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

  buildWeather() {
    const n = this.q.particles;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 120; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 120; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.weatherMats = {
      snow: new THREE.PointsMaterial({ size: 0.45, map: dotTexture(), transparent: true, depthWrite: false, color: '#ffffff' }),
      rain: new THREE.PointsMaterial({ size: 0.22, map: dotTexture(), transparent: true, depthWrite: false, color: '#cfe3f5', opacity: 0.8 }),
      leaves: new THREE.PointsMaterial({ size: 1.0, map: leafSpriteTexture('#e8590c'), transparent: true, depthWrite: false, alphaTest: 0.3 }),
      blossom: new THREE.PointsMaterial({ size: 0.6, map: dotTexture(), transparent: true, depthWrite: false, color: '#ffb3c6' }),
    };
    this.weather = new THREE.Points(geo, this.weatherMats.snow);
    this.weather.frustumCulled = false;
    this.weather.visible = false;
    this.scene.add(this.weather);
  }

  // ---------- Chunks ----------
  buildChunk(ci) {
    const s0 = ci * CH, s1 = Math.min(TOTAL, s0 + CH);
    const zone = zoneAt(s0 + 1);
    const th = THEMES[zone.id];
    const g = new THREE.Group();
    const r = rng(1000 + ci * 7);
    const city = !!zone.city;
    const terminal = zone.id === 'toronto' && s0 >= zone.start + TERM0 && s1 <= zone.start + TERM1;

    // Road ribbon
    g.add(this.ribbon(s0, s1, -ROAD_HALF, ROAD_HALF, 0.02, this.getRoadMat(th.road), 1, false, 44));
    // curbs
    const cm = this.getMat('curb' + (th.curb || ['#d8d8d8', '#888']).join(), () => new THREE.MeshLambertMaterial({ map: curbTexture(...(th.curb || ['#e8e8e8', '#9a9a9a'])) }));
    g.add(this.ribbon(s0, s1, -ROAD_HALF - 0.8, -ROAD_HALF, 0.28, cm, 1, true));
    g.add(this.ribbon(s0, s1, ROAD_HALF, ROAD_HALF + 0.8, 0.28, cm, 1, true));
    g.add(this.wall(s0, s1, -ROAD_HALF, 0.28, cm));
    g.add(this.wall(s0, s1, ROAD_HALF, 0.28, cm));
    // chevron signs on the outside of sharp bends
    for (let s = s0 + 2; s < s1; s += 10) {
      const k = frame(s).k;
      if (Math.abs(k) > 1 / 120) {
        const side = k > 0 ? 1 : -1; // left bend -> outside is on the right
        const ch = new THREE.Group();
        M.box(ch, 0.15, 1.2, 0.15, '#13293d', -1.2, 0.6, 0); M.box(ch, 0.15, 1.2, 0.15, '#13293d', 1.2, 0.6, 0);
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshLambertMaterial({ map: chevronTexture(side > 0 ? -1 : 1), side: THREE.DoubleSide }));
        sg.position.y = 1.9; ch.add(sg);
        this.place(ch, s, side * (ROAD_HALF + 1.6), Math.PI);
        g.add(ch);
      }
    }
    if (city && !th.park) {
      const wm = this.getMat('walk' + th.walk, () => new THREE.MeshLambertMaterial({ map: sidewalkTexture(th.walk, th.walkStyle) }));
      g.add(this.ribbon(s0, s1, -ROAD_HALF - 6, -ROAD_HALF - 0.6, 0.16, wm, 6, false, th.walkStyle === 'brick' ? 3 : 6));
      g.add(this.ribbon(s0, s1, ROAD_HALF + 0.6, ROAD_HALF + 6, 0.16, wm, 6, false, th.walkStyle === 'brick' ? 3 : 6));
    } else {
      const sm = this.getMat('shoulder' + zone.id, () => new THREE.MeshLambertMaterial({ color: th.road === 'snow' ? '#e4ebf1' : '#8e8a7e' }));
      g.add(this.ribbon(s0, s1, -ROAD_HALF - 3, -ROAD_HALF - 0.6, 0.05, sm, 1));
      g.add(this.ribbon(s0, s1, ROAD_HALF + 0.6, ROAD_HALF + 3, 0.05, sm, 1));
    }
    // snowbanks
    if (th.road === 'snow') {
      for (let s = s0 + 3; s < s1; s += 6 + r() * 4) for (const side of [-1, 1]) {
        const b = M.sph(g, 1.6 + r(), '#ffffff', 0, 0, 0, { ry: 0.7 });
        this.place(b, s, side * (ROAD_HALF + 1.4), 0);
      }
    }

    // Niagara Parkway: a stone-balustrade promenade on the gorge edge (left), the river far below,
    // the far cliff with trees, and manicured parkland, flowerbeds and Fallsview hotels on the right
    if (th.park) {
      const rm = this.getMat('river', () => {
        const t = riverTexture('#1f6f73', 'rgba(255,255,255,0.45)').clone(); t.needsUpdate = true; t.repeat.set(1, 1);
        this.riverTex = t;
        return new THREE.MeshLambertMaterial({ map: t });
      });
      const rockM = this.getMat('gorgeRock', () => new THREE.MeshLambertMaterial({ color: '#8b7f6c', side: THREE.DoubleSide, map: sidewalkTexture('#8b7f6c', 'stone') }));
      const grassM = this.getMat('parkGrass', () => new THREE.MeshLambertMaterial({ color: '#5f9e45' }));
      g.add(this.ribbon(s0, s1, -620, -ROAD_HALF - 8, -GORGE + 0.5, rm, 1, false, 40));          // river in the gorge
      g.add(this.wallStrip(s0, s1, -ROAD_HALF - 7.9, -GORGE, 0, rockM));                            // near gorge wall
      g.add(this.wallStrip(s0, s1, -330, -GORGE, 6, rockM));                                        // far cliff
      g.add(this.ribbon(s0, s1, -900, -330, 6, grassM, 1, false, 40));                              // far bank
      g.add(this.ribbon(s0, s1, ROAD_HALF + 4, ROAD_HALF + 700, -0.22, grassM, 1, false, 40));      // parkland
      for (let s = s0 + r() * 20; s < s1; s += 14 + r() * 10) { // trees along the far rim
        const t = treeAny(r() < 0.7 ? 'summer' : 'pine', r); t.scale.setScalar(2 + r()); this.place(t, s, -335 - r() * 40, r() * 6); t.position.y = 6; g.add(t);
      }
      // balustrade: stone posts, a capped rail and black iron pickets
      const wm = this.getMat('baluster', () => new THREE.MeshLambertMaterial({ color: '#d6ccb4' }));
      const iron = this.getMat('iron', () => new THREE.MeshLambertMaterial({ color: '#1c1f22' }));
      for (let s = s0; s < s1; s += 6) {
        const p = M.box(g, 0.7, 1.25, 0.7, '', 0, 0.62, 0, { material: wm }); this.place(p, s, -ROAD_HALF - 7.2, 0);
        const cap = M.box(g, 0.85, 0.14, 0.85, '', 0, 1.3, 0, { material: wm }); this.place(cap, s, -ROAD_HALF - 7.2, 0);
        const rail = M.box(g, 0.12, 0.08, 6, '', 0, 1.05, 0, { material: iron }); this.place(rail, s + 3, -ROAD_HALF - 7.2, 0);
        const rail2 = M.box(g, 0.12, 0.06, 6, '', 0, 0.3, 0, { material: iron }); this.place(rail2, s + 3, -ROAD_HALF - 7.2, 0);
        for (let k = 1; k < 10; k++) { const pk = M.box(g, 0.04, 0.8, 0.04, '', 0, 0.68, 0, { material: iron }); this.place(pk, s + k * 0.6, -ROAD_HALF - 7.2, 0); }
      }
      // lantern posts with hanging baskets on both sides, flower urns on the stone posts
      for (let s = s0 + 5; s < s1; s += 18) for (const side of [-1, 1]) {
        const dd = side < 0 ? -ROAD_HALF - 6.2 : ROAD_HALF + 1.0;
        const l = gm('lantern_maple', () => M.lampPost('#1d3b2a')); this.place(l, s, dd, side < 0 ? Math.PI / 2 : -Math.PI / 2); g.add(l);
        if (hasModel('flower_basket')) { const fb = model('flower_basket'); this.place(fb, s, dd + side * 0.0, 0); fb.position.y = 3.9; g.add(fb); }
      }
      // tourists at the railing, looking at the falls (some taking photos)
      for (let s = s0 + r() * 8; s < s1; s += 5 + r() * 9) {
        const p = M.human(r, { season: 'summer' }); this.place(p, s, -ROAD_HALF - 6.1 + r() * 0.6, Math.PI / 2 + (r() - 0.5) * 0.8); g.add(p);
        if (r() < 0.4) for (const a of p.userData.arms || []) a.rotation.x = -1.4;
      }
      // the park: flowerbeds of hydrangeas and roses, trees, planters
      for (let s = s0 + r() * 8; s < s1; s += 7 + r() * 6) {
        if (r() < 0.6) { const t = treeAny(r() < 0.8 ? 'summer' : 'pine', r); t.scale.setScalar(1.4 + r() * 0.6); this.place(t, s, ROAD_HALF + 9 + r() * 30, r() * 6); g.add(t); }
        if (r() < 0.7) {
          const bed = new THREE.Group();
          for (let k = 0; k < 6; k++) {
            const b = gm('bush', () => M.planter(r, 'toronto')); b.position.set((r() - 0.5) * 5, 0, (r() - 0.5) * 2); b.scale.setScalar(0.8 + r() * 0.5); bed.add(b);
            for (let f = 0; f < 4; f++) M.sph(bed, 0.22, ['#ffffff', '#f6f1ff', '#e63946', '#ff8fab', '#ffd23f'][(r() * 5) | 0], b.position.x + (r() - 0.5) * 1.2, 0.85 + r() * 0.3, b.position.z + (r() - 0.5) * 0.8, { ico: true });
          }
          this.place(bed, s, ROAD_HALF + 5.5, 0); g.add(bed);
        }
      }
      // Fallsview hotels and casino towers set back on the right
      if (ci % 3 === 0 && ci > 4) for (let i = 0; i < 1; i++) {
        const h = 40 + r() * 70, w = 22 + r() * 14;
        const ftex = facadeTexture(['#e9e2d0', '#cfd8dc', '#d8c3a5'][(r() * 3) | 0], '#2d5b73', 20, 8, 1);
        const b = new THREE.Mesh(M.GEO.BOX, this.getMat('hotel' + ftex.uuid, () => new THREE.MeshLambertMaterial({ map: ftex })));
        b.scale.set(w, h, 20); b.position.y = h / 2; b.userData.noShadow = true;
        this.place(b, s0 + 15 + i * 30, ROAD_HALF + 110 + r() * 60, -Math.PI / 2); g.add(b);
      }
      // promenade paving and the right sidewalk
      const wk = this.getMat('walk' + th.walk, () => new THREE.MeshLambertMaterial({ map: sidewalkTexture(th.walk, th.walkStyle) }));
      g.add(this.ribbon(s0, s1, ROAD_HALF + 0.8, ROAD_HALF + 4, 0.16, wk, 6, false, 3));
      g.add(this.ribbon(s0, s1, -ROAD_HALF - 7.9, -ROAD_HALF - 0.8, 0.16, wk, 6, false, 3));
    }
    // next to the Parkway the global ground sinks into the gorge, so neighbouring highway chunks bring their own grass
    { const nz = ZONES.find((z) => z.id === 'niagara');
      if (!th.park && s1 > nz.start - 800 && s0 < nz.end + 800) {
        const gm2 = this.getMat('nearGrass', () => new THREE.MeshLambertMaterial({ color: '#7fb85a' }));
        g.add(this.ribbon(s0, s1, -700, -ROAD_HALF - 0.8, -0.25, gm2, 1, false, 40));
        g.add(this.ribbon(s0, s1, ROAD_HALF + 0.8, 700, -0.25, gm2, 1, false, 40));
      } }
    // Toronto bus terminal (replaces the street for a few blocks)
    if (terminal) this.busTerminal(g, s0, s1, r, zone);
    // Buildings & shops
    else if (city && !th.park) {
      for (const side of [-1, 1]) {
        // drop-in picture props (real shop fronts) reserve a slot on this side
        let resv = null;
        for (const pr of PROPS) {
          if (resv || !pr.zones.includes(zone.id) || r() >= pr.chance) continue;
          const ps = s0 + 8 + r() * Math.max(1, (s1 - s0) - pr.width - 16);
          resv = [ps - 1, ps + pr.width + 1];
          const season = th.road === 'snow' ? 'snow' : 'default';
          const pg = makeProp(pr, season);
          pg.userData.propS = ps + pr.width / 2;
          // stand it at the building line and turn its picture side toward the road,
          // angled a little toward oncoming traffic
          const mid = ps + pr.width / 2, pos = toWorld(mid, side * (ROAD_HALF + 6.8)), aim = toWorld(mid - 12, 0);
          pg.position.set(pos.x, 0, pos.z); pg.lookAt(aim.x, 0, aim.z);
          g.add(pg);
          if (pg.userData.update) (g.userData.anim ||= []).push(pg);
        }
        let s = s0 + r() * 4;
        while (s < s1 - 6) {
          const w = [10, 14, 18][(r() * 3) | 0];
          if (s + w > s1) break;
          if (resv && s + w > resv[0] && s < resv[1]) { s = resv[1] + 0.5; continue; }
          // detailed Blender-built building for most of the front row
          const set = GLB_SETS[zone.id];
          if (set && r() < 0.7) {
            const name = set[(r() * set.length) | 0];
            if (hasModel(name)) {
              const sz = modelSize(name), bw = sz.x, bd = Math.min(sz.z, 16);
              if (s + bw > s1) break;
              if (resv && s + bw > resv[0] && s < resv[1]) { s = resv[1] + 0.5; continue; }
              const o = model(name), mid = s + bw / 2;
              o.traverse((m) => { m.userData.noShadow = true; m.castShadow = false; });
              const pos = toWorld(mid, side * (ROAD_HALF + 6.6 + bd / 2)), aim = toWorld(mid, 0);
              o.position.set(pos.x, 0, pos.z); o.lookAt(aim.x, 0, aim.z);
              g.add(o);
              s += bw + 0.4 + r() * 1.2;
              continue;
            }
          }
          const floors = 2 + ((r() * (zone.id === 'toronto' || zone.id === 'vancouver' ? 9 : 5)) | 0);
          const tall = r() < (zone.id === 'toronto' ? 0.3 : zone.id === 'vancouver' ? 0.25 : zone.id === 'calgary' ? 0.15 : 0.08);
          const fl = tall ? floors + 12 : floors;
          const h = fl * 3.4;
          const depth = 12 + r() * 6;
          const wall = th.walls[(r() * th.walls.length) | 0];
          // modern city: glass towers and condos, with some older low-rise mixed in
          const modernP = { toronto: 0.75, vancouver: 0.8, calgary: 0.65, montreal: 0.4, niagara: 0.5 }[zone.id] ?? 0.5;
          const style = tall ? (r() < 0.6 ? 2 : 3) : (r() < modernP ? (fl >= 5 ? 3 : 2) : (r() < 0.5 ? 1 : 0));
          const ftex = facadeTexture(style === 2 ? '#c9d3d8' : style === 3 ? ['#e9e9e6', '#cfd4d6', '#3a3f44', '#b9b2a6'][(r() * 4) | 0] : wall, th.wins[(r() * 2) | 0], Math.min(fl, 24), Math.max(2, Math.round(w / 3.5)), style);
          const bm = this.getMat('b' + wall + fl + w + style + ftex.uuid, () => new THREE.MeshLambertMaterial({ map: ftex }));
          const b = new THREE.Mesh(M.GEO.BOX, bm);
          b.scale.set(w, h, depth);
          b.position.y = h / 2;
          b.userData.noShadow = true; b.receiveShadow = true; // buildings don't shade the street: only trees dapple it
          this.place(b, s + w / 2, side * (ROAD_HALF + 6.5 + depth / 2), side > 0 ? -Math.PI / 2 : Math.PI / 2);
          g.add(b);
          const bd = new THREE.Group();
          // cornice, storefront glass band, balconies and AC units for a hand-made look
          const trim = shade(wall, -0.25);
          M.box(bd, w + 0.6, 0.7, depth + 0.6, trim, 0, h + 0.1, 0);
          M.box(bd, w - 0.6, 2.6, 0.3, '#4f7f8f', 0, 1.5, -depth / 2 - 0.05);
          for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 2.4) M.box(bd, 0.18, 2.6, 0.4, trim, x, 1.5, -depth / 2 - 0.1);
          M.box(bd, w + 0.2, 0.35, 0.6, trim, 0, 3.05, -depth / 2 - 0.2);
          if (!tall && fl >= 3 && r() < 0.6) for (let f = 1; f < fl; f++) {
            if (r() < 0.45) continue;
            const bx = (r() - 0.5) * (w - 4);
            M.box(bd, 3.2, 0.2, 1.2, trim, bx, f * 3.4 + 0.2, -depth / 2 - 0.6);
            M.box(bd, 3.2, 0.8, 0.08, '#2d3436', bx, f * 3.4 + 0.7, -depth / 2 - 1.18);
          }
          if (r() < 0.5) for (let i = 0; i < 2; i++) M.box(bd, 0.9, 0.6, 0.5, '#d8d8d8', (r() - 0.5) * (w - 2), 4.5 + ((r() * Math.max(1, fl - 1)) | 0) * 3.4, -depth / 2 - 0.3);
          this.place(bd, s + w / 2, side * (ROAD_HALF + 6.5 + depth / 2), side > 0 ? -Math.PI / 2 : Math.PI / 2);
          g.add(bd);
          // roof details
          if (r() < 0.5) { const rt = M.box(g, w * 0.3, 1.5, 3, '#7d7d7d', 0, h + 0.75, 0); this.place(rt, s + w / 2, side * (ROAD_HALF + 6.5 + depth / 2), 0); }
          // shop sign on the ground floor, facing the road
          if (r() < 0.8) {
            const shop = SHOPS[zone.id][(r() * SHOPS[zone.id].length) | 0];
            const st = signTexture(shop[0], shop[1], shop[2], shop[3] || {});
            const sw = Math.min(w - 1.5, 8);
            const sp = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / st.aspect), new THREE.MeshBasicMaterial({ map: st.tex }));
            sp.position.y = 4.2;
            this.place(sp, s + w / 2, side * (ROAD_HALF + 6.3 - 1.0), side > 0 ? Math.PI / 2 : -Math.PI / 2);
            sp.position.y = 4.4;
            g.add(sp);
            // awning
            const aw = M.box(g, 2, 0.25, w * 0.8, shop[1], 0, 3.2, 0);
            this.place(aw, s + w / 2, side * (ROAD_HALF + 5.6), 0);
          }
          s += w + 0.5 + r() * 2;
        }
      }
      // ---- Far skyline: a second, taller row behind the street for depth ----
      const farH = { toronto: [35, 130], vancouver: [30, 110], calgary: [25, 95], montreal: [14, 40] }[zone.id] || [15, 40];
      for (const side of [-1, 1]) for (let s = s0 + r() * 10; s < s1; s += 16 + r() * 18) {
        const h = farH[0] + r() * r() * (farH[1] - farH[0]), w = 14 + r() * 16, dep = 14 + r() * 10;
        const st = r() < 0.6 ? 2 : 3;
        const ftex = facadeTexture(st === 2 ? '#c9d3d8' : ['#e9e9e6', '#cfd4d6', '#3a3f44', '#b9b2a6'][(r() * 4) | 0], th.wins[(r() * 2) | 0], Math.max(3, Math.round(h / 3.6)), Math.max(3, Math.round(w / 3)), st);
        const b = new THREE.Mesh(M.GEO.BOX, this.getMat('far' + ftex.uuid, () => new THREE.MeshLambertMaterial({ map: ftex })));
        b.scale.set(w, h, dep); b.position.y = h / 2;
        this.place(b, s, side * (ROAD_HALF + 34 + dep / 2 + r() * 30), 0);
        g.add(b);
        if (h > 60 && r() < 0.5) { const cap = M.box(g, w * 0.6, 4, dep * 0.6, '#9aa3a8', 0, h + 2, 0); cap.position.x = b.position.x; cap.position.z = b.position.z; cap.rotation.y = b.rotation.y; }
      }
      // ---- Street life ----
      const face = (side) => (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const curbD = ROAD_HALF + 1.3, treeD = ROAD_HALF + 3.0, shopD = ROAD_HALF + 5.4;
      const anim = (o) => { (g.userData.anim ||= []).push(o); o.userData.keep = true; return o; };
      for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) {
        const lan = { toronto: 'lantern_maple', montreal: 'lantern_maple', vancouver: 'lantern_van', niagara: 'lantern_maple' }[zone.id];
        const l = (lan && hasModel(lan) ? model(lan) : null) || gm('street_light', () => M.lampPost(zone.id === 'montreal' ? '#1d3b2a' : '#2d3436')); this.place(l, s, side * (ROAD_HALF + 1.0), face(side)); g.add(l);
        if (zone.id !== 'calgary' && r() < 0.6) { if (hasModel('flower_basket')) { const fb = model('flower_basket'); this.place(fb, s, side * (ROAD_HALF + 1.25), 0); fb.position.y = 3.9; g.add(fb); } else { const bk = M.sph(g, 0.45, ['#ff5d8f', '#ffbe0b', '#e63946'][(r() * 3) | 0], 0, 0, 0, { ico: true }); this.place(bk, s, side * (ROAD_HALF + 1.0), 0); bk.position.y = 4.2; } }
      }
      for (let s = s0 + 4 + r() * 6; s < s1; s += 9 + r() * 6) for (const side of [-1, 1]) {
        if (r() < 0.85) {
          const t = treeAny(zone.id === 'calgary' && r() < 0.45 ? 'bare' : th.tree, r); t.scale.setScalar(1.2 + r() * 0.5); this.place(t, s, side * treeD, r() * 6); g.add(t);
          const gr = M.treeGrate(); this.place(gr, s, side * treeD, 0); g.add(gr);
        } else if (zone.id !== 'calgary') { const pl = r() < 0.5 ? gm('planter_box', () => M.planter(r, zone.id)) : gm('bush', () => M.planter(r, zone.id)); this.place(pl, s, side * treeD, 0); g.add(pl); }
      }
      // curb-side bits: hydrants, mailboxes, newspaper boxes, bins, bike racks, bus shelters
      for (const side of [-1, 1]) {
        let s = s0 + 3 + r() * 6;
        while (s < s1 - 3) {
          const k = r();
          let o, len = 3;
          if (k < 0.16) o = gm('hydrant', () => M.hydrant(zone.id === 'montreal' ? '#ffd23f' : '#d62828'));
          else if (k < 0.27) o = M.mailbox();
          else if (k < 0.4) o = M.newsBox(['#1c3f94', '#c8102e', '#2a9d8f'][(r() * 3) | 0], ['THE DAILY EH', 'LA PRESSE-ISH', 'METRO NEWS', 'THE STAR-ISH'][(r() * 4) | 0]);
          else if (k < 0.55) o = gm('recycle_bin', () => M.trashBin(zone.id === 'montreal' ? '#1d3b2a' : '#2b5d3a'));
          else if (k < 0.72) {
            if (hasModel('bike_rack')) { o = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = model('bike_rack'); b.position.z = (i - 1) * 1.1; o.add(b); } }
            else o = M.bikeRack(r, 1 + ((r() * 3) | 0));
            len = 3;
          }
          else if (k < 0.8) { const ads = { toronto: [['Timbits', 'Now in Maple!'], '#b4121b'], montreal: [['Poutine', 'Festival'], '#1a5fb4'], calgary: [['Stampede', 'July 2026'], '#7a4a21'], vancouver: [['Rain?', 'What rain?'], '#2a9d8f'] }[zone.id] || [['Canada', 'Eh!'], '#c8102e'];
            o = M.busShelter(ads[0], ads[1]); len = 5; }
          else if (k < 0.86) { o = anim(M.flagPole(zone.id === 'montreal' && r() < 0.5 ? 'quebec' : 'canada')); }
          if (o) {
            const rotFace = k < 0.72 && k >= 0.55 ? 0 : face(side);
            this.place(o, s, side * curbD, rotFace);
            if (k >= 0.72 && k < 0.8) this.place(o, s, side * (ROAD_HALF + 2.6), face(side));
            g.add(o);
          }
          s += len + 3 + r() * 6;
        }
        // storefront zone: patios, fruit stands, benches
        let t = s0 + 5 + r() * 10;
        while (t < s1 - 5) {
          const k = r();
          let o = null;
          if ((zone.id === 'montreal' || zone.id === 'toronto' || zone.id === 'vancouver') && k < 0.35) o = M.patio(r, ['#c8102e', '#1a5fb4', '#2a9d8f', '#ffbe0b'][(r() * 4) | 0]);
          else if (k < 0.55 && zone.id !== 'calgary') { o = M.fruitStand(r); }
          else if (k < 0.8) o = gm('bench', () => M.bench());
          if (o) { this.place(o, t, side * shopD, k < 0.55 ? (side > 0 ? 0 : Math.PI) : face(side)); g.add(o); }
          t += 8 + r() * 10;
        }
      }
      // intersections with crosswalks and traffic lights
      if (ci % 3 === 1) {
        const sx = s0 + 30;
        for (const off of [-3, 3]) {
          const cw = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD_HALF - 0.5, 3.2), this.getMat('xwalk', () => new THREE.MeshLambertMaterial({ map: crosswalkTexture(), transparent: true, depthWrite: false })));
          const f = frame(sx + off); cw.rotation.set(-Math.PI / 2, f.h, 0, 'YXZ'); cw.position.set(f.x, 0.04, f.z); cw.userData.keep = true; g.add(cw);
        }
        for (const side of [-1, 1]) { const tl = hasModel('signal_mast') ? model('signal_mast') : anim(M.trafficLight(6)); this.place(tl, sx - side * 6, side * (ROAD_HALF + 1.2), side > 0 ? Math.PI : 0); g.add(tl);
          if (hasModel('ped_signal')) { const ps = model('ped_signal'); this.place(ps, sx + side * 5, side * (ROAD_HALF + 1.0), face(side)); g.add(ps); }
          if (hasModel('parking_sign') && r() < 0.7) { const pk = model('parking_sign'); this.place(pk, sx + side * 14, side * (ROAD_HALF + 0.8), face(side)); g.add(pk); } }
      }
      // manholes
      for (let i = 0; i < 2; i++) {
        const mh = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), this.getMat('manhole', () => new THREE.MeshLambertMaterial({ map: manholeTexture() })));
        const f = toWorld(s0 + r() * CH, LANES[(r() * 4) | 0] + (r() - 0.5));
        mh.rotation.set(-Math.PI / 2, f.h, 0, 'YXZ'); mh.position.set(f.x, 0.035, f.z); mh.userData.keep = true; g.add(mh);
      }
      // Toronto streetcar wires
      if (zone.id === 'toronto') {
        for (let s = s0; s < s1; s += 10) for (const d of [-2.2, 2.2]) { const w = M.box(g, 0.05, 0.05, 10.2, '#1c1c1c', 0, 6.2, 0); this.place(w, s + 5, d, 0); }
        for (let s = s0 + 10; s < s1; s += 30) { const sp = M.box(g, 2 * ROAD_HALF + 2, 0.04, 0.04, '#1c1c1c', 0, 6.35, 0); this.place(sp, s, 0, 0); for (const side of [-1, 1]) { const po = M.box(g, 0.25, 6.8, 0.25, '#4a4a4a', 0, 3.4, 0); this.place(po, s, side * (ROAD_HALF + 0.8), 0); } }
      }
      // pedestrians
      const np = 2 + ((r() * this.q.peds) | 0);
      for (let i = 0; i < np; i++) {
        const theme = zone.id === 'calgary' ? (r() < 0.3 ? 'cowboy' : 'winter') : zone.id === 'vancouver' ? 'rain' : zone.id === 'montreal' ? 'fall' : 'summer';
        const p = M.streetPerson(r, theme);
        const side = r() < 0.5 ? -1 : 1;
        const w = { obj: p, s: s0 + r() * CH, d: side * (ROAD_HALF + 3.8 + r() * 1.4), v: (r() < 0.5 ? -1 : 1) * (1.1 + r() * 0.6), ph: r() * 6 };
        p.userData.keep = true;
        g.add(p);
        this.walkers.push(w);
        (g.userData.walkers ||= []).push(w);
      }
    } else if (!th.park) {
      // Highway: trees, fields, billboards
      for (let s = s0 + r() * 6; s < s1; s += 6 + r() * 10) for (const side of [-1, 1]) {
        if (r() < 0.6) {
          const kind = th.tree === 'prairie' ? (r() < 0.2 ? 'fall' : null) : r() < 0.6 ? (th.tree === 'snowpine' ? 'snowpine' : 'pine') : th.tree;
          if (!kind) continue;
          const t = treeAny(kind, r); this.place(t, s, side * (ROAD_HALF + 8 + r() * 40), 0); g.add(t);
        }
      }
      if (zone.id === 'prairies') for (const side of [-1, 1]) { const f = M.wheatField(CH, 50); this.place(f, s0 + CH / 2, side * (ROAD_HALF + 32), 0); g.add(f); }
      if (ci % 4 === 0 && BILLBOARDS[zone.id]) {
        const list = BILLBOARDS[zone.id];
        const bb = list[(ci / 4) % list.length | 0];
        const side = (ci / 4) % 2 ? 1 : -1;
        const bg = new THREE.Group();
        M.box(bg, 0.5, 7, 0.5, '#555', -4, 3.5, 0); M.box(bg, 0.5, 7, 0.5, '#555', 4, 3.5, 0);
        M.sign(bg, bb[0], bb[1], bb[2], 12, 0, 8.5, 0.3, 0, { w: 512, h: 192, border: '#ffffff' });
        this.place(bg, s0 + 20, side * (ROAD_HALF + 9), side > 0 ? 2.3 : -2.3);
        g.add(bg);
      }
    }

    // Start / finish / welcome gates
    if (START_S >= s0 && START_S < s1) g.add(this.gate(START_S, ['START · DOWNTOWN TORONTO'], '#c8102e', '#fff', true));
    if (FINISH_S >= s0 && FINISH_S < s1) g.add(this.gate(FINISH_S, ['FINISH · VANCOUVER'], '#111', '#fff', true));
    { const tz = ZONES.find((z) => z.id === 'toronto'), ts = tz.start + TERM0 + 4; if (ts >= s0 && ts < s1) g.add(this.gate(ts, ['UNION STATION BUS TERMINAL'], '#1b7a3e', '#fff', false)); }
    for (const t of DRIVE_THRUS) if (t >= s0 && t < s1) g.add(this.driveThru(t));
    for (const w of SWARMS) if (w.s0 - 40 >= s0 && w.s0 - 40 < s1) g.add(this.gate(w.s0 - 40, ['DELIVERY RUSH HOUR'], '#06c167', '#fff', false));
    for (const z of ZONES) if (z.city && z.start > 0 && z.start >= s0 && z.start < s1) g.add(this.gate(z.start + 5, [z.welcome.toUpperCase()], '#c8102e', '#fff', false));

    g.userData.needsMerge = true; // merged on a later frame, so building and merging never land in the same frame
    this.scene.add(g);
    return g;
  }

  // Bake every static mesh of a chunk into one mesh per material: far fewer draw calls, so we can afford more detail.
  mergeChunk(g) {
    g.updateMatrixWorld(true);
    const groups = new Map(), remove = [];
    const visit = (o, skip) => {
      skip = skip || o.userData.keep;
      for (const c of o.children) visit(c, skip);
      if (skip || !o.isMesh || o.userData.noMerge || o.material.transparent || o.material.map && o.material.map.isCanvasTexture && o.material.isMeshBasicMaterial) return;
      // keep geometry indexed (3-4x less data than toNonIndexed, so merging is much faster)
      const geo = o.geometry.clone();
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.index) { const n = geo.attributes.position.count, ix = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.applyMatrix4(o.matrixWorld);
      // small props (benches, people, hydrants, flowers...) go into a separate "detail" batch that is hidden far away
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const small = geo.boundingSphere.radius < 2.2 && !o.userData.big;
      const key = (small ? 'd' : 'b') + o.material.uuid;
      if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [], shadow: false, small });
      const e = groups.get(key); e.geos.push(geo); if (!o.userData.noShadow) e.shadow ||= o.castShadow || o.geometry.type !== 'BufferGeometry';
      remove.push(o);
    };
    visit(g, false);
    for (const o of remove) o.parent.remove(o);
    let detail = null;
    for (const { mat, geos, shadow, small } of groups.values()) {
      const merged = mergeGeometries(geos, false);
      for (const x of geos) x.dispose();
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = shadow; m.receiveShadow = true;
      if (small) { if (!detail) { detail = new THREE.Group(); g.add(detail); g.userData.detail = detail; } detail.add(m); }
      else g.add(m);
    }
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
    lane.userData.keep = true; lane.rotation.order = 'YXZ'; const f = toWorld(s + L / 2, d); lane.position.set(f.x, 0.03, f.z); lane.rotation.set(-Math.PI / 2, f.h, 0); g.add(lane);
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

  // A big city bus terminal: angled bus bays under long canopies on both sides,
  // numbered bay signs, railings, waiting passengers with luggage, glass concourse behind.
  busTerminal(g, s0, s1, r, zone) {
    const H = 6.2, D0 = ROAD_HALF + 2.6, D1 = ROAD_HALF + 21;
    const concrete = this.getMat('termwalk', () => new THREE.MeshLambertMaterial({ map: sidewalkTexture('#cfcac0', 'slab') }));
    const asphalt = this.getMat('termasph', () => new THREE.MeshLambertMaterial({ color: '#8f9297' }));
    const roofM = this.getMat('termroof', () => new THREE.MeshLambertMaterial({ color: '#eef1f2', side: THREE.DoubleSide }));
    const roofUnder = this.getMat('termroofu', () => new THREE.MeshLambertMaterial({ color: '#2f5d8a', side: THREE.DoubleSide }));
    const glass = facadeTexture('#c9d3d8', '#2d5b73', 3, 6, 2);
    const concM = this.getMat('termglass' + glass.uuid, () => new THREE.MeshLambertMaterial({ map: glass }));
    const firstBay = Math.round((s0 - (zone.start + TERM0)) / BAY_GAP);
    for (const side of [-1, 1]) {
      const sd = (a, b) => (side > 0 ? [a, b] : [-b, -a]);
      // island between the road and the bays, bay asphalt, rear platform
      g.add(this.ribbon(s0, s1, ...sd(ROAD_HALF + 0.6, D0), 0.16, concrete, 2, false, 6));
      g.add(this.ribbon(s0, s1, ...sd(D0, D1 - 3), 0.04, asphalt, 1, false, 44));
      g.add(this.ribbon(s0, s1, ...sd(D1 - 3, D1 + 8), 0.16, concrete, 4, false, 6));
      // canopy: white roof, blue underside, thick fascia, columns
      g.add(this.ribbon(s0, s1, ...sd(ROAD_HALF + 1.2, D1 + 4), H + 0.35, roofM, 1));
      g.add(this.ribbon(s0, s1, ...sd(ROAD_HALF + 1.2, D1 + 4), H, roofUnder, 1));
      for (let s = s0; s < s1; s += 10) {
        const f = M.box(g, 0.6, 0.9, 10.05, '#1b7a3e', 0, H + 0.2, 0); this.place(f, s + 5, side * (ROAD_HALF + 1.2), 0);
        const st = M.box(g, 0.2, 0.25, 10.05, '#f4f4f0', 0, H + 0.75, 0); this.place(st, s + 5, side * (ROAD_HALF + 1.2), 0);
      }
      for (let s = s0 + 6; s < s1; s += 12) for (const dd of [D0 + 0.6, D1 - 1.5]) {
        const c = M.box(g, 0.45, H, 0.45, '#d9dde0', 0, H / 2, 0); this.place(c, s, side * dd, 0);
        const b = M.box(g, 0.7, 0.4, 0.7, '#9aa3a8', 0, 0.2, 0); this.place(b, s, side * dd, 0);
      }
      // concourse: glass building behind the platform
      const cb = new THREE.Mesh(M.GEO.BOX, concM); cb.scale.set(s1 - s0, 11, 10); cb.position.y = 5.5; cb.castShadow = true;
      cb.scale.set(10, 11, s1 - s0 + 0.2); this.place(cb, (s0 + s1) / 2, side * (D1 + 9), 0); g.add(cb);
      const roofline = M.box(g, 10.6, 0.6, s1 - s0 + 0.2, '#1b7a3e', 0, 11.2, 0); this.place(roofline, (s0 + s1) / 2, side * (D1 + 9), 0);
      // bays
      let n = 0;
      for (let s = s0 + BAY_GAP / 2; s < s1; s += BAY_GAP, n++) {
        const bayNo = firstBay + n + 1 + (side > 0 ? 0 : 40);
        // bay sign hanging at the road edge of the canopy
        const sgn = new THREE.Group();
        M.box(sgn, 0.08, 0.8, 0.08, '#333', 0, H - 0.4, 0);
        M.sign(sgn, [String(bayNo)], '#1b7a3e', '#fff', 1.3, 0, H - 1.25, 0.06, 0, { w: 128, h: 128 });
        M.sign(sgn, [String(bayNo)], '#1b7a3e', '#fff', 1.3, 0, H - 1.25, -0.06, Math.PI, { w: 128, h: 128 });
        this.place(sgn, s, side * (D0 + 0.2), 0); sgn.rotation.y += Math.PI / 2; g.add(sgn);
        // painted bay lines
        const ln = M.box(g, 0.15, 0.02, 14, '#f2f0e6', 0, 0.06, 0); this.place(ln, s - BAY_GAP / 2, side * (D0 + 8), side > 0 ? Math.PI / 2 - 0.6 + Math.PI : -Math.PI / 2 + 0.6 + Math.PI);
        // parked bus, angled toward the road
        if (r() < 0.85) {
          const kind = r();
          const bus = kind < 0.6 && hasModel('bus_go') ? model('bus_go') : kind >= 0.8 && hasModel('bus_city') ? model('bus_city') : kind < 0.6 ? M.bus('#1b7a3e', ['GO 12', 'GO 16', 'GO 40', 'GO 48', 'GO 96'][(r() * 5) | 0], true)
            : kind < 0.8 ? M.bus('#da291c', ['TTC 97', 'TTC 6', 'TTC 72'][(r() * 3) | 0], false, 'TTC')
            : M.bus(['#00539b', '#f4a300', '#5a2d82'][(r() * 3) | 0], ['EXPRESS', 'OTTAWA', 'NIAGARA'][(r() * 3) | 0], false, ['COACH', 'MEGA', 'FLIX'][(r() * 3) | 0]);
          this.place(bus, s, side * (D0 + 8.5), side > 0 ? Math.PI / 2 - 0.6 : -Math.PI / 2 + 0.6);
          g.add(bus);
        }
        // railing segment on the island, with a gap for boarding
        const rl = new THREE.Group();
        M.box(rl, 0.06, 0.06, BAY_GAP - 3, '#222', 0, 1.0, 0); M.box(rl, 0.06, 0.06, BAY_GAP - 3, '#222', 0, 0.55, 0);
        for (let z = -(BAY_GAP - 3) / 2; z <= (BAY_GAP - 3) / 2; z += 1.1) M.box(rl, 0.06, 1.0, 0.06, '#222', 0, 0.6, z);
        this.place(rl, s + 1.5, side * (ROAD_HALF + 1.4), 0); g.add(rl);
        // passengers waiting on the rear platform, facing the buses
        const np = 1 + ((r() * 3) | 0);
        for (let i = 0; i < np; i++) {
          const p = M.human(r, { season: 'summer' });
          const pd = side * (D1 - 2 + r() * 2.5);
          this.place(p, s + (r() - 0.5) * 6, pd, side > 0 ? -Math.PI / 2 + (r() - 0.5) * 0.8 : Math.PI / 2 + (r() - 0.5) * 0.8);
          p.position.y = 0.16; g.add(p);
          if (r() < 0.4) { const lug = new THREE.Group(); M.box(lug, 0.4, 0.6, 0.25, ['#1d3557', '#c8102e', '#333', '#e9c46a'][(r() * 4) | 0], 0, 0.45, 0); M.box(lug, 0.04, 0.4, 0.04, '#999', 0, 0.95, 0); this.place(lug, 0, 0, 0); lug.position.copy(p.position); lug.position.x += 0.45; lug.position.y = 0.16; g.add(lug); }
        }
        // bench + departures screen
        if (n % 2 === 0) {
          const b = gm('bench', () => M.bench()); this.place(b, s + 3, side * (D1 + 1.5), side > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(b);
          const sc = new THREE.Group(); M.box(sc, 0.12, 2.4, 0.12, '#333', 0, 1.2, 0);
          M.sign(sc, ['DEPARTURES', 'Bay ' + bayNo + ' · On time'], '#111', '#ffb000', 1.8, 0, 2.6, 0.08, 0, { w: 512, h: 256 });
          this.place(sc, s - 2, side * (D1 + 0.5), side > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(sc);
        }
      }
    }
    // a few people crossing on the island
    for (let i = 0; i < 2; i++) {
      const side = r() < 0.5 ? -1 : 1;
      const p = M.streetPerson(r, 'summer');
      const w = { obj: p, s: s0 + r() * CH, d: side * (ROAD_HALF + 1.9), v: (r() < 0.5 ? -1 : 1) * (1.0 + r() * 0.5), ph: r() * 6 };
      p.userData.keep = true; g.add(p); this.walkers.push(w); (g.userData.walkers ||= []).push(w);
    }
  }

  place(obj, s, d, rot = 0) {
    const w = toWorld(s, d);
    obj.position.x = w.x; obj.position.z = w.z;
    obj.rotation.y = w.h + rot;
  }

  // a vertical strip along the road at offset d, from height y0 to y1 (gorge walls, cliffs)
  wallStrip(s0, s1, d, y0, y1, material) {
    const rows = Math.ceil((s1 - s0) / STEP) + 1;
    const pos = new Float32Array(rows * 6), uv = new Float32Array(rows * 4), idx = [];
    for (let i = 0; i < rows; i++) {
      const s = Math.min(s1, s0 + i * STEP), a = toWorld(s, d);
      pos.set([a.x, y0, a.z, a.x, y1, a.z], i * 6);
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
      pos.set([a.x, y, a.z, b.x, y, b.z], i * 6);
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
      pos.set([a.x, 0, a.z, a.x, h, a.z], i * 6);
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
    return this.getMat('road' + theme, () => wet
      ? new THREE.MeshStandardMaterial({ map: roadTexture(theme), roughness: 0.38, metalness: 0.0, envMapIntensity: 0.9, color: '#8f8f8f' })
      : new THREE.MeshLambertMaterial({ map: roadTexture(theme) }));
  }
  getMat(key, make) {
    if (!this.roadMat.has(key)) this.roadMat.set(key, make());
    return this.roadMat.get(key);
  }

  disposeChunk(g) {
    if (g.userData.walkers) this.walkers = this.walkers.filter((w) => !g.userData.walkers.includes(w));
    g.traverse((o) => { if (o.isMesh && o.geometry !== M.GEO.BOX && !Object.values(M.GEO).includes(o.geometry)) o.geometry.dispose(); });
    this.scene.remove(g);
  }

  // models arrived mid-race: refresh the blocks ahead a few at a time (no full rebuild, no hitch)
  refreshAhead() { this.staleGen = (this.staleGen || 0) + 1; }

  reset() {
    for (const g of this.chunks.values()) this.disposeChunk(g);
    this.chunks.clear();
    for (const l of this.landmarks) if (l.obj) { this.scene.remove(l.obj); l.obj = null; }
    this.walkers = [];
  }

  // ---------- Per-frame ----------
  update(dt, s, camera) {
    this.time += dt;
    const ahead = this.q.view, behind = 80;
    const c0 = Math.max(0, Math.floor((s - behind) / CH)), c1 = Math.floor((s + ahead) / CH);
    for (const [ci, g] of this.chunks) if (ci < c0 || ci > c1) { this.disposeChunk(g); this.chunks.delete(ci); }
    // blocks built before the models arrived are quietly rebuilt once they are far enough ahead not to pop
    if (this.staleGen) {
      for (const [ci, g] of this.chunks) if (g.userData.gen !== this.staleGen && ci * CH > s + 260) { this.disposeChunk(g); this.chunks.delete(ci); break; }
    }
    // spread the work: build at most one chunk per frame, more only if the road just ahead is missing
    let built = 0;
    const urgent = Math.floor((s + 150) / CH);
    // finish one pending merge per frame first (nearest first); if we merged, only build when urgent
    let merged = false;
    for (let ci = c0; ci <= c1; ci++) { const g = this.chunks.get(ci); if (g && g.userData.needsMerge) { this.mergeChunk(g); g.userData.needsMerge = false; merged = true; built = 1; break; } }
    for (let ci = c0; ci <= c1; ci++) if (!this.chunks.has(ci) && ci * CH < TOTAL) {
      if (built >= 1 && ci > urgent) break;
      const g = this.buildChunk(ci); g.userData.gen = this.staleGen; g.userData.mid = toWorld(ci * CH + CH / 2, 0); g.userData.mid = new THREE.Vector3(g.userData.mid.x, 0, g.userData.mid.z);
      this.chunks.set(ci, g); built++;
    }
    // level of detail: small props only within ~240 m of the camera
    for (const g of this.chunks.values()) if (g.userData.detail && g.userData.mid) {
      const dx = g.userData.mid.x - camera.position.x, dz = g.userData.mid.z - camera.position.z;
      g.userData.detail.visible = dx * dx + dz * dz < 240 * 240;
    }

    for (const l of this.landmarks) {
      const near = l.s > s - l.behind && l.s < s + l.view;
      if (near && !l.obj) {
        l.obj = l.build(rng(l.seed));
        if (!l.obj) continue;
        if (!l.obj.userData.update && !l.obj.userData.beam) this.mergeChunk(l.obj);
        l.obj.scale.setScalar(l.scale);
        l.obj.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
        this.place(l.obj, l.s, l.d, l.rot); l.obj.position.y += l.y;
        if (l.faceS !== undefined) { const t = toWorld(l.faceS, 0); l.obj.rotation.y = Math.atan2(t.x - l.obj.position.x, t.z - l.obj.position.z); }
        this.scene.add(l.obj);
      } else if (!near && l.obj) { this.scene.remove(l.obj); l.obj = null; }
      if (l.obj && l.obj.userData.beam) l.obj.userData.beam.rotation.x = Math.sin(this.time * 1.5) * 0.25;
      if (l.obj && l.obj.userData.update) l.obj.userData.update(this.time);
    }

    if (this.riverTex) this.riverTex.offset.y = (-this.time * 0.12) % 1;
    const cx = camera.position.x, cz = camera.position.z;
    for (const w of this.walkers) {
      w.s += w.v * dt;
      const p = toWorld(w.s, w.d);
      // people far away are hidden and not animated
      const far = (p.x - cx) * (p.x - cx) + (p.z - cz) * (p.z - cz) > 170 * 170;
      w.obj.visible = !far;
      if (far) continue;
      w.obj.position.set(p.x, 0.16 + Math.abs(Math.sin(this.time * 6 + w.ph)) * 0.08, p.z);
      w.obj.rotation.y = p.h + (w.v > 0 ? 0 : Math.PI);
      const L = w.obj.userData.legs;
      if (L) { const a = Math.sin(this.time * 7 * Math.abs(w.v) + w.ph) * 0.55; L[0].rotation.x = a; L[1].rotation.x = -a; if (L[0].userData.shin) { L[0].userData.shin.rotation.x = Math.max(0, -a) * 0.9; L[1].userData.shin.rotation.x = Math.max(0, a) * 0.9; } w.obj.userData.arms[0].rotation.x = -a * 0.8; w.obj.userData.arms[1].rotation.x = a * 0.8; w.obj.position.y = 0.16 + Math.abs(Math.cos(this.time * 7 * Math.abs(w.v) + w.ph)) * 0.05; }
    }
    for (const g of this.chunks.values()) if (g.userData.anim) for (const o of g.userData.anim) o.userData.update(this.time);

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
    const mStart = ZONES.find((zz) => zz.id === 'prairies').end - 400;
    const mAmt = Math.max(0, Math.min(1, (s - mStart) / 400));
    this.backdrop.visible = mAmt > 0.01;
    if (this.backdrop.visible) {
      this.backdrop.position.set(camera.position.x, 0, camera.position.z);
      for (const m of this.backdropMats) m.opacity = mAmt;
      this.backdropMats[0].color.copy(this.env.fog).lerp(new THREE.Color('#6f7f96'), 0.55);
      this.backdropMats[2].color.copy(this.env.fog).lerp(new THREE.Color('#8a9ab0'), 0.3);
    }
    this.clouds.position.set(camera.position.x, 0, camera.position.z);
    this.sun.position.set(camera.position.x + 700, 520, camera.position.z + 440);
    this.sunCore.position.copy(this.sun.position);
    this.sun.material.opacity = Math.min(1, this.env.light - 0.3);
    this.ground.position.x = camera.position.x; this.ground.position.z = camera.position.z;
    { const z = zoneAt(s); this.ground.position.y = z.id === 'niagara' ? -GORGE - 1 : -0.3; }

    // weather
    let wkind = THEMES[z.id].weather;
    if (z.id === 'vancouver' && Math.floor(s / 700) % 2 === 1) wkind = 'blossom';
    if (wkind && this.q.particles > 0) {
      this.weather.visible = true;
      this.weather.material = this.weatherMats[wkind];
      const pos = this.weather.geometry.attributes.position;
      const fall = wkind === 'rain' ? 28 : wkind === 'snow' ? 4 : 2.2;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - fall * dt;
        let x = pos.getX(i) + (wkind === 'rain' ? 0 : Math.sin(this.time + i) * dt * 1.5);
        if (y < 0) { y += 40; }
        pos.setX(i, x); pos.setY(i, y);
      }
      pos.needsUpdate = true;
      this.weather.position.set(camera.position.x, 0, camera.position.z);
      // keep particles in a box around the camera
      for (let i = 0; i < pos.count; i += 7) {
        const dx = pos.getX(i), dz = pos.getZ(i);
        if (Math.abs(dx) > 60) pos.setX(i, -Math.sign(dx) * 59);
        if (Math.abs(dz) > 60) pos.setZ(i, -Math.sign(dz) * 59);
      }
    } else this.weather.visible = false;
  }
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return '#' + c.getHexString();
}
function smooth(t) { return t * t * (3 - 2 * t); }
const hexCache = new Map();
function hexes(th) {
  if (hexCache.has(th)) return hexCache.get(th);
  const o = { sky: new THREE.Color(th.sky), horizon: new THREE.Color(th.horizon), fog: new THREE.Color(th.fog), ground: new THREE.Color(th.ground) };
  hexCache.set(th, o);
  return o;
}
