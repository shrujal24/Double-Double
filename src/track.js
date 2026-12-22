// The route: one long point-to-point road across Canada.
// Everything on the road is described in "road coordinates": s = distance along the road,
// d = sideways offset from the centre line (+ is to the driver's right).

export const ROAD_HALF = 11;          // half width of the drivable asphalt (4 lanes)
export const BIKE_LANE_D = 9.2;       // bike lane centre, both sides
export const LANES = [-6.6, -2.2, 2.2, 6.6];

// Zones, in order. The whole route takes about two minutes at normal speed. `city` zones get a welcome banner.
export const ZONES = [
  { id: 'toronto',   city: 'Toronto',   welcome: 'Welcome to Toronto',      sub: 'The 6ix · Summer',          len: 1920 },
  { id: 'qew',       road: 'QEW to Niagara Falls',                                                                  len: 260 },
  { id: 'niagara',   city: 'Niagara Falls', welcome: 'Welcome to Niagara Falls', sub: 'Ontario · Summer',        len: 1100 },
  { id: 'hwy401',    road: 'QEW & Highway 401 East to Montréal',                                                    len: 400 },
  { id: 'montreal',  city: 'Montréal',  welcome: 'Bienvenue à Montréal',     sub: 'Welcome to Montreal · Fall', len: 1920 },
  { id: 'prairies',  road: 'Trans-Canada Highway · The Prairies',                                                  len: 460 },
  { id: 'calgary',   city: 'Calgary',   welcome: 'Welcome to Calgary',       sub: 'Cowtown · Winter',          len: 1920 },
  { id: 'rockies',   road: 'The Rockies · Banff',                                                                  len: 460 },
  { id: 'vancouver', city: 'Vancouver', welcome: 'Welcome to Vancouver',     sub: 'Rain City · Spring',        len: 2100 },
];
let acc = 0;
for (const z of ZONES) { z.start = acc; acc += z.len; z.end = acc; }
export const START_S = 40;
export const FINISH_S = acc - 120;
export const TOTAL = acc;

export function zoneAt(s) {
  for (const z of ZONES) if (s < z.end) return z;
  return ZONES[ZONES.length - 1];
}

// Deterministic PRNG so the track and scenery are the same for every player (fair leaderboard).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEP = 2;
const N = Math.ceil(TOTAL / STEP) + 2;
const X = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N), K = new Float32Array(N);

// Curvature profile: gentle S-bends with a few sharper corners per zone. Straight at start/finish.
(function build() {
  const r = rng(2026);
  const bends = [];
  const nz = ZONES.find((z) => z.id === 'niagara');
  let s = 320; // downtown start: a straight run past the terminal first
  while (s < TOTAL - 300) {
    const z = zoneAt(s);
    if (s + 600 > nz.start && s < nz.end) { s = nz.end + 20; continue; } // the Parkway gets its own sweep
    const highway = !z.city;
    const len = highway ? 260 + r() * 260 : 120 + r() * 200;
    const sharp = !highway && r() < 0.25;
    const maxK = sharp ? 1 / 70 : highway ? 1 / 380 : 1 / 160;
    const k = (r() < 0.5 ? -1 : 1) * maxK * (0.45 + r() * 0.55);
    bends.push({ s0: s, s1: s + len, k });
    s += len + (highway ? 200 + r() * 300 : 80 + r() * 220);
  }
  // a slow right-hand sweep along the Niagara Parkway so the falls slide across the view
  bends.push({ s0: nz.start + 300, s1: nz.start + 900, k: -1 / 900 });
  bends.sort((a, b) => a.s0 - b.s0);
  let x = 0, zz = 0, h = 0;
  for (let i = 0; i < N; i++) {
    const si = i * STEP;
    let k = 0;
    for (const b of bends) {
      if (si > b.s0 && si < b.s1) {
        const t = (si - b.s0) / (b.s1 - b.s0);
        k = b.k * Math.sin(t * Math.PI); // smooth in/out
        break;
      }
    }
    K[i] = k; X[i] = x; Z[i] = zz; H[i] = h;
    h += k * STEP;
    x += Math.sin(h) * STEP;
    zz += Math.cos(h) * STEP;
  }
})();

// Road frame at distance s. heading h: direction of travel = (sin h, cos h). Right vector = (cos h, -sin h)... we use
// right = (-cos h, sin h) so that +d is the driver's right when looking down +forward with three.js (x right, z toward camera).
export function frame(s, out = {}) {
  const f = Math.max(0, Math.min(N - 2.001, s / STEP));
  const i = f | 0, t = f - i;
  out.x = X[i] + (X[i + 1] - X[i]) * t;
  out.z = Z[i] + (Z[i + 1] - Z[i]) * t;
  out.h = H[i] + (H[i + 1] - H[i]) * t;
  out.k = K[i] + (K[i + 1] - K[i]) * t;
  out.fx = Math.sin(out.h); out.fz = Math.cos(out.h);
  out.rx = -out.fz; out.rz = out.fx; // right-hand side vector
  return out;
}

const _f = {};
export function toWorld(s, d, out = {}) {
  frame(s, _f);
  out.x = _f.x + _f.rx * d;
  out.z = _f.z + _f.rz * d;
  out.h = _f.h;
  return out;
}

// Points for the minimap
export function sampleRoute(count) {
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const s = (i / count) * TOTAL;
    const f = frame(s);
    pts.push([f.x, f.z]);
  }
  return pts;
}
