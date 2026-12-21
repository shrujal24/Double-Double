// Loads the Blender-built GLB models (assets/models) and the HDRI used for
// reflections. Everything is optional: until a model has loaded, the game
// falls back to the code-built versions in models.js.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { HDRLoader } from '../vendor/HDRLoader.js';

const MODELS = ['bldg_victorian', 'bldg_condo', 'bldg_modern', 'bldg_greystone', 'bus_city', 'bus_go', 'cn_tower'];
const loaded = new Map();
const sizes = new Map();

export function loadAssets(renderer, scene, quality) {
  const loader = new GLTFLoader();
  for (const name of MODELS) {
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
    }, undefined, (e) => console.warn('model failed', name, e));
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
