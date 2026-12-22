// The route: one long point-to-point road across Canada.
// Everything on the road is described in "road coordinates": s = distance along the road,
// d = sideways offset from the centre line (+ is to the driver's right).

export const ROAD_HALF = 11;          // half width of the drivable asphalt (4 lanes)
export const BIKE_LANE_D = 9.2;       // bike lane centre, both sides
export const LANES = [-6.6, -2.2, 2.2, 6.6];

// Zones, in order. The whole route takes two and a half to three minutes at normal speed. `city` zones get a welcome banner.
export const ZONES = [
  { id: 'toronto',   city: 'Toronto',   welcome: 'Welcome to Toronto',      sub: 'The 6ix · Summer',          len: 3020 },
  { id: 'qew',       road: 'QEW to Niagara Falls',                                                                  len: 680 },
  { id: 'niagara',   city: 'Niagara Falls', welcome: 'Welcome to Niagara Falls', sub: 'Ontario · Summer',        len: 1100 },
  { id: 'hwy401',    road: 'QEW & Highway 401 East to Montréal',                                                    len: 300 },
  { id: 'montreal',  city: 'Montréal',  welcome: 'Bienvenue à Montréal',     sub: 'Welcome to Montreal · Fall', len: 3360 },
  { id: 'prairies',  road: 'Trans-Canada Highway · The Prairies',                                                  len: 360 },
  { id: 'calgary',   city: 'Calgary',   welcome: 'Welcome to Calgary',       sub: 'Cowtown · Winter',          len: 1800 },
  { id: 'rockies',   road: 'The Rockies · Banff',                                                                  len: 480 },
  { id: 'vancouver', city: 'Vancouver', welcome: 'Welcome to Vancouver',     sub: 'Rain City · Spring',        len: 2280 },
];
let acc = 0;
for (const z of ZONES) { z.start = acc; acc += z.len; z.end = acc; }
export const START_S = 40;
export const FINISH_S = acc - 240; // the rest is the finish area with the crowd (finale.js)
export const TOTAL = acc;

// Two set pieces with a road of their own. The loop swings right around the stadium at the end of Toronto: a bend to
// the left, 250 degrees to the right, a longer bend to the left, and the road carries on straight, away from the city. The hill climbs
// Mount Royal halfway through Montréal, runs along the top past the lookout and comes down again, always turning left,
// so the summit is on the left and the whole city on the right.
const begin = (id) => ZONES.find((z) => z.id === id).start;
const LOOP_R = 170, TURN = 2 * Math.PI * 250 / 360, SIDE = (TURN - Math.PI) / 2, SIDE_R = 115, EASE = 50; // EASE: metres to turn the wheel in and out
const OUT = SIDE + 50 * Math.PI / 180; // the last bend turns further, so the highway leaves the city behind instead of running beside it
const sideLen = SIDE * SIDE_R + EASE, outLen = OUT * SIDE_R + EASE, turnLen = TURN * LOOP_R + EASE;
export const LOOP = { s0: begin('toronto') + 1870, r: LOOP_R, in0: 0, in1: 0, mid: 0, s1: 0 };
LOOP.in0 = LOOP.s0 + sideLen; LOOP.in1 = LOOP.in0 + turnLen; LOOP.mid = (LOOP.in0 + LOOP.in1) / 2; LOOP.s1 = LOOP.in1 + outLen;
export const HILL = { s0: begin('montreal') + 1020, up: 460, top: 240, down: 460, h: 78, s1: begin('montreal') + 2180 };
// The road runs straight through a shopping mall on the way to the stadium: six whole 60 m blocks.
export const MALL = { s0: begin('toronto') + 1380, s1: begin('toronto') + 1740 };
// Two campuses in Montréal. At Loyola the road runs straight at the tower of the Administration Building, swings to the right
// in front of it (over `bend` metres, ending 30 m before the front) and goes through the arch beside the chapel.
export const MCGILL = { s0: begin('montreal') + 300, s1: begin('montreal') + 660 };
// Downtown Concordia: a short swing to the right and back on the way in, then straight through the library.
export const CAMPUS = { s0: begin('montreal') + 660, s1: begin('montreal') + 1020, in0: begin('montreal') + 664, in1: begin('montreal') + 844 };
export const LOYOLA = { s0: begin('montreal') + 2640, front: begin('montreal') + 2970, bend: 240, s1: begin('montreal') + 3240 };
// Two colleges beside the highway to Niagara, four 60 m blocks each.
export const SHERIDAN = { s0: begin('qew') + 40, s1: begin('qew') + 280 }, MOHAWK = { s0: begin('qew') + 340, s1: begin('qew') + 580 };
export const inMall = (s) => s >= MALL.s0 && s < MALL.s1;
export const SCENIC = [{ s0: LOOP.s0 - 20, s1: LOOP.s1 + 20 }, { s0: HILL.s0 - 20, s1: HILL.s1 + 20 }];
// places a broken bridge must stay away from
export const NO_BRIDGE = [MALL, SHERIDAN, MOHAWK, MCGILL, CAMPUS, LOYOLA, ...SCENIC].sort((a, b) => a.s0 - b.s0);
export const inScenic = (s, pad = 0) => SCENIC.some((q) => s > q.s0 - pad && s < q.s1 + pad);
// bends that are there for the view: the truck is not pushed out of them as hard
export const inGentle = (s) => inScenic(s) || (s > CAMPUS.in0 && s < CAMPUS.in1);
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));
// height of the road above the plain, and its slope
export function elev(s) {
  const x = s - HILL.s0; if (x <= 0 || s >= HILL.s1) return 0;
  return HILL.h * (x < HILL.up ? ease(x / HILL.up) : ease((HILL.s1 - s) / HILL.down));
}
export const slopeAt = (s) => (s <= HILL.s0 || s >= HILL.s1 ? 0 : (elev(s + 1) - elev(s - 1)) / 2);
// 0 to 1: how much of the wide, cinematic view to use
export const loopView = (s) => ease((s - LOOP.s0 - 40) / 160) * ease((LOOP.s1 - 40 - s) / 160);
export const hillView = (s) => ease((s - HILL.s0 - 60) / 260) * ease((HILL.s1 - 60 - s) / 260);
// clear air on the way to the tower at Loyola and across the field at McGill
export const clearAir = (s) => Math.max(ease((s - LOYOLA.s0 + 260) / 120) * ease((LOYOLA.front + 40 - s) / 80), 0.8 * ease((s - MCGILL.s0 + 160) / 120) * ease((MCGILL.s0 + 230 - s) / 100));
// curvature that comes on, holds and goes off smoothly; it turns through k * (length - EASE)
const hold = (s, a, b, k) => k * ease((s - a) / EASE) * ease((b - s) / EASE);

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
  // stretches that random bends must stay away from
  const mt = begin('montreal'), keep = [[MALL.s0 - 20, MALL.s1 + 70], [LOOP.s0 - 60, LOOP.s1 + 60], [mt + 200, mt + 990], [LOYOLA.s0 - 60, LOYOLA.s1 + 30], [HILL.s0 - 30, HILL.s1 + 30]];
  let s = 320; // downtown start: a straight run past the terminal first
  while (s < FINISH_S - 180) {
    const z = zoneAt(s);
    if (s + 600 > nz.start && s < nz.end) { s = nz.end + 20; continue; } // the Parkway gets its own sweep
    const block = keep.find(([a, b]) => s + 320 > a && s < b); if (block) { s = block[1]; continue; }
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
    if (si > LOOP.s0 && si < LOOP.s1) k = hold(si, LOOP.s0, LOOP.in0, 1 / SIDE_R) + hold(si, LOOP.in0, LOOP.in1, -1 / LOOP_R) + hold(si, LOOP.in1, LOOP.s1, 1 / SIDE_R);
    { const b = LOYOLA.front - 30, a = b - LOYOLA.bend, m = (a + b) / 2; if (si > a && si < b) k = si < m ? hold(si, a, m, -1 / 179) : hold(si, m, b, 1 / 179); }
    { const { in0: a, in1: b } = CAMPUS, m = (a + b) / 2; if (si > a && si < b) k = si < m ? hold(si, a, m, -1 / 104) : hold(si, m, b, 1 / 104); }
    if (si > HILL.s0 && si < HILL.s1) k = hold(si, HILL.s0, HILL.s1, 1 / 480);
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
  out.y = elev(s); // height of the road surface: 0 everywhere but on the hill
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

// is (x, z) at least m metres from every other part of the road? (the stretch around s itself does not count)
const _far = []; for (let s = 0; s < TOTAL; s += 12) { const f = frame(s, {}); _far.push(s, f.x, f.z); }
export function roadClear(x, z, s, m, skip = 170) {
  for (let i = 0; i < _far.length; i += 3) { if (Math.abs(_far[i] - s) < skip) continue; const dx = _far[i + 1] - x, dz = _far[i + 2] - z; if (dx * dx + dz * dz < m * m) return false; }
  return true;
}
