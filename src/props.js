// Drop-in image props: pictures made outside the game (PNG with a transparent
// background, 3/4 front view) that stand along the street as shop fronts.
// To add one: put the PNG in assets/props/ and add an entry below.
//   file:    image per season key, or 'default'
//   width:   real-world width in metres (height follows the picture)
//   zones:   which zones it appears in
//   chance:  probability per 60 m chunk side
//   glow:    optional warm interior glow over the windows [x, y, w, h] in 0..1 of the picture
import * as THREE from 'three';

export const PROPS = [
  {
    id: 'timhortons',
    file: { default: 'assets/props/timsummer.png', snow: 'assets/props/timwinter.png' },
    width: 24,
    zones: ['niagara', 'toronto', 'montreal', 'calgary', 'vancouver'],
    chance: 0.22,
    glow: [0.17, 0.33, 0.8, 0.38],
  },
];

const loader = new THREE.TextureLoader();
const texCache = new Map();
const matCache = new Map();
let glowTex = null;

function loadTex(url) {
  if (!texCache.has(url)) {
    const t = loader.load(url, (tt) => { tt.userData.ready = true; });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.userData.aspect = 941 / 1672; // updated once loaded
    texCache.set(url, t);
  }
  return texCache.get(url);
}

function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 64, 4, 128, 64, 128);
  gr.addColorStop(0, 'rgba(255,190,110,0.85)'); gr.addColorStop(0.5, 'rgba(255,160,80,0.35)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export function propFile(prop, season) {
  return prop.file[season] || prop.file.default;
}

// Preload every prop picture so it is ready by the time the street is built.
export function preloadProps() {
  for (const p of PROPS) for (const f of Object.values(p.file)) loadTex(f);
}

// Build the prop: an upright picture plane with its bottom on the sidewalk,
// plus a softly pulsing warm glow in the windows. Returns a Group whose local
// -z faces the road (same convention as buildings).
export function makeProp(prop, season, aspect = 941 / 1672) {
  const url = propFile(prop, season);
  const tex = loadTex(url);
  if (!matCache.has(url)) matCache.set(url, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: true }));
  const w = prop.width, h = w * aspect;
  const g = new THREE.Group();
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matCache.get(url));
  pic.position.y = h / 2 - 0.15;
  g.add(pic);
  if (prop.glow) {
    const [gx, gy, gw, gh] = prop.glow;
    const gm = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35, fog: true });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(gw * w, gh * h), gm);
    glow.position.set((gx + gw / 2 - 0.5) * w, h * (1 - gy - gh / 2) - 0.15, 0.05);
    g.add(glow);
    g.userData.update = (t) => { gm.opacity = 0.3 + Math.sin(t * 1.7) * 0.06 + Math.sin(t * 5.3) * 0.02; };
  }
  g.traverse((o) => { o.userData.keep = true; });
  g.userData.keep = true;
  return g;
}
