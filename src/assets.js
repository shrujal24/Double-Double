// Loads the Blender-built GLB models (assets/models) and the HDRI used for
// reflections. Everything is optional: until a model has loaded, the game
// falls back to the code-built versions in models.js.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { HDRLoader } from '../vendor/HDRLoader.js';

export const MODELS = ['truck', 'truck_wheel', 'bldg_victorian', 'bldg_condo', 'bldg_modern', 'bldg_greystone', 'bus_city', 'bus_go', 'cn_tower',
  'streetcar', 'ctrain', 'cone', 'water_barrier', 'jersey', 'chevron_sign', 'barricade', 'arrow_board', 'fence', 'pothole', 'bollard',
  'street_light', 'signal_mast', 'ped_signal', 'bench', 'recycle_bin', 'hydrant', 'bike_rack', 'parking_sign',
  'goose', 'raccoon', 'raccoon_pizza', 'tree_summer', 'tree_fall', 'tree_winter', 'tree_cherry', 'bush', 'planter_box', 'flower_basket',
  'bicycle', 'bixi', 'pine', 'pine_snow', 'lantern_maple', 'lantern_van', 'twist_towers', 'mall'];
// Lazy loading: the models the downtown start needs come first; the rest stream in afterwards,
// a few at a time, so the first frames are not fighting dozens of downloads and parses at once.
// Anything not loaded yet falls back to its code-built version and is swapped in for new blocks.
export const CORE = ['truck', 'truck_wheel', 'bldg_victorian', 'bldg_condo', 'bldg_modern', 'bus_city', 'bus_go', 'cn_tower',
  'streetcar', 'street_light', 'signal_mast', 'ped_signal', 'bench', 'recycle_bin', 'hydrant', 'bike_rack', 'parking_sign',
  'tree_summer', 'bush', 'planter_box', 'flower_basket', 'lantern_maple', 'bicycle', 'cone', 'bollard', 'mall', 'twist_towers'];
const ORDER = [...CORE, ...MODELS.filter((n) => !CORE.includes(n))];
const waiters = [];
const loaded = new Map();
const sizes = new Map();

export function loadAssets(renderer, scene, quality) {
  const loader = new GLTFLoader();
  const queue = ORDER.slice();
  const next = () => { const name = queue.shift(); if (name) loadOne(name); };
  for (let i = 0; i < 4; i++) next(); // four downloads in flight at a time
  function loadOne(name) {
    loader.load(`assets/models/${name}.glb`, (g) => {
      const root = g.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material;
        if (m.map) m.map.anisotropy = 8;
        if (m.transparent) { m.depthWrite = false; o.castShadow = false; }
        m.envMapIntensity = 0.8;
      });
      const box = new THREE.Box3().setFromObject(root);
      sizes.set(name, box.getSize(new THREE.Vector3()));
      loaded.set(name, root);
      for (const w of waiters.slice()) if (w.names.every((n) => loaded.has(n))) { waiters.splice(waiters.indexOf(w), 1); w.cb(); }
      next();
    }, undefined, (e) => { console.warn('model failed', name, e); next(); });
  }
  // image-based lighting for the PBR models (free CC0 HDRI from Poly Haven)
  new HDRLoader().load('assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr', (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(t).texture;
    scene.environmentIntensity = quality && quality.touch ? 0.6 : 0.7;
    t.dispose(); pm.dispose();
  });
}

export function hasModel(name) { return loaded.has(name); }
export function modelSize(name) { return sizes.get(name); }
// A clone that shares geometry and materials with the loaded model.
export function model(name) {
  const m = loaded.get(name);
  return m ? m.clone(true) : null;
}

// Run cb once every named model has loaded (immediately if they already have).
export function whenLoaded(names, cb) {
  if (names.every((n) => loaded.has(n))) cb(); else waiters.push({ names, cb });
}
