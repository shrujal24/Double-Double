import * as THREE from 'three';
import { ZONES, zoneAt, frame, toWorld, sampleRoute, ROAD_HALF, START_S, FINISH_S, TOTAL, LANES } from './track.js';
import { World } from './world.js';
import { Entities, inSwarm, SWARMS, DRIVE_THRUS, DT_LEN } from './entities.js';
import { Flyovers, FLY_LEN, H as FLY_H } from './flyover.js';
import { Police } from './police.js';
import { pickupTruck, flagPole } from './models.js';
import { flagTexture } from './textures.js';
import { Audio } from './audio.js';
import { Leaderboard, cleanName } from './leaderboard.js';
import { loadAssets, whenLoaded, model, CORE } from './assets.js';

// ---------- Quality ----------
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const small = Math.min(innerWidth, innerHeight) < 600;
const Q = isTouch || small
  ? { dpr: Math.min(devicePixelRatio, 1.75), view: 480, entityView: 300, particles: 500, peds: 5, shadows: true, shadowSize: 1024, post: true, samples: 2, labels: false }
  : { dpr: Math.min(devicePixelRatio, 2), view: 620, entityView: 360, particles: 1200, peds: 9, shadows: true, shadowSize: 2048, post: true, samples: 2, labels: true };
if (isTouch) document.body.classList.add('touch');

// ---------- Renderer / scene ----------
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: !Q.post, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q.dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#cfe6f0', 90, Q.view * 0.95);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 4000);

const hemi = new THREE.HemisphereLight('#fff5e0', '#6a7a5a', 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 2.2);
sun.castShadow = Q.shadows;
sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 300;
sun.shadow.bias = -0.0005; sun.shadow.intensity = 0.9; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
scene.add(sun, sun.target);

const SUN_TINT = { niagara: '#ffe9c9', qew: '#ffe6c4', toronto: '#ffdcae', hwy401: '#ffd9a6', montreal: '#ffc583', prairies: '#ffd08f', calgary: '#fff1e2', rockies: '#fff4e8', vancouver: '#e9eef4' };

// ---------- Post-processing: warm grade, vignette, film grain (the "illustrated" look) ----------
let rt = null, postScene, postCam, postMat;
function setupPost() {
  if (!Q.post) return;
  const w = Math.floor(innerWidth * renderer.getPixelRatio()), h = Math.floor(innerHeight * renderer.getPixelRatio());
  if (rt) rt.dispose();
  rt = new THREE.WebGLRenderTarget(w, h, { samples: Q.samples, type: THREE.HalfFloatType });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  if (!postMat) {
    postMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, boost: { value: 0 }, res: { value: new THREE.Vector2(w, h) }, warm: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float time; uniform float boost; uniform vec2 res; uniform float warm; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
        void main(){
          vec2 uv = vUv;
          vec2 c = uv - 0.5;
          // radial speed blur when boosting
          vec3 col = vec3(0.0);
          float n = boost > 0.01 ? 6.0 : 1.0;
          for (float i = 0.0; i < 6.0; i++) { if (i >= n) break; col += texture2D(tDiffuse, uv - c * i * 0.012 * boost).rgb; }
          col /= n;
          col = aces(col * 1.22);
          // painterly grade: lift shadows toward teal, warm highlights, gentle saturation
          float l = dot(col, vec3(0.299,0.587,0.114));
          col = mix(vec3(l), col, 1.28);
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.38);   // filmic contrast curve
          col += vec3(0.035, 0.02, -0.01) * warm * smoothstep(0.4, 1.0, l);
          col = mix(col, col * vec3(0.92, 1.0, 1.05) + vec3(0.0, 0.015, 0.03), (1.0 - l) * 0.2);
          // vignette
          col *= 1.0 - dot(c, c) * 0.55;
          // paper/film grain
          float g = hash(uv * res + fract(time) * 100.0) - 0.5;
          col += g * 0.07;   // film grain over the whole frame
          gl_FragColor = vec4(pow(clamp(col,0.0,1.0), vec3(1.0/2.2)), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    postScene = new THREE.Scene();
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    q.frustumCulled = false;
    postScene.add(q);
  }
  postMat.uniforms.res.value.set(w, h);
}
setupPost();
if (Q.post) renderer.toneMapping = THREE.NoToneMapping; // tone mapping happens in the post shader

function render(boostAmt) {
  if (Q.post) {
    renderer.setRenderTarget(rt);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    postMat.uniforms.tDiffuse.value = rt.texture;
    postMat.uniforms.time.value = performance.now() / 1000;
    postMat.uniforms.boost.value = boostAmt;
    renderer.render(postScene, postCam);
  } else renderer.render(scene, camera);
}

// ---------- Game objects ----------
loadAssets(renderer, scene, Q);
const world = new World(scene, Q);
const ents = new Entities(scene, Q);
const fly = new Flyovers(scene);
const police = new Police(scene);
const audio = new Audio();
const lb = new Leaderboard();
const truck = pickupTruck('#c8102e');
truck.traverse((o) => { if (o.isMesh) o.castShadow = true; });
// a Canadian flag on a short mast at the back of the bed, streaming behind the truck
const truckFlag = flagPole('canada', 2.4);
truckFlag.scale.setScalar(0.36);
truckFlag.rotation.y = Math.PI / 2 - 0.75;
truckFlag.position.set(-0.85, 1.45, -2.3);
(truck.userData.body || truck).add(truckFlag);
{ // Canadian flag decal across the tailgate
  const tg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshLambertMaterial({ map: flagTexture('canada') }));
  tg.position.set(0, 1.18, -2.58); tg.rotation.y = Math.PI; (truck.userData.body || truck).add(tg);
}
truck.scale.setScalar(1.0);
// swap in the detailed Blender truck once it has loaded (wheels spin separately)
// once the start's models are in, rebuild the street (only on the menu, never mid-race) so the first blocks use them
whenLoaded(CORE, () => { if (G.state === 'menu') world.reset(); else world.refreshAhead(); });
whenLoaded(['truck', 'truck_wheel'], () => {
  const body = truck.userData.body;
  for (const c of [...truck.children]) if (c !== body) truck.remove(c);
  for (const c of [...body.children]) if (c !== truckFlag) body.remove(c);
  body.add(model('truck'));
  truckFlag.position.set(-0.92, 1.42, 2.3 * -1);
  const wheels = [];
  for (const x of [-0.98, 0.98]) for (const z of [1.6, -1.6]) {
    const w = new THREE.Group(); w.position.set(x, 0.5, z);
    const m = model('truck_wheel'); if (x < 0) m.rotation.y = Math.PI; w.add(m);
    truck.add(w); wheels.push(w);
  }
  truck.userData.wheels = wheels;
  truck.traverse((o) => { if (o.isMesh) o.castShadow = true; });
});
scene.add(truck);

const P = { s: START_S - 8, d: LANES[0], v: 0, vd: 0, y: 0, vy: 0, air: false, len: 5.2, wid: 2.2, boost: 0.6, boosting: false, grip: 1, iceT: 0, hitCooldown: 0, shake: 0, bump: 0 };
const G = { state: 'menu', time: 0, raceTime: 0, countdown: 0, knocks: 0, knockPts: 0, pickupPts: 0, combo: 0, comboT: 0, bestCombo: 0, zone: null, finished: false, finishTime: 0, place: 1, results: null, autoGas: isTouch };

// ---------- Input ----------
const keys = {};
const touch = { left: false, right: false, boost: false, brake: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.code] = true;
  audio.init();
  if (e.code === 'KeyM') { audio.setMuted(!audio.muted); syncToggles(); }
  if (e.code === 'KeyH' && G.state === 'race') audio.horn();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (G.state === 'race' || G.state === 'countdown')) pause();
  else if ((e.code === 'KeyP' || e.code === 'Escape') && G.state === 'paused') resume();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
function bindHold(id, prop) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); touch[prop] = true; el.classList.add('down'); audio.init(); };
  const off = (e) => { e.preventDefault(); touch[prop] = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
bindHold('tLeft', 'left'); bindHold('tRight', 'right'); bindHold('tBoost', 'boost'); bindHold('tBrake', 'brake');
$('tHorn').addEventListener('pointerdown', (e) => { e.preventDefault(); audio.init(); audio.horn(); });

function input() {
  const left = keys.ArrowLeft || keys.KeyA || touch.left;
  const right = keys.ArrowRight || keys.KeyD || touch.right;
  const gas = keys.ArrowUp || keys.KeyW || (G.autoGas && !touch.brake);
  const brake = keys.ArrowDown || keys.KeyS || touch.brake;
  const boost = keys.Space || touch.boost;
  return { steer: (right ? 1 : 0) - (left ? 1 : 0), gas, brake, boost };
}

// ---------- HUD helpers ----------
const hud = { place: $('placeNum'), timer: $('timer'), score: $('scoreSmall'), boostFill: $('boostFill'), boostWrap: $('boostWrap'), combo: $('combo'), popups: $('popups'), banner: $('banner'), zoneChip: $('zoneChip'), hint: $('hint') };
function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; }
function popup(text, cls = '') {
  const el = document.createElement('div');
  el.className = 'popup ' + cls; el.textContent = text;
  el.style.left = 40 + Math.random() * 20 + '%';
  hud.popups.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
let bannerTimer = 0;
function showBanner(main, sub) {
  $('bannerMain').textContent = main; $('bannerSub').textContent = sub;
  hud.banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hud.banner.classList.remove('show'), 3200);
}
let chipTimer = 0;
function showChip(text) {
  hud.zoneChip.textContent = text; hud.zoneChip.classList.add('show');
  clearTimeout(chipTimer); chipTimer = setTimeout(() => hud.zoneChip.classList.remove('show'), 3500);
}

// Minimap
const mm = $('minimap'), mmg = mm.getContext('2d');
const route = sampleRoute(300);
let mmBounds;
{
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of route) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  mmBounds = { x0, x1, z0, z1 };
}
function mmPt(s) {
  const f = frame(s);
  const { x0, x1, z0, z1 } = mmBounds;
  const pad = 16, W = mm.width - pad * 2, H = mm.height - pad * 2;
  const sc = Math.min(W / (z1 - z0 || 1), H / (x1 - x0 || 1));
  // map so that the route runs left (Toronto/east) to right (Vancouver/west)... flip so travel goes right-to-left like a real map
  const u = pad + W - (f.z - z0) * sc - (W - (z1 - z0) * sc) / 2;
  const v = pad + (f.x - x0) * sc + (H - (x1 - x0) * sc) / 2;
  return [u, v];
}
function drawMinimap() {
  const g = mmg;
  g.clearRect(0, 0, mm.width, mm.height);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#0b1a28'; g.lineWidth = 12; g.beginPath();
  for (let i = 0; i <= 120; i++) { const [u, v] = mmPt((i / 120) * TOTAL); i ? g.lineTo(u, v) : g.moveTo(u, v); }
  g.stroke();
  g.strokeStyle = '#fff4dc'; g.lineWidth = 6; g.stroke();
  // progress
  g.strokeStyle = '#c8102e'; g.lineWidth = 6; g.beginPath();
  const n = Math.max(1, Math.round((P.s / TOTAL) * 120));
  for (let i = 0; i <= n; i++) { const [u, v] = mmPt((i / 120) * TOTAL); i ? g.lineTo(u, v) : g.moveTo(u, v); }
  g.stroke();
  g.font = '18px "Lilita One", sans-serif'; g.textAlign = 'center';
  for (const z of ZONES) if (z.city) {
    const [u, v] = mmPt(z.start + 40);
    g.fillStyle = '#ffc93c'; g.beginPath(); g.arc(u, v, 6, 0, 7); g.fill();
    g.fillStyle = '#fff4dc'; g.fillText(z.city.replace('é', 'e').slice(0, 3).toUpperCase(), u, v - 11);
  }
  for (const r of ents.rivals) { const [u, v] = mmPt(r.s); g.fillStyle = r.color; g.beginPath(); g.arc(u, v, 4.5, 0, 7); g.fill(); }
  const [u, v] = mmPt(P.s);
  g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(u, v, 7, 0, 7); g.fill(); g.stroke();
}

// Speedometer
const sp = $('speedo'), spg = sp.getContext('2d');
function drawSpeedo(kmh, boosting) {
  const g = spg, W = sp.width, cx = W / 2, cy = W / 2, R = W / 2 - 8;
  g.clearRect(0, 0, W, W);
  g.fillStyle = '#13293d'; g.strokeStyle = '#fff4dc'; g.lineWidth = 6;
  g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, max = 240;
  g.strokeStyle = '#fff4dc'; g.lineWidth = 3; g.font = '16px "Lilita One", sans-serif'; g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k <= max; k += 20) {
    const a = a0 + (a1 - a0) * (k / max);
    const r1 = R - 6, r2 = R - (k % 40 ? 14 : 20);
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    if (k % 40 === 0) g.fillText(k, cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34));
  }
  const a = a0 + (a1 - a0) * Math.min(1, kmh / max);
  g.strokeStyle = boosting ? '#ffc93c' : '#ff6b3d'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); g.stroke();
  g.fillStyle = '#fff4dc'; g.font = `${W * 0.24}px "Lilita One", sans-serif`;
  g.fillText(Math.round(kmh), cx, cy + R * 0.38);
  g.font = `${W * 0.08}px "Lilita One", sans-serif`; g.fillText('KM/H', cx, cy + R * 0.68);
}

// ---------- Race flow ----------
function resetRace() {
  world.reset(); ents.reset(); fly.reset(); police.reset();
  G.nextFly = 12; G.flyWarn = null; G.swarmShown = null; G.dtUsed = new Set();
  Object.assign(P, { s: START_S - 8, d: LANES[0], v: 0, vd: 0, y: 0, vy: 0, air: false, boost: 0.6, boosting: false, grip: 1, iceT: 0, hitCooldown: 0, shake: 0, bump: 0 });
  Object.assign(G, { time: 0, raceTime: 0, knocks: 0, knockPts: 0, pickupPts: 0, combo: 0, comboT: 0, bestCombo: 0, zone: null, finished: false, finishTime: 0, place: 8 });
  hud.popups.innerHTML = '';
}

function startRace() {
  audio.init();
  if (isTouch && fsOK && !document.fullscreenElement) goFull(); // phones: full screen, locked sideways
  setTimeout(resize, 400); $('rotate').classList.add('hidden');
  resetRace();
  showScreen(null);
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  hud.hint.style.opacity = 1;
  G.state = 'countdown'; G.countdown = 3.6;
  snapCamera();
}

function quietLoops() { audio.sirenLoop(0, 0); audio.chopper(0); }
function pause() { if (G.state !== 'race' && G.state !== 'countdown') return; quietLoops(); G.prevState = G.state; G.state = 'paused'; syncToggles(); showScreen('pause'); }
function resume() { if (G.state !== 'paused') return; G.state = G.prevState || 'race'; showScreen(null); last = performance.now(); }
function toMenu() {
  quietLoops(); G.state = 'menu'; showScreen('title'); resize();
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('countdown').classList.add('hidden');
  resetRace(); snapCamera();
}
addEventListener('blur', () => pause());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function computeScore() {
  const timeBonus = Math.max(0, Math.round((470 - G.finishTime) * 120));
  const placeBonus = [6000, 4000, 3000, 2200, 1500, 1000, 600, 300][G.place - 1] || 0;
  const total = G.knockPts + G.pickupPts + timeBonus + placeBonus;
  return { timeBonus, placeBonus, total };
}

function finishRace() {
  G.finished = true; G.finishTime = G.raceTime; police.reset();
  G.place = 1 + ents.rivals.filter((r) => r.done && r.finishTime < G.finishTime).length;
  audio.oCanada();
  showBanner('YOU MADE IT!', `Vancouver in ${fmt(G.finishTime)}`);
  setTimeout(showResults, 2600);
}
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'); }

let lastRun = null;
function showResults() {
  G.state = 'results';
  const sc = computeScore();
  lastRun = { score: sc.total, time: G.finishTime, place: G.place, knocks: G.knocks };
  $('resTitle').textContent = 'You made it to Vancouver, eh!';
  $('resPlace').textContent = fmt(G.finishTime);
  $('resTime').textContent = fmt(G.finishTime);
  $('resKnocks').textContent = G.knocks;
  $('resCombo').textContent = G.bestCombo + 'x';
  $('resBreakdown').innerHTML = [
    ['Combo points', G.knockPts], ['Timbits & coffee', G.pickupPts], ['Time bonus', sc.timeBonus], ['Finish bonus', sc.placeBonus],
  ].map(([a, b]) => `<div><span>${a}</span><b>${b.toLocaleString()}</b></div>`).join('');
  $('resScore').textContent = sc.total.toLocaleString();
  renderSaveBox();
  showScreen('results');
  $('touch').classList.add('hidden');
  saveRun();
}

let saved = false;
async function saveRun() {
  if (!lastRun || saved) return;
  saved = true;
  try {
    const res = await lb.submit(lastRun, guestName());
    const box = $('saveBox');
    if (res.saved === 'online') box.innerHTML = res.guest ? `✅ Saved to the leaderboard as <b>${esc(guestName())}</b>. Sign in with Google or 𝕏 to keep it on every device.` : '✅ Score saved to the online leaderboard!';
    else if (res.saved === 'kept-best') box.innerHTML = `Your best is still ${res.best.toLocaleString()}. Keep going!`;
    else if (!lb.online) box.innerHTML = 'Saved on this device. (Online leaderboard not set up yet.)';
    else renderSaveBox();
  } catch (e) { saved = false; $('saveBox').textContent = 'Could not save: ' + e.message; }
}
function renderSaveBox() {
  const box = $('saveBox');
  saved = false;
  if (!lb.online) { box.textContent = 'Saving on this device…'; return; }
  if (lb.user) { box.textContent = `Saving as ${lb.user.name}…`; return; }
  box.innerHTML = '<div>Saving as a guest… or sign in to keep your score on every device:</div><div class="row"><button class="btn google sm" data-signin="google">Google</button><button class="btn x sm" data-signin="twitter">𝕏 Twitter</button></div>';
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-signin]');
  if (!b) return;
  try { await lb.signIn(b.dataset.signin); if (G.state === 'results') { saved = false; await saveRun(); } if (!$('leaderboard').classList.contains('hidden')) openLeaderboard(); }
  catch (err) { alertBox(err.message || String(err)); }
});
function alertBox(msg) { popup(msg.slice(0, 80), 'bad'); console.warn(msg); }

// ---------- Leaderboard UI ----------
async function openLeaderboard() {
  showScreen('leaderboard', true);
  const list = $('lbList'); list.innerHTML = '<li>Loading…</li>';
  const auth = $('lbAuth');
  if (!lb.online) auth.innerHTML = '';
  else if (lb.user) auth.innerHTML = `<span>Signed in as <b>${esc(lb.user.name)}</b></span><button class="btn ghost sm" id="signOutBtn">Sign out</button>`;
  else auth.innerHTML = '<span>Sign in to compete:</span><button class="btn google sm" data-signin="google">Google</button><button class="btn x sm" data-signin="twitter">𝕏 Twitter</button>';
  const so = $('signOutBtn'); if (so) so.onclick = async () => { await lb.signOut(); openLeaderboard(); };
  $('lbNote').textContent = lb.online ? 'Top 50 drivers across Canada.' : 'The online leaderboard is not set up yet. These are your scores on this device.';
  try {
    const { rows } = await lb.top50();
    if (!rows.length) { list.innerHTML = '<li>No scores yet. Be the first!</li>'; return; }
    list.innerHTML = rows.map((r, i) => {
      const me = lb.user && r.id === lb.user.uid;
      const av = r.photo ? `<img src="${esc(r.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="av">${esc((r.name || '?')[0])}</span>`;
      return `<li class="${me ? 'me' : ''}"><span class="rk">${i + 1}</span>${av}<span class="nm">${esc(r.name || 'Anonymous')}<small>${fmt(r.time || 0)} · ${r.knocks || 0} knockdowns</small></span><span class="sc">${(r.score || 0).toLocaleString()}</span></li>`;
    }).join('');
  } catch (e) { list.innerHTML = `<li>Could not load the leaderboard (${esc(e.message)})</li>`; }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
lb.onUser((u) => { $('whoami').textContent = u ? `Signed in as ${u.name}` : ''; });
function guestName() { return cleanName(''); } // guests post as 'Guest Driver'

// ---------- Screens ----------
const screens = ['title', 'how', 'pause', 'results', 'leaderboard'];
let overlayReturn = null;
function showScreen(id, overlay = false) {
  if (overlay) { overlayReturn = screens.find((s) => !$(s).classList.contains('hidden')) || null; }
  for (const s of screens) $(s).classList.toggle('hidden', s !== id && !(overlay && s === overlayReturn));
  if (id) $(id).classList.remove('hidden');
}
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  b.closest('.screen').classList.add('hidden');
}));
$('startBtn').onclick = startRace;
$('lbBtn').onclick = () => openLeaderboard();
$('howBtn').onclick = () => showScreen('how', true);
$('pauseBtn').onclick = pause;
// ---------- Full screen + landscape ----------
const fsOK = document.fullscreenEnabled || document.webkitFullscreenEnabled;
function goFull() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return Promise.resolve();
  return Promise.resolve(req.call(el, { navigationUI: 'hide' })).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}
function toggleFull() {
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else goFull();
}
for (const id of ['fsBtn', 'fsBtn2']) { const b = $(id); if (!fsOK) b.style.display = 'none'; else b.onclick = (e) => { e.stopPropagation(); toggleFull(); }; }
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && fsOK) toggleFull(); });
$('resumeBtn').onclick = resume;
$('restartBtn').onclick = startRace;
$('menuBtn').onclick = toMenu;
$('againBtn').onclick = startRace;
$('resLbBtn').onclick = () => openLeaderboard();
$('resMenuBtn').onclick = toMenu;
$('shareBtn').onclick = async () => {
  if (!lastRun) return;
  const text = `I drove Toronto → Vancouver in ${fmt(lastRun.time)} and knocked over ${lastRun.knocks} things in Double Double! 🍁 Score: ${lastRun.score.toLocaleString()}`;
  try { if (navigator.share) await navigator.share({ text, url: location.href }); else { await navigator.clipboard.writeText(text + ' ' + location.href); popup('Copied to clipboard!', 'good'); } } catch { /* cancelled */ }
};
function syncToggles() {
  $('musicToggle').textContent = audio.musicOn ? 'Music on' : 'Music off';
  $('soundToggle').textContent = audio.muted ? 'Sound off' : 'Sound on';
}
$('musicToggle').onclick = () => { audio.init(); audio.setMusic(!audio.musicOn); syncToggles(); };
$('soundToggle').onclick = () => { audio.init(); audio.setMuted(!audio.muted); syncToggles(); };

// Title poster: landscape art on wide screens; on phones the tall cover sits at the top (Meter Down style)
// with the "Double Double" logo on its own layer so it can sway, maple leaves drifting down, and
// sparkling headlights pinned to the art.
{
  const ARTS = {
    wide: { src: 'assets/title-art.jpg', w: 1672, h: 941, lights: [[672, 662], [975, 655]], fit: 'cover' },
    tall: { src: 'assets/title-art-mobile.webp', w: 941, h: 1672, lights: [[126, 1102], [392, 1090]], fit: 'width', logo: { src: 'assets/title-logo-mobile.webp', x: 87, y: 8, w: 804, h: 409 } },
  };
  let cur = null;
  const logo = $('titleLogo');
  const place = () => {
    const a = innerHeight > innerWidth * 1.1 ? ARTS.tall : ARTS.wide;
    if (a !== cur) {
      cur = a; const img = new Image();
      img.onload = () => { if (cur === a) { $('titleArt').style.backgroundImage = `url(${a.src})`; $('title').classList.add('poster'); $('title').classList.toggle('tall', a === ARTS.tall); } };
      img.src = a.src;
      if (a.logo && !logo.src) logo.src = a.logo.src;
    }
    const W = innerWidth, Hh = innerHeight;
    const k = a.fit === 'width' ? W / a.w : Math.max(W / a.w, Hh / a.h);
    const ox = a.fit === 'width' ? 0 : (W - a.w * k) / 2, oy = a.fit === 'width' ? 0 : (Hh - a.h * k) / 2;
    ['glintL', 'glintR'].forEach((id, i) => { const el = $(id); el.style.left = `${ox + a.lights[i][0] * k}px`; el.style.top = `${oy + a.lights[i][1] * k}px`; el.style.fontSize = `${k * (a === ARTS.tall ? 16 : 22)}px`; });
    if (a.logo) Object.assign(logo.style, { left: `${ox + a.logo.x * k}px`, top: `${oy + a.logo.y * k}px`, width: `${a.logo.w * k}px`, height: `${a.logo.h * k}px` });
  };
  place(); addEventListener('resize', place);
  // drifting maple leaves
  const box = $('titleLeaves');
  for (let i = 0; i < 9; i++) {
    const l = document.createElement('i');
    l.textContent = '🍁';
    l.style.left = `${(i * 11 + Math.random() * 8) % 100}%`;
    l.style.fontSize = `${14 + Math.random() * 14}px`;
    l.style.animationDuration = `${7 + Math.random() * 6}s, ${2.5 + Math.random() * 2}s`;
    l.style.animationDelay = `${-Math.random() * 12}s, ${-Math.random() * 3}s`;
    box.appendChild(l);
  }
}

// ---------- Physics ----------
const V_MAX = 70, V_BOOST = 100, ACC = 23; // Dec 22: faster
function updatePlayer(dt, inp) {
  const f = frame(P.s);
  const vmax = P.boosting ? V_BOOST : V_MAX;
  P.boosting = inp.boost && P.boost > 0.02 && G.state === 'race';
  if (P.boosting) { P.boost = Math.max(0, P.boost - dt * 0.28); if (!G.wasBoosting) audio.boost(); }
  else P.boost = Math.min(1, P.boost + dt * 0.012);
  G.wasBoosting = P.boosting;

  if (G.state !== 'race' || G.finished) { inp = { ...inp, gas: G.finished, brake: false }; }
  if (inp.gas) P.v += (P.boosting ? ACC * 2.2 : ACC * (1 - (P.v / vmax) ** 2)) * dt;
  else P.v -= 6 * dt;
  if (inp.brake) P.v -= 45 * dt;
  if (P.v > vmax) P.v -= (P.v - vmax) * 2 * dt;
  if (G.finished) P.v = Math.max(0, P.v - 20 * dt);
  P.v = Math.max(0, P.v);

  // steering in road space
  P.iceT -= dt;
  P.grip = P.iceT > 0 ? 0.18 : 1;
  const steerPow = 10.5 * Math.min(1, 0.25 + P.v / 22);
  const target = inp.steer * steerPow;
  P.vd += (target - P.vd) * Math.min(1, dt * 7 * P.grip);
  // centrifugal drift on curves (positive curvature = left bend pushes you right)
  const drift = f.k * P.v * P.v * 0.22;
  P.d += (P.vd + drift) * dt;
  P.s += P.v * dt;
  updateVertical(dt);

  // can't leave the road: bounce off the curbs
  const lim = ROAD_HALF - P.wid / 2 - 0.1;
  if (Math.abs(P.d) > lim) {
    P.d = Math.sign(P.d) * lim;
    if (P.v > 8) { P.v *= 1 - 1.6 * dt; P.shake = Math.max(P.shake, 0.15); if (Math.random() < 0.3) audio.scrape(); }
    P.vd *= -0.2;
  }
  P.hitCooldown -= dt;
  P.shake = Math.max(0, P.shake - dt * 1.8);
  P.bump = Math.max(0, P.bump - dt * 3);

  // rivals contact
  for (const r of ents.rivals) {
    const ds = r.s - P.s, dd = r.d - P.d;
    if (Math.abs(P.y - fly.arcY(r.s)) < 1.5 && Math.abs(ds) < 4.6 && Math.abs(dd) < 2.05) {
      const push = (2.05 - Math.abs(dd)) * 0.5 * (Math.sign(dd) || 1);
      P.d -= push; r.d += push; r.targetD = r.d;
      if (ds > 0 && Math.abs(dd) < 1.4) { P.v = Math.min(P.v, r.v * 0.97); }
      else if (ds < 0 && Math.abs(dd) < 1.4) { r.v = Math.min(r.v, P.v * 0.97); }
      if (P.hitCooldown <= 0) { audio.thud(); P.shake = 0.25; P.hitCooldown = 0.4; if (Math.random() < 0.5) popup('Sorry!', ''); }
    }
  }
}

// flyovers: follow the deck, take off at the broken end, land or drop into the gap
function updateVertical(dt) {
  const sf = fly.at(P.s);
  if (!P.air) {
    if (sf) { P.y = sf.h; P.vy = P.v * sf.k; return; }
    P.air = true; G.airT = 0; audio.whoosh(); // off the kicker!
  }
  G.airT += dt;
  P.vy -= 24 * dt;
  P.y += P.vy * dt;
  if (sf && P.y <= sf.h + 0.02) {
    if (P.y >= sf.h - 1.6) { // landed
      P.air = false; P.y = sf.h; P.vy = P.v * sf.k;
      if (G.airT > 0.35 && G.state === 'race') {
        const pts = Math.round(300 + G.airT * 400);
        G.knockPts += pts; P.boost = Math.min(1, P.boost + 0.15);
        popup(`BIG AIR! +${pts}`, 'good'); audio.land(); P.shake = 0.5; P.bump = 0.4;
      }
    } else wipeout();
  } else if (!sf && P.y < FLY_H - 3) wipeout();
}
function wipeout() {
  const f = fly.gapAt(P.s) || fly.list.find((x) => P.s > x.a && P.s < x.a + FLY_LEN);
  P.air = false; P.vy = 0;
  if (f) { P.s = fly.gapEnd(f) + 4; P.y = FLY_H; }
  P.v = 22; P.vd = 0; P.shake = 0.9; P.hitCooldown = 1.2;
  G.combo = 0; G.comboT = 0;
  audio.crash(); popup('FELL IN THE GAP! TOO SLOW', 'bad');
}

function updateRivals(dt) {
  for (const r of ents.rivals) {
    if (G.state !== 'race') { r.v = 0; continue; }
    const f = frame(r.s + 30);
    let vt = V_MAX * r.skill * (1 - Math.min(0.3, Math.abs(f.k) * 22));
    const gap = r.s - P.s;
    if (gap > 120) vt *= 0.88; else if (gap < -150) vt *= 1.12; else if (gap < -40) vt *= 1.04;
    if (r.done) vt = Math.max(0, r.v - 15 * dt);
    r.v += Math.max(-30 * dt, Math.min(ACC * 0.9 * dt, vt - r.v));
    // look ahead for blockers in my lane
    if (!r.laneT || r.laneT < G.time) {
      const blocked = (d) => ents.list.some((e) => !e.hit && !e.pickup && e.kind !== 'pothole' && e.kind !== 'puddle' && e.s > r.s && e.s - r.s < 50 && Math.abs(e.d - d) < (e.wid + 2) / 2)
        || ents.rivals.some((o) => o !== r && o.s > r.s && o.s - r.s < 10 && Math.abs(o.d - d) < 2);
      if (blocked(r.targetD)) {
        const opts = LANES.filter((d) => !blocked(d)).sort((a, b) => Math.abs(a - r.d) - Math.abs(b - r.d));
        if (opts.length) r.targetD = opts[0];
      }
      r.laneT = G.time + 0.3;
    }
    r.d += Math.max(-6 * dt, Math.min(6 * dt, r.targetD - r.d));
    r.s += r.v * dt;
    // heavy obstacles slow rivals too
    for (const e of ents.list) {
      if (e.s > r.s + 20) break;
      if (e.heavy && !e.hit && Math.abs(e.s - r.s) < (e.len + 4.3) / 2 && Math.abs(e.d - r.d) < (e.wid + 2) / 2) { r.v *= 0.5; r.targetD = LANES[(Math.random() * 4) | 0]; }
    }
    if (!r.done && r.s >= FINISH_S) { r.done = true; r.finishTime = G.raceTime; }
    placeCar(r.obj, r.s, r.d, r.v, (r.targetD - r.d) * 0.6, dt, fly.arcY(r.s));
  }
}

const _w = {};
function placeCar(obj, s, d, v, vd, dt, bump = 0) {
  toWorld(s, d, _w);
  obj.position.set(_w.x, bump, _w.z);
  const yaw = _w.h - Math.atan2(vd, Math.max(v, 6));
  obj.rotation.y = yaw;
  const body = obj.userData.body;
  if (body) { body.rotation.z += ((-vd / 12) * 0.12 - body.rotation.z) * Math.min(1, dt * 8); }
  for (const w of obj.userData.wheels || []) w.rotation.x += v * dt / 0.45;
}

// ---------- Events from collisions ----------
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'knock') {
      G.combo = G.comboT > 0 ? G.combo + 1 : 1;
      G.comboT = 2.4;
      G.bestCombo = Math.max(G.bestCombo, G.combo);
      G.knocks++;
      const pts = ev.pts * G.combo;
      G.knockPts += pts;
      // in a rush-hour swarm you plough on at full speed; big things cost a bit more
      if (!ev.swarm && !inSwarm(P.s)) P.v *= ev.kind === 'cone' ? 0.98 : ev.big ? 0.88 : 0.94;
      if (police.knock(ev.kind, ev.swarm)) { popup(`WANTED ${'★'.repeat(police.stars)}`, 'cop'); audio.siren(); }
      P.boost = Math.min(1, P.boost + 0.03);
      P.shake = Math.max(P.shake, 0.12);
      audio.knock(G.combo);
      if (ev.kind === 'goose') audio.honkGoose();
      popup(`${ev.label} +${pts}`);
      if (G.combo > 1) { hud.combo.textContent = `${G.combo}X`; hud.combo.classList.remove('show'); void hud.combo.offsetWidth; hud.combo.classList.add('show'); }
    } else if (ev.type === 'crash') {
      P.hitCooldown = 1.0;
      P.v *= ev.kind === 'moose' ? 0.15 : 0.35;
      P.vd = ev.dir * 6;
      P.d += ev.dir * 0.8;
      P.shake = 0.7; P.bump = 0.6;
      G.combo = 0; G.comboT = 0;
      audio.crash();
      popup(ev.label, 'bad');
    } else if (ev.type === 'pickup') {
      audio.pickup();
      if (ev.kind === 'coffee') { P.boost = Math.min(1, P.boost + 0.4); popup('Double Double! +BOOST', 'good'); G.pickupPts += 100; }
      else { P.boost = Math.min(1, P.boost + 0.25); G.pickupPts += 300; popup('Timbits! +300', 'good'); }
    } else if (ev.type === 'pothole') {
      P.v *= 0.86; P.shake = 0.45; P.bump = 0.5; audio.thud(); popup('POTHOLE!', 'bad');
    } else if (ev.type === 'puddle') {
      P.v *= 0.93; P.shake = 0.2; audio.splash(); popup('SPLASH!', 'good');
    } else if (ev.type === 'heli') {
      showBanner('★★★★★', 'POLICE HELICOPTER! BOOST TO ESCAPE THE SEARCHLIGHT');
    } else if (ev.type === 'police') {
      popup('POLICE! LOSE THEM!', 'cop');
    } else if (ev.type === 'copDown') {
      G.knockPts += 1000; popup('COP FELL IN THE GAP! +1000', 'good');
    } else if (ev.type === 'copYeet') {
      ents.launchObj(ev.obj, ev.s, ev.d, ev.v, P.d);
      G.knockPts += 1500; P.v *= 0.85; P.shake = 0.5; audio.crash(); popup('COP YEET! +1500', 'cop');
    } else if (ev.type === 'busted') {
      const fine = Math.min(G.knockPts, 1000 + Math.round(G.knockPts * 0.1));
      G.knockPts -= fine; P.v *= 0.15; P.shake = 0.8; G.combo = 0; G.comboT = 0;
      audio.busted(); showBanner('BUSTED!', `−${fine.toLocaleString()} pts fine`);
    } else if (ev.type === 'evade') {
      popup(ev.stars ? `LOST A STAR ${'★'.repeat(ev.stars)}` : 'YOU LOST THE COPS!', 'good');
    } else if (ev.type === 'ice') {
      if (P.iceT <= 0) popup('BLACK ICE!', 'bad');
      P.iceT = 1.3;
    }
  }
}

// ---------- Flyovers: first one ~12 s in, then every 30 s ----------
function scheduleFlyover() {
  if (G.raceTime < G.nextFly - 6.5) {
    const f = G.flyWarn;
    if (f && !f.warned && P.s > f.a - 140) { f.warned = true; popup('BRIDGE OUT AHEAD! BOOST!', 'bad'); }
    return;
  }
  let a = P.s + Math.max(240, Math.min(470, P.v * 6.5));
  for (const w of SWARMS) if (a + FLY_LEN + 30 > w.s0 && a - 30 < w.s1) a = w.s1 + 40;
  for (const t of DRIVE_THRUS) if (a + FLY_LEN + 30 > t && a - 30 < t + DT_LEN) a = t + DT_LEN + 40;
  G.nextFly = G.raceTime + 6.5 + 30;
  if (a + FLY_LEN > FINISH_S - 150 || a - P.s > 900) return;
  ents.clearRange(a - 15, a + FLY_LEN + 15);
  G.flyWarn = fly.spawn(a);
}

// ---------- Wanted stars HUD + siren ----------
const wantedEl = $('wanted'), starEls = [...wantedEl.children];
let shownStars = -1;
function updateWanted(dt) {
  if (police.stars !== shownStars) {
    shownStars = police.stars;
    starEls.forEach((el, i) => el.classList.toggle('lit', i < shownStars));
    wantedEl.classList.toggle('on', shownStars > 0);
  }
  const near = police.nearestGap(P.s);
  wantedEl.classList.toggle('flash', near < 120);
  audio.sirenLoop(G.state === 'race' && police.cops.length ? Math.max(0, 1 - near / 260) : 0, dt);
  audio.chopper(G.state === 'race' && police.heli ? Math.max(0.2, 1 - Math.abs(police.heli.s - P.s) / 200) : 0);
  // the swarm banner
  const sw = inSwarm(P.s + 60);
  if (sw && G.swarmShown !== sw && G.state === 'race') { G.swarmShown = sw; showBanner('DELIVERY RUSH HOUR', 'Plough through, you will not slow down!'); }
}

// ---------- Camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function cameraTarget(out, look) {
  toWorld(P.s, P.d, _w);
  const fx = Math.sin(_w.h), fz = Math.cos(_w.h);
  // close chase cam: stays tight behind the truck even at top speed
  // closer chase cam (Dec 22): still high enough to read the road ahead; pulled back on narrow portrait phones
  const pt = innerHeight > innerWidth ? 1.25 : 1; // portrait is narrow: pull back so the road fits
  const back = (5.9 + P.v * 0.01) * pt, up = (3.25 + P.v * 0.004) * pt;
  out.set(_w.x - fx * back, up + P.y * 0.9, _w.z - fz * back);
  const ahead = toWorld(P.s + 18, P.d * 0.75);
  look.set(ahead.x, 0.9 + P.y * 0.8, ahead.z);
}
const _cp = new THREE.Vector3(), _cl = new THREE.Vector3();
function snapCamera() { cameraTarget(camPos, camLook); camera.position.copy(camPos); camera.lookAt(camLook); }

// ---------- Main loop ----------
let last = performance.now();
let attractT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  adaptQuality(dt);
  if (G.state === 'paused') { render(0); return; }
  G.time += dt;

  const inp = input();
  if (G.state === 'countdown') {
    const prev = Math.ceil(G.countdown - 0.6);
    G.countdown -= dt;
    const n = Math.ceil(G.countdown - 0.6);
    const cd = $('countdown');
    cd.classList.remove('hidden');
    if (n !== prev || !cd.firstChild) {
      cd.innerHTML = `<span>${n > 0 ? n : 'GO!'}</span>`;
      audio.beep(n <= 0);
    }
    if (G.countdown <= 0) { G.state = 'race'; cd.classList.add('hidden'); }
  }

  if (G.state === 'race' || G.state === 'results' || G.state === 'countdown') {
    if (G.state === 'race' && !G.finished) G.raceTime += dt;
    updatePlayer(dt, inp);
    updateRivals(dt);
    const events = [];
    ents.update(dt, P, G.time, events, fly);
    fly.update(P, events, G.time);
    if (G.state === 'race') { police.update(dt, P, V_MAX, fly, events, G.time); scheduleFlyover(); }
    if (G.state === 'race') handleEvents(events);
    updateWanted(dt);
    // Tim's drive-thru: roll under the canopy in the right lane for a full boost
    if (G.state === 'race') for (const t of DRIVE_THRUS) {
      if (P.s > t && P.s < t + DT_LEN && Math.abs(P.d - LANES[3]) < 2.4 && !G.dtUsed.has(t) && P.y < 1) {
        G.dtUsed.add(t); P.boost = 1; G.pickupPts += 500; audio.pickup();
        popup("TIM'S DRIVE-THRU! FULL BOOST +500", 'good');
      }
    }
    G.comboT -= dt;
    if (G.comboT <= 0 && G.combo) { G.combo = 0; hud.combo.classList.remove('show'); }
    if (!G.finished && P.s >= FINISH_S && G.state === 'race') finishRace();

    // zone changes
    const z = zoneAt(P.s);
    if (z !== G.zone) {
      G.zone = z;
      if (z.city) showBanner(z.welcome, z.sub); else showChip(z.road);
    }
    // HUD
    const place = 1 + ents.rivals.filter((r) => (r.done && !G.finished) || r.s > P.s).length;
    if (!G.finished) G.place = place;
    hud.place.textContent = G.finished ? G.place : place;
    hud.timer.textContent = fmt(G.raceTime);
    hud.score.textContent = `${(G.knockPts + G.pickupPts).toLocaleString()} pts`;
    hud.boostFill.style.width = `${P.boost * 100}%`;
    hud.boostWrap.classList.toggle('on', P.boosting);
    if (G.raceTime > 12) hud.hint.style.opacity = 0;
    if ((G.time * 10 | 0) % 2 === 0) drawMinimap();
    drawSpeedo(P.v * 2.35, P.boosting);
    const slip = P.iceT > 0 ? 0.9 : Math.max(0, Math.abs(P.vd) / 10 - 0.55) * (P.v / V_MAX) * 2;
    audio.engine(Math.min(1, P.v / V_BOOST), P.boosting, true, slip);
    const fallsS = ZONES[0].start + 480;
    audio.ambience(z.id, dt, { falls: Math.max(0, 1 - Math.abs(P.s - fallsS) / 600) });
    audio.music(z.id, true);

    placeCar(truck, P.s, P.d, P.v, P.vd, dt, P.y + Math.sin(G.time * 40) * 0.05 * P.bump);
    // nose follows the ramp, and tips with the jump arc
    const pitch = P.air ? Math.atan2(P.vy, Math.max(P.v, 8)) : Math.atan(fly.at(P.s)?.k || 0);
    truck.rotation.order = 'YXZ'; truck.rotation.x += (-pitch - truck.rotation.x) * Math.min(1, dt * 10);
    truckFlag.userData.update(G.time * (1 + P.v / 30));
    if (P.iceT > 0) truck.rotation.y += Math.sin(G.time * 9) * 0.12;

    cameraTarget(_cp, _cl);
    camPos.lerp(_cp, Math.min(1, dt * 14));
    camLook.lerp(_cl, Math.min(1, dt * 14));
    camera.position.copy(camPos);
    if (P.shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * P.shake, (Math.random() - 0.5) * P.shake, (Math.random() - 0.5) * P.shake));
    camera.lookAt(camLook);
    const fov = 60 + (P.boosting ? 6 : 0) + (P.v / V_BOOST) * 3;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
  } else {
    // menu attract mode: slow orbit around the truck at the start line under the CN Tower
    audio.engine(0, false, false);
    attractT += dt;
    placeCar(truck, P.s, P.d, 0, 0, dt);
    truckFlag.userData.update(G.time);
    for (const r of ents.rivals) placeCar(r.obj, r.s, r.d, 0, 0, dt);
    toWorld(P.s, P.d, _w);
    const a = attractT * 0.15 + 2.2;
    const rad = 14 * Math.max(1, (innerHeight / innerWidth) * 1.4);
    camera.position.set(_w.x + Math.cos(a) * rad, 5 + Math.sin(attractT * 0.3) * 1.2, _w.z + Math.sin(a) * rad);
    camera.lookAt(_w.x, 1.8, _w.z + 4);
    camera.fov = 55; camera.updateProjectionMatrix();
  }

  // light follows the car so shadows stay crisp nearby
  toWorld(P.s, P.d, _w);
  // low golden-hour sun ahead-left of the road, so tree shadows stripe across the asphalt
  const _sf = toWorld(P.s + 45, P.d - 42);
  sun.position.set(_sf.x, 62, _sf.z);
  sun.target.position.set(_w.x, 0, _w.z);
  sun.color.set(SUN_TINT[zoneAt(P.s).id] || '#ffe6c4');
  world.update(dt, P.s, camera);
  hemi.intensity = 0.42 * world.env.light;
  sun.intensity = 3.4 * world.env.light;
  if (Q.post) postMat.uniforms.warm.value = world.env.light;
  render(P.boosting ? 1 : 0);
}

// ---------- Adaptive quality: keep the frame rate smooth on any machine ----------
// Measures the real frame time and steps the render resolution (and shadow refresh) down when the
// GPU can't keep up, then back up when there is headroom.
let frameEma = 1 / 60, adaptT = 0, dprNow = Q.dpr, frameNo = 0;
function adaptQuality(dt) {
  frameEma += (dt - frameEma) * 0.05;
  frameNo++;
  // the sun's shadow map is redrawn every other frame when the frame rate drops
  renderer.shadowMap.autoUpdate = frameEma < 1 / 50 || frameNo % 2 === 0;
  if ((adaptT += dt) < 1.5) return;
  adaptT = 0;
  let next = dprNow;
  if (frameEma > 1 / 48 && dprNow > 0.75) next = Math.max(0.75, dprNow - 0.25);
  else if (frameEma < 1 / 58 && dprNow < Q.dpr) next = Math.min(Q.dpr, dprNow + 0.25);
  if (next !== dprNow) { dprNow = next; renderer.setPixelRatio(dprNow); resize(); }
}

// ---------- Resize ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  setupPost();
  const portrait = isTouch && innerHeight > innerWidth;
  // portrait still plays; the sideways tip only shows on the title screen
  $('rotate').classList.add('hidden'); // portrait plays fine now, so no rotate nag
}
addEventListener('resize', resize);
resize();

// ---------- Boot ----------
resetRace();
snapCamera();
requestAnimationFrame((t) => { last = t; loop(t); });
setTimeout(() => { $('loading').style.opacity = 0; setTimeout(() => $('loading').remove(), 500); }, 300);
syncToggles();

// debugging / testing hook
window.__ddd = { G, P, ents, world, fly, police, startRace, finishRace, Q, camera, truck, sun, renderer };
