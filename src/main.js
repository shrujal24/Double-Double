import './version.js';
import * as THREE from 'three';
import { ZONES, zoneAt, frame, toWorld, sampleRoute, NO_BRIDGE, inScenic, inGentle, hillView, clearAir, ROAD_HALF, START_S, FINISH_S, TOTAL, LANES } from './track.js';
import { World } from './world.js';
import { Entities, inSwarm, SWARMS, DRIVE_THRUS, DT_LEN } from './entities.js';
import { Flyovers, FLY_LEN, H as FLY_H } from './flyover.js';
import { Police } from './police.js';
import { Bikers } from './bikers.js';
import { HomeScreen } from './homescreen.js';
import { SkyBanner } from './plane.js';
import { Radio } from './radio.js';
import { Truck } from './truck.js';
import { ChaseCamera } from './camera.js';
import { Audio } from './audio.js';
import { Leaderboard, tidyName, nameTrouble } from './leaderboard.js';
import { store } from './store.js';
import { PORTAL, QUICK, portal } from './edition.js';
import { night } from './night.js';
import { SCHOOLS, SchoolBoard, school, plain, POINTS_A_DAY } from './schools.js';
import { Purse } from './purse.js';
import { Finale, STOP_S } from './finale.js';
import { NORMAL, DailyBoard, dailyRace, today, nextIn, weekLeft, dayName, span, weekOf } from './daily.js';
import { Friends, COLORS, newCode, linkCode, roomLink } from './friends.js';
import { Recorder, GhostTruck, GhostBoard, ghostId, ghostLink } from './ghost.js';
import { TowerFlags } from './flag.js';
import { xSignIn } from './firebase-config.js';
import { landMaterial } from './land.js';
import { Garage } from './garage.js';
import { PhotoMode } from './photo.js';
import { loadPeople } from './people.js';
import { loadAssets, loadFar, loadEnvironment, whenLoaded, model, CORE, progress, failedCore, retryFailed } from './assets.js';
import { libraryJobs, buildLibrary } from './library.js';
import { JobQueue } from './jobs.js';
import { Instancer, allProtos, tinted, setUploader } from './instancer.js';
import { animTime } from './surface.js';
import { Quality } from './quality.js';
import { setupSettings } from './settings.js';
import { setupVisits } from './visits.js';
import { Post } from './post.js';
import { Profiler } from './profiler.js';

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
const $ = (id) => document.getElementById(id);

// ---------- Renderer / scene ----------
const quality = new Quality(isTouch), Q = quality.q; // Q is updated in place when the graphics mode changes
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the grading pass does tone mapping and sRGB
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;
$('app').appendChild(renderer.domElement);
setUploader((t) => renderer.initTexture(t));
const post = new Post(renderer), prof = new Profiler(renderer), jobs = new JobQueue();

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#cfe6f0', 130, Q.view * 0.95);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 4000);
const hemi = new THREE.HemisphereLight('#dfeaf5', '#7d7466', 1);
const sun = new THREE.DirectionalLight('#fff0d0', 2.2);
sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.09; sun.shadow.radius = 2.5;
scene.add(hemi, sun, sun.target);
const LIGHT = { hemi: 0.18, sun: [7, 4.3], sky: 0.46 }; // fill from above, direct sun (in Toronto, where the street is shaded, and elsewhere), light from the sky picture
let sunK = LIGHT.sun[0];
const SUN_TINT = { niagara: '#ffe9c9', qew: '#ffe6c4', toronto: '#ffdcae', hwy401: '#ffd9a6', montreal: '#ffc583', prairies: '#ffd08f', calgary: '#fff1e2', rockies: '#fff4e8', vancouver: '#e9eef4' };
for (const k in SUN_TINT) SUN_TINT[k] = new THREE.Color(SUN_TINT[k]);

function applyQuality() {
  const d = Q.shadowDist, sc = sun.shadow.camera; sc.left = -d; sc.right = d; sc.top = d; sc.bottom = -d; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix();
  if (sun.shadow.mapSize.x !== Q.shadowSize) { sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  scene.fog.far = Q.view * 0.95;
  resize(); if (world) world.dirty = true;
}
quality.onChange(() => applyQuality());

// ---------- Game objects ----------
let world = null; world = new World(scene, Q, jobs);
const dyn = new Instancer(scene);      // everything that moves
const ents = new Entities(scene, Q);
const fly = new Flyovers(scene, jobs);
const police = new Police(scene);
const audio = new Audio(); portal.onMute((m) => audio.hold(m));
const lb = new Leaderboard();
const home = new HomeScreen(store);
const schools = new SchoolBoard(lb, store), daily = new DailyBoard(lb, store), ghosts = new GhostBoard(lb), purse = new Purse(lb, schools, store);
const rec = new Recorder(), ghost = new GhostTruck(scene), flags = new TowerFlags(scene), finale = new Finale(scene);
const truck = new Truck(), garage = new Garage({ store, truck, purse, schools });
scene.add(truck.root);
const skyBanner = new SkyBanner(scene); jobs.add('jet', 45, function* () { yield; skyBanner.build(); }); // Shrujal Airlines
const bikers = new Bikers(); // the polite motorcycle club, and three racers who dare you

const P = { s: START_S - 8, d: LANES[0], v: 0, vd: 0, y: 0, vy: 0, air: false, len: 5.2, wid: 2.2, boost: 0.6, boosting: false, grip: 1, iceT: 0, hitCooldown: 0, shake: 0, bump: 0 };
const G = { state: 'menu', time: 0, raceTime: 0, countdown: 0, knocks: 0, knockPts: 0, pickupPts: 0, combo: 0, comboT: 0, bestCombo: 0, zone: null, finished: false, finishTime: 0, place: 1, results: null, autoGas: isTouch, race: NORMAL, rival: null, plan: null, flown: [] };

// ---------- Input ----------
const keys = {};
const touch = { left: false, right: false, boost: false, brake: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.code] = true;
  audio.init();
  if (e.code === 'KeyM') { audio.setMuted(!audio.muted); syncToggles(); }
  if (e.code === 'KeyN' && !e.repeat && G.state === 'race') radio.next();
  if (e.code === 'KeyH' && G.state === 'race') audio.horn();
  if (e.code === 'Escape' && !$('settings').classList.contains('hidden')) { $('settings').classList.add('hidden'); return; }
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
function showBanner(main, sub, icon = '🍁', glow = '#ff4d5e') {
  const b = hud.banner; $('bannerMain').textContent = main; $('bannerSub').textContent = sub; $('bannerIcon').textContent = icon; b.style.setProperty('--glow', glow);
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); // from the start again, also when one follows another
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), 3000);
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
  g.strokeStyle = '#5e0715'; g.lineWidth = 12; g.beginPath();
  for (let i = 0; i <= 120; i++) { const [u, v] = mmPt((i / 120) * TOTAL); i ? g.lineTo(u, v) : g.moveTo(u, v); }
  g.stroke();
  g.strokeStyle = '#fff4dc'; g.lineWidth = 6; g.stroke();
  // progress
  g.strokeStyle = '#ffc93c'; g.lineWidth = 6; g.beginPath();
  const n = Math.max(1, Math.round((P.s / TOTAL) * 120));
  for (let i = 0; i <= n; i++) { const [u, v] = mmPt((i / 120) * TOTAL); i ? g.lineTo(u, v) : g.moveTo(u, v); }
  g.stroke();
  g.font = '18px "Lilita One", sans-serif'; g.textAlign = 'center';
  for (const z of ZONES) if (z.city) {
    const [u, v] = mmPt(z.start + 40);
    g.fillStyle = '#ffc93c'; g.beginPath(); g.arc(u, v, 6, 0, 7); g.fill();
    g.fillStyle = '#fff4dc'; g.fillText(z.city.replace('é', 'e').slice(0, 3).toUpperCase(), u, v - 11);
  }
  for (const r of G.race.kind === 'friends' ? friends.ranks(P.s) : []) if (!r.me && r.s) { const [u, v] = mmPt(Math.min(r.s, FINISH_S)); g.fillStyle = COLORS[r.id]; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(u, v, 6, 0, 7); g.fill(); g.stroke(); }
  for (const r of ents.rivals) { const [u, v] = mmPt(r.s); g.fillStyle = r.color; g.beginPath(); g.arc(u, v, 4.5, 0, 7); g.fill(); }
  const [u, v] = mmPt(P.s);
  g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(u, v, 7, 0, 7); g.fill(); g.stroke();
}

// Speedometer
const sp = $('speedo'), spg = sp.getContext('2d');
function drawSpeedo(kmh, boosting) {
  const g = spg, W = sp.width, cx = W / 2, cy = W / 2, R = W / 2 - 8;
  g.clearRect(0, 0, W, W);
  g.fillStyle = '#9e0b23'; g.strokeStyle = '#fff4dc'; g.lineWidth = 6;
  g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, max = 360;
  g.strokeStyle = '#fff4dc'; g.lineWidth = 3; g.font = '16px "Lilita One", sans-serif'; g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k <= max; k += 30) {
    const a = a0 + (a1 - a0) * (k / max);
    const r1 = R - 6, r2 = R - (k % 60 ? 14 : 20);
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    if (k % 60 === 0 && k && k < max) g.fillText(k, cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34));
  }
  const a = a0 + (a1 - a0) * Math.min(1, kmh / max);
  g.strokeStyle = boosting ? '#ffc93c' : '#ffc93c'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); g.stroke();
  g.fillStyle = '#fff4dc'; g.font = `${W * 0.24}px "Lilita One", sans-serif`;
  g.fillText(Math.round(kmh), cx, cy + R * 0.38);
  g.font = `${W * 0.08}px "Lilita One", sans-serif`; g.fillText('KM/H', cx, cy + R * 0.68);
}

// ---------- Race flow ----------
function resetRace() {
  world.reset(0); ents.reset(G.race); world.weatherNow = G.race.twist?.weather || null; G.plan = G.rival?.fly?.length ? G.rival.fly : G.race.kind !== 'normal' ? bridgePlan(G.race) : null; G.flown = []; rec.reset(); ghost.set(G.rival); G.gapT = 0; fly.reset(); police.reset(); bikers.reset(); skyBanner.reset(); G.cones = 0; G.coneT = 0; G.mayor = false;
  G.nextFly = 12; G.flyWarn = null; G.swarmShown = null; G.dtUsed = new Set();
  Object.assign(P, { s: START_S - 8, d: LANES[0], v: 0, vd: 0, y: 0, vy: 0, air: false, boost: 0.6, boosting: false, grip: 1, iceT: 0, hitCooldown: 0, shake: 0, bump: 0 });
  Object.assign(G, { nears: 0, nearAt: -9, slowAt: -99, time: 0, raceTime: 0, knocks: 0, knockPts: 0, pickupPts: 0, combo: 0, comboT: 0, bestCombo: 0, zone: null, finished: false, finishTime: 0, place: 8 });
  if (G.race.twist?.stars) police.start(G.race.twist.stars);
  hud.popups.innerHTML = ''; clearTimeout(G.endT); G.shown = false; document.body.classList.remove('party');
}

// A race is remembered every two seconds, so a page the phone had to restart can offer to carry on.
const SNAP = 'ddd_race';
let snapT = 0;
function saveSnapshot(force) {
  if (!force && (snapT -= 1) > 0) return; snapT = 120;
  if (G.finished || G.race.kind === 'friends' || !['race', 'countdown', 'paused'].includes(G.state)) return; // friends do not wait
  purse.save(G.raceTime);
  try { localStorage.setItem(SNAP, JSON.stringify({ at: Date.now(), s: P.s, boost: P.boost, day: G.race.day, coins: purse.coins, G: { raceTime: G.raceTime, knocks: G.knocks, knockPts: G.knockPts, pickupPts: G.pickupPts, bestCombo: G.bestCombo } })); } catch { /* private mode */ }
}
function clearSnapshot() { try { localStorage.removeItem(SNAP); } catch { /* private mode */ } $('continueBtn').classList.add('hidden'); }
function readSnapshot() {
  try { const o = JSON.parse(localStorage.getItem(SNAP)); return o && Date.now() - o.at < 15 * 60e3 && o.G.raceTime > 5 && o.s < FINISH_S - 200 ? o : null; } catch { return null; }
}
function continueRace() {
  if (!booted) { whenPrepared(continueRace); return; }
  const o = readSnapshot(); begin(o?.day ? dailyRace(o.day) : NORMAL); if (!o) return;
  rec.off = true; // half a race makes no ghost
  purse.start(o.coins || 0); Object.assign(G, o.G); P.s = Math.max(START_S - 8, o.s - 20); P.boost = o.boost; G.nextFly = G.raceTime + 15; skyBanner.reset(P.s); bikers.reset(P.s);
  world.request(P.s); snapCamera();
}

// Where the home page opens before the road is ready (QUICK), a race asked for early starts by itself as soon as it can.
let wanted = null;
function whenPrepared(go) { wanted = go; audio.init(); $('loading').classList.remove('away'); }
// race: a normal race or the Daily Drive; rival: a friend's ghost
function begin(race = NORMAL, rival = null) { if (!booted) { whenPrepared(() => begin(race, rival)); return; } G.race = race; G.rival = rival; startRace(); }
function startRace() {
  leaveRace(); clearSnapshot(); purse.start();
  audio.init();
  if (fsOK) goFull(); // a race fills the screen; phones are also locked sideways
  setTimeout(resize, 400);
  resetRace();
  showScreen(null);
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  hud.hint.style.opacity = 1;
  G.state = 'countdown'; G.countdown = 3.6; radio.setHome(false); radio.setActive(true); schools.watch(true);
  $('ghostChip').classList.toggle('hidden', !G.rival); if (G.rival) $('ghostChip').textContent = `👻 ${G.rival.name}`;
  if (G.race.twist) setTimeout(() => { if (G.state === 'countdown') showBanner(G.race.twist.name, G.rival ? `Racing ${G.rival.name}'s ghost` : daily.done(G.race.day) ? 'Practice: today is already counted' : 'Daily Drive · this race counts'); }, 60);
  snapCamera();
}

function quietLoops() { audio.fx.quiet(); audio.engine(0, false, false); audio.sirenLoop(0, 0); }
function pause() { if (G.state !== 'race' && G.state !== 'countdown') return; quietLoops(); G.prevState = G.state; G.state = 'paused'; syncToggles(); showScreen('pause'); }
function resume() { if (G.state !== 'paused') return; G.state = G.prevState || 'race'; showScreen(null); last = performance.now(); acc = 0; }
// a race that is left before Vancouver still gives its coins
function leaveRace() { const r = purse.end(false, G.raceTime); if (r) garage.add(r.coins); if (r) purse.flush().catch((e) => console.warn('points', e)); }
function toMenu() {
  leaveRace(); clearSnapshot(); friends.leave(); document.body.classList.remove('friends');
  G.race = NORMAL; G.rival = null; schools.watch(false); quietLoops(); G.state = 'menu'; showScreen('title'); leaveFull();
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('countdown').classList.add('hidden');
  resetRace(); snapCamera();
}
addEventListener('blur', () => { if (friends.racing) for (const k in keys) keys[k] = false; else pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveSnapshot(true); pause(); radio.setActive(false); } });
addEventListener('pagehide', () => saveSnapshot(true));
portal.onSleep(() => { saveSnapshot(true); pause(); asleep = true; radio.setActive(false); audio.ctx?.suspend(); },
  () => { asleep = false; last = performance.now(); acc = 0; audio.ctx?.resume(); radio.setActive(G.state !== 'paused'); requestAnimationFrame(loop); });

function computeScore() {
  const timeBonus = Math.max(0, Math.round((330 - G.finishTime) * 120));
  const placeBonus = [6000, 4000, 3000, 2200, 1500, 1000, 600, 300][G.place - 1] || 0;
  const total = G.knockPts + G.pickupPts + timeBonus + placeBonus;
  return { timeBonus, placeBonus, total };
}

function finishRace() {
  clearSnapshot();
  document.body.classList.add('party'); portal.happy(); if (G.race.kind === 'friends') friends.done(); G.finished = true; G.finishTime = G.raceTime; G.purse = purse.end(true, G.finishTime); G.paint = G.purse && garage.add(G.purse.coins + G.purse.bonus); police.reset(); $('ghostChip').classList.add('hidden');
  G.place = 1 + ents.rivals.filter((r) => r.done && r.finishTime < G.finishTime).length;
  audio.oCanada(); for (const t of [0, 3600, 7400]) setTimeout(() => { if (G.finished) audio.fx.play('cheer', { vol: t ? 0.26 : 0.4 }); }, t);
  finale.start(); G.brake = Math.max(8, P.v * P.v / 2 / Math.max(20, STOP_S - P.s)); G.shown = false; ents.list = ents.list.filter((e) => e.s < P.s - 6);
  showBanner('YOU MADE IT!', `Vancouver in ${fmt(G.finishTime)}`, '🏁', '#ffc93c');
  G.endT = setTimeout(endParty, 6500);
}
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'); }

// the results come after a moment with the crowd; a tap or a key brings them sooner
function endParty() { clearTimeout(G.endT); if (!G.finished || G.shown || G.state !== 'race') return; G.shown = true; showResults(); if (G.paint) { showBanner('NEW PAINT!', `${G.paint} is in the garage`, '🎨', '#2ec4b6'); G.paint = null; } }
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (G.finished && finale.t > 2) endParty(); });
let lastRun = null;
function showResults() {
  G.state = 'results'; schools.watch(false); leaveFull();
  const sc = computeScore();
  lastRun = { score: sc.total, time: G.finishTime, place: G.place, knocks: G.knocks, combo: G.bestCombo, day: G.race.day, twist: G.race.twist, fly: [...G.flown], path: rec.usable ? rec.encode() : null, rival: G.rival, points: G.purse };
  $('resPlace').textContent = fmt(G.finishTime);
  $('resTime').textContent = fmt(G.finishTime);
  $('resKnocks').textContent = G.knocks;
  $('resCombo').textContent = G.bestCombo + 'x';
  $('resBreakdown').innerHTML = [
    ['Combo points', G.knockPts], ['Pick-ups', G.pickupPts], ['Time bonus', sc.timeBonus], ['Finish bonus', sc.placeBonus],
  ].map(([a, b]) => `<div><span>${a}</span><b>${b.toLocaleString()}</b></div>`).join('');
  $('resScore').textContent = sc.total.toLocaleString();
  $('resTitle').textContent = lastRun.rival ? (lastRun.time < lastRun.rival.time ? `You beat ${lastRun.rival.name}!` : `${lastRun.rival.name} wins this one`) : lastRun.twist ? `${lastRun.twist.icon} ${lastRun.twist.name}` : 'You made it to Vancouver, eh!';
  $('dailyBox').textContent = ''; renderGhostBox(); renderFriendBox();
  renderSaveBox();
  showScreen('results'); if (!PORTAL) home.ask(() => G.state === 'results' && !$('results').classList.contains('hidden'));
  $('touch').classList.add('hidden');
  if (lastRun.day && daily.done(lastRun.day)) lastRun.practice = true;
  saveRun();
}

let saved = false;
async function saveRun() {
  if (!lastRun || saved) return;
  saved = true;
  if (lastRun.day) { await saveDaily(); await countForSchool(); return; } // a Daily Drive has a board of its own
  try {
    const res = await lb.submit(lastRun, schools.mine?.id || '');
    portal.best(Math.max(...lb.localList().map((r) => r.score)));
    const box = $('saveBox');
    if (res.guest) box.innerHTML = `<div>${res.saved === 'online' ? `✅ You are on the leaderboard as <b>${esc(res.guest)}</b>!` : `${esc(res.guest)}, your best is still ${res.best.toLocaleString()}. Keep going!`}</div><div>Sign in to keep your score on every device:</div><div class="row">${SIGN_IN}</div>`;
    else if (res.saved === 'online') box.innerHTML = '✅ Score saved to the online leaderboard!';
    else if (res.saved === 'kept-best') box.innerHTML = `Your best is still ${res.best.toLocaleString()}. Keep going!`;
    else if (!lb.online) box.innerHTML = 'Saved on this device.';
    else renderSaveBox(true);
  } catch (e) { saved = false; $('saveBox').textContent = 'Could not save: ' + e.message; }
  await countForSchool();
}
// ---------- Daily Drive ----------
async function saveDaily() {
  const run = lastRun, box = $('dailyBox'), next = `Next race in ${span(nextIn())}.`; $('saveBox').textContent = '';
  if (run.day < today() - 1) { box.innerHTML = 'That was an older Daily Drive, so it is just for fun.'; return; }
  if (run.practice) { box.innerHTML = `Practice run: your first finish today is the one that counts. ${next}`; return; }
  box.textContent = 'Saving today\'s race…';
  try {
    const r = await daily.add(run, schools.mine?.id || ''), fire = `<b>🔥 ${r.streak} day${r.streak === 1 ? '' : 's'}</b> in a row`; Object.assign(run, { streak: r.streak, rank: r.rank });
    if (r.why === 'again') { run.practice = !run.saved; box.innerHTML = `${run.saved ? '' : 'Practice run: your first finish today is the one that counts. '}${r.rank ? `You are <b>#${r.rank}</b> today. ` : ''}${next}`; }
    else if (r.why === 'guest') box.innerHTML = `${fire}. ${lb.online ? `Sign in to put today's race on the board:<div class="row">${SIGN_IN}</div>` : next}`;
    else { run.saved = true; box.innerHTML = `${r.rank ? `You are <b>#${r.rank}</b> in Canada today. ` : 'Today\'s race is on the board. '}${fire}. ${next}`; }
  } catch (e) { saved = false; console.warn('daily', e); box.textContent = 'Could not save today\'s race just now.'; }
}
const dailyLabel = () => { const r = dailyRace(today()), n = daily.streak(), done = daily.done(); $('dailyBtn').innerHTML = `<span class="ic">${r.twist.icon}</span><span class="tx"><b>Daily Drive</b><small>${done ? `Done! Next in ${span(nextIn())}` : esc(r.twist.name)}</small></span>${n ? `<span class="fire" title="Days in a row">🔥${n}</span>` : ''}`; $('dailyBtn').title = r.twist.about; };
daily.onChange(dailyLabel); setInterval(() => { if (G.state === 'menu') { dailyLabel(); renderCrown(); } }, 30000);
// the very first race starts with a name, for players who don't sign in, and with choosing a school
const first = (go) => { const race = () => (PORTAL || schools.asked ? go() : askSchool(go)); if (!PORTAL && lb.asksName) askName(race); else race(); };
$('dailyBtn').onclick = () => first(() => begin(dailyRace(today())));

// ---------- Beat my ghost ----------
let challenge = null; // the ghost behind the link this page was opened with
async function openChallenge() {
  const id = ghostId(); if (!id) return; const box = $('challenge');
  try {
    const g = await ghosts.load(id); if (!g || g.old) { box.innerHTML = g ? `<span>${esc(g.name)}'s challenge is from an older road. Race and send a new one!</span>` : '<span>That challenge is gone. Race and send your own!</span>'; box.classList.remove('hidden'); return; }
    challenge = g; const s = school(g.school), tw = g.day ? dailyRace(g.day).twist : null;
    box.innerHTML = `<span><b>${esc(g.name)}</b> ${s ? tag(s) : ''} challenges you!<small>${fmt(g.time)}${tw ? ` · ${tw.icon} ${tw.name}` : ''}</small></span><button class="btn primary" id="ghostGo">👻 Race the ghost</button>`; box.classList.remove('hidden');
    $('ghostGo').onclick = () => first(() => begin(g.day ? dailyRace(g.day) : NORMAL, g));
  } catch (e) { console.warn('ghost', e); }
}
function renderGhostBox() {
  const run = lastRun, box = $('ghostBox'); if (!run) return; let top = '';
  if (run.rival) { const by = Math.abs(run.rival.time - run.time).toFixed(2); top = `<p>${run.time < run.rival.time ? `You were <b>${by} s faster</b> than ${esc(run.rival.name)}.` : `You were <b>${by} s behind</b> ${esc(run.rival.name)}.`}</p>`; }
  if (!run.path || !lb.online) { box.innerHTML = top; return; }
  if (run.link) box.innerHTML = `${top}<p>Your friend opens this link and races your truck:</p><input id="ghostUrl" readonly value="${esc(run.link)}" aria-label="Challenge link"><div class="row"><button class="btn primary sm" id="ghostSend">${navigator.share ? 'Send it' : 'Copy link'}</button></div>`;
  else box.innerHTML = `${top}<button class="btn dark sm" id="ghostMake">👻 ${run.rival ? `Send ${esc(run.rival.name)} your ghost` : 'Challenge a friend'}</button>${run.wantsLink && !lb.user ? `<p>Sign in first, so your friend sees your name:</p><div class="row">${SIGN_IN}</div>` : ''}`;
  if ($('ghostMake')) $('ghostMake').onclick = makeLink;
  if ($('ghostSend')) $('ghostSend').onclick = async () => {
    const text = `👻 I drove Toronto → Vancouver in ${fmt(run.time)}. Race my ghost in Double Double:`;
    try { if (navigator.share) await navigator.share({ text, url: run.link }); else { await navigator.clipboard.writeText(`${text} ${run.link}`); $('ghostSend').textContent = 'Copied!'; } } catch { $('ghostUrl')?.select(); }
  };
}
async function makeLink() {
  const run = lastRun; run.wantsLink = true; if (!lb.user) { renderGhostBox(); return; } if (run.linking) return; run.linking = true; const b = $('ghostMake'); if (b) b.textContent = 'Making your link…';
  try { run.link = ghostLink(await ghosts.save(run, run.path, schools.mine?.id || '')); renderGhostBox(); } catch (e) { console.warn('ghost link', e); renderGhostBox(); if ($('ghostMake')) $('ghostMake').textContent = 'Could not make the link. Try again'; }
  run.linking = false;
}
// how far ahead of the ghost you are, in seconds
function ghostHud(dt) {
  if (!G.rival || G.finished || (G.gapT -= dt) > 0) return; G.gapT = 0.25; if (G.state !== 'race') return; const gap = G.raceTime - G.rival.timeAt(P.s);
  put('ghost', `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)} s`, (v) => { const e = $('ghostChip'); e.textContent = `👻 ${G.rival.name} ${v}`; }); put('ghostUp', gap <= 0, (v) => $('ghostChip').classList.toggle('ahead', v));
}

// ---------- Race together ----------
const FRIENDS = { ...NORMAL, kind: 'friends' };
const friends = new Friends(scene, { change: renderRoom, note: (t, good) => popup(t, good ? 'good' : 'bad'), go: startTogether }, (o) => renderer.compileAsync(o, camera, scene).then(() => firstDraw(o)).catch(() => {}));
friends.clean = (n, id) => { const t = tidyName(n); return t && (t.length > 20 ? t.split(' ').every((w) => w.length < 2 || !nameTrouble(w.slice(0, 20))) : !nameTrouble(t) || /^Guest \d+$/.test(t)) ? t.slice(0, 24) : `Player ${id + 1}`; };
let roomFor = null; // the room behind the link this page was opened with, until its button is pressed
function showRoom() { roomFor = linkCode(); renderRoom(); $('room').classList.remove('hidden'); }
const myName = () => lb.user?.name || lb.guestLabel || '';
function joinRoom(code) { const go = () => { audio.init(); roomFor = null; friends.join(code, { name: myName(), school: schools.mine?.id || '' }); openRoom(); }; if (lb.asksName) askName(go, 'Next'); else go(); }
function openRoom() { renderRoom(); $('room').classList.remove('hidden'); }
function closeRoom() { roomFor = null; $('room').classList.add('hidden'); if (G.state === 'menu') friends.leave(); else toMenu(); }
$('friendsBtn').onclick = () => joinRoom(newCode());
$('roomClose').onclick = closeRoom; $('roomJoin').onclick = () => { if (roomFor) joinRoom(roomFor); else if (friends.code) { const c = friends.code; friends.leave(); joinRoom(c); } };
$('roomGo').onclick = () => friends.start();
$('roomShare').onclick = async () => {
  const url = roomLink(friends.code), text = 'Race me across Canada in Double Double! 🍁';
  try { if (isTouch && navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(url); $('roomShare').textContent = 'Copied!'; setTimeout(() => { $('roomShare').textContent = shareWord; }, 1800); } } catch { $('roomUrl').select(); }
};
const shareWord = isTouch && navigator.share ? 'Send the link' : 'Copy the link'; $('roomShare').textContent = shareWord;
const TROUBLE = { full: 'This race is full: four trucks are in it already.', elsewhere: 'You opened this race in another window.', idle: 'This race was closed because nothing happened for a while.', lost: 'The connection was lost. Check your internet and try again.' };
function renderRoom() {
  const s = friends.state, bad = TROUBLE[s], invited = !!roomFor, inside = s === 'in' || s === 'again', seats = friends.seats.filter((x) => x.on), r = friends.room;
  $('roomNote').textContent = invited ? 'A friend wants to race you from Toronto to Vancouver!' : bad || (s === 'again' ? 'Connecting again…' : !inside || !r ? 'Opening the race…' : seats.length < 2 ? 'Send this link to your friends. Up to 4 can race.' : r.racing ? 'A race is on. You are in the next one.' : friends.host ? 'Start when everybody is here.' : `${friends.nameOf(friends.seats.find((x) => x.id === r.host) || { name: '', id: 0 })} starts the race.`);
  $('roomLink').classList.toggle('hidden', invited || !inside); if (inside) $('roomUrl').value = roomLink(friends.code);
  $('roomList').innerHTML = invited || !inside ? '' : [0, 1, 2, 3].map((i) => { const x = seats[i]; return x ? `<li><i style="background:${COLORS[x.id]}"></i><b>${esc(friends.nameOf(x))}</b>${school(x.school) ? tag(school(x.school)) : ''}<small>${[x.id === friends.me && 'you', x.id === r.host && 'starts the race', r.racing && x.race === r.race && !x.done && !x.out && 'racing'].filter(Boolean).join(' · ')}</small></li>` : '<li class="free"><i></i>Free seat</li>'; }).join('');
  $('roomJoin').classList.toggle('hidden', !invited && !bad); $('roomJoin').textContent = invited ? 'Join the race' : 'Try again';
  $('roomGo').classList.toggle('hidden', invited || !inside || !friends.host); $('roomGo').disabled = seats.length < 2 || !!r?.racing || s !== 'in'; $('roomGo').textContent = seats.length > 1 ? `Start with ${seats.length}` : 'Waiting for a friend';
  if (G.state === 'results' && G.race.kind === 'friends') renderFriendBox();
}
// everybody's countdown ends at the same moment; `at` is on the room's clock
function startTogether(at) {
  for (const id of ['room', 'nameBox', 'school', 'profile']) $(id).classList.add('hidden'); afterName = null; afterSchool = null; garage.open = false;
  document.body.classList.add('friends'); G.race = FRIENDS; G.rival = null; startRace(); const left = () => (at - friends.now()) / 1000; G.countdown = Math.max(0.7, left()); G.goAt = at; $('ghostChip').classList.remove('hidden'); $('ghostChip').textContent = '🏁'; shown.friends = null;
}
const nth = (i) => ['1st', '2nd', '3rd', '4th'][i];
function friendHud(dt) {
  if (G.race.kind !== 'friends') return;
  if (G.state === 'countdown') { const left = (G.goAt - friends.now()) / 1000; if (Math.abs(left - G.countdown) > 0.12) G.countdown = Math.max(0.02, left); return; }
  if (G.finished || (G.gapT -= dt) > 0) return; G.gapT = 0.25; const all = friends.ranks(P.s), i = all.findIndex((x) => x.me); if (i < 0) return; const o = all[i ? i - 1 : 1], by = o ? Math.round(Math.abs(o.s - P.s) / 5) * 5 : 0;
  put('friends', `${nth(i)}${!o ? '' : o.done ? ` · ${o.name} is done` : o.out ? '' : ` ${i ? '▲' : '▼'} ${o.name.slice(0, 12)} ${by} m`}`, (v) => { $('ghostChip').textContent = v; }); put('ghostUp', i === 0, (v) => $('ghostChip').classList.toggle('ahead', v));
}
function renderFriendBox() {
  const on = G.race.kind === 'friends', box = $('friendBox'); $('againBtn').textContent = on ? 'Race them again' : 'Race again'; if (!on) { box.innerHTML = ''; return; }
  const all = friends.ranks(P.s), i = all.findIndex((x) => x.me), left = all.filter((x) => !x.done && !x.out).length; if (i < 0) return;
  $('resTitle').textContent = all[i].done ? (i ? `You came ${nth(i)}!` : 'You won the race!') : 'You made it to Vancouver!';
  box.innerHTML = `<ol>${all.map((x, k) => `<li class="${x.me ? 'me' : ''}"><b>${x.done ? k + 1 : '…'}</b><i style="background:${COLORS[x.id]}"></i><span>${esc(x.name)}</span><small>${x.done ? fmt(x.done / 1000) : x.out ? 'left the race' : 'on the road'}</small></li>`).join('')}</ol>${left ? '<p>The others are still driving…</p>' : ''}`;
}

// ---------- Campus Wars: this week's season ----------
function renderCrown() {
  const c = schools.champion, box = $('crown'); if (!c) { box.innerHTML = ''; return; }
  box.innerHTML = `🚩 ${tag(c.school)} <span>${c.won ? 'won last week and flies its flag on the CN Tower' : `leads this week and holds the CN Tower. ${span(weekLeft())} left`}</span>`;
}
schools.onChange(() => { const c = schools.champion; flags.show(c?.school || null, c ? (c.won ? 'CAMPUS WARS CHAMPION' : 'LEADS THIS WEEK') : ''); renderCrown(); });
lb.ready.then(() => schools.crown()).catch((e) => console.warn('season', e));

// ---------- A guest's name ----------
let afterName = null;
function askName(then = null, word = 'Race') {
  afterName = then; $('nameIn').value = lb.name; $('nameNote').textContent = ''; $('nameGo').textContent = then ? word : 'Save'; $('nameSkip').textContent = then ? 'Skip' : 'Cancel';
  $('nameSignin').innerHTML = SIGN_IN; $('nameBox').classList.remove('hidden'); if (!document.body.classList.contains('touch')) $('nameIn').select();
}
function takeName(name) {
  const then = afterName; afterName = null; $('nameIn').blur(); $('nameBox').classList.add('hidden');
  lb.setName(name).catch((e) => console.warn('name', e)).then(() => { renderTitleSignin(lb.user); if (!$('leaderboard').classList.contains('hidden')) openLeaderboard(); });
  renderTitleSignin(lb.user); then?.();
}
$('nameForm').onsubmit = (e) => { e.preventDefault(); const n = tidyName($('nameIn').value), why = n ? nameTrouble(n) : ''; $('nameNote').textContent = why; if (!why) takeName(n); };
$('nameSkip').onclick = () => { if (afterName) takeName(''); else $('nameBox').classList.add('hidden'); };
$('nameIn').onkeydown = (e) => e.stopPropagation(); $('nameIn').oninput = () => { $('nameNote').textContent = ''; };
document.addEventListener('click', (e) => { if (e.target.closest('[data-rename]')) askName(); });

// ---------- University or college ----------
const tag = (s) => `<span class="uni" style="background:${s.bg};color:${s.fg}">${esc(s.short)}</span>`;
let afterSchool = null;
function askSchool(then = null) {
  afterSchool = then; $('schoolFind').value = ''; $('schoolNone').textContent = schools.mine ? 'Race for no school' : "I'm not in school"; listSchools(); $('school').classList.remove('hidden');
  if (!document.body.classList.contains('touch')) $('schoolFind').focus();
}
function listSchools() {
  const q = plain($('schoolFind').value.trim()).split(/\s+/).filter(Boolean), rows = SCHOOLS.filter((s) => q.every((w) => s.find.includes(w))); let province = '';
  $('schoolList').innerHTML = rows.map((s) => { const head = s.province !== province ? `<li class="pv">${esc(province = s.province)}</li>` : ''; return `${head}<li><button data-school="${s.id}" class="${s === schools.mine ? 'on' : ''}"><i style="background:${s.bg}"></i>${esc(s.name)}</button></li>`; }).join('') || '<li class="empty">No school with that name. Try a shorter word.</li>';
  $('schoolList').scrollTop = 0;
}
async function chooseSchool(id) {
  $('school').classList.add('hidden'); const then = afterSchool; afterSchool = null; const saving = schools.choose(id); then?.();
  try { await saving; } catch (e) { console.warn('school not saved online', e); }
  if (G.state === 'results') countForSchool();
}
$('schoolFind').oninput = listSchools; $('schoolNone').onclick = () => chooseSchool('');
$('schoolFind').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('schoolList').querySelector('[data-school]')?.click(); };
$('schoolList').onclick = (e) => { const b = e.target.closest('[data-school]'); if (b) chooseSchool(b.dataset.school); };
$('schoolBtn').onclick = () => askSchool(); $('school').onclick = (e) => { if (e.target.id === 'school' && schools.asked) { afterSchool = null; $('school').classList.add('hidden'); } };
document.addEventListener('click', (e) => { if (e.target.closest('[data-pickschool]')) askSchool(); });
// what the race was worth: maple coins and the finish bonus, for the player and for the school
async function countForSchool() {
  const box = $('schoolBox'), run = lastRun, p = run?.points; if (!p) { box.textContent = ''; return; }
  const n = p.coins + p.bonus, to = () => (schools.mine ? `${tag(schools.mine)} ` : ''), sum = `<b>+${n} points</b> <small>🍁 ${p.coins} coins + ${p.bonus} for the finish</small>`, pick = schools.mine ? '' : '<div class="row"><button class="btn dark sm" data-pickschool>🎓 Pick a school to give your points to</button></div>';
  if (run.counted) { box.innerHTML = `${to()}${sum}${pick}`; return; }
  if (!lb.online) { box.innerHTML = sum; return; }
  if (!lb.user) { box.innerHTML = `${to()}${sum}<p>Saved on this device. Sign in and they count${schools.mine ? ' for your school' : ' in your profile'}.</p>${run.day ? '' : pick}`; return; }
  box.innerHTML = `${to()}${sum}<p>Saving…</p>`; run.counted = true;
  try {
    const r = await purse.flush(p.id); if (lastRun !== run) return;
    box.innerHTML = r.why === 'limit' ? `${to()}You already earned ${POINTS_A_DAY.toLocaleString()} points today. Come back tomorrow!`
      : `${to()}${sum}<p>${r.rank ? `Now <b>#${r.rank}</b> this week${r.ahead ? `, ${r.ahead.by.toLocaleString()} behind ${tag(r.ahead.school)}` : ''}. ` : ''}${purse.profile ? `You have <b>${purse.profile.points.toLocaleString()}</b> points in all.` : ''}</p>${pick}`;
  } catch (e) { run.counted = false; console.warn('points', e); if (lastRun === run) box.innerHTML = `${to()}${sum}<p>They are safe on this device and will be added the next time you play.</p>`; }
}
// ---------- My profile ----------
function renderProfile() {
  const u = lb.user, b = $('profileBtn'), w = purse.waiting, pts = purse.profile?.points; b.classList.toggle('hidden', !lb.online || (!u && !w));
  b.innerHTML = u ? `<i>👤 </i><span>${esc(u.name.split(' ')[0])}${pts === undefined ? '' : ` · <b>${(pts + w).toLocaleString()} 🍁</b>`}</span>` : `<span><b>${w.toLocaleString()} 🍁</b> waiting for you</span>`;
  const m = daily.mine(), best = lb.localList()[0], row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  $('profileBody').innerHTML = `${u ? `<div class="who">${lb.photo(u) ? `<img src="${esc(lb.photo(u))}" alt="" referrerpolicy="no-referrer">` : ''}<b>${esc(u.name)}</b>${schools.mine ? tag(schools.mine) : ''}</div>` : `<p>Sign in to keep your points and give them to your school.</p><div class="row">${SIGN_IN}</div>`}
    <div class="breakdown">${row('🍁 Points', (pts || 0).toLocaleString())}${w ? row(u ? 'Being saved' : 'Waiting on this device', `+${w.toLocaleString()}`) : ''}${u ? row('Races finished', (purse.profile?.races || 0).toLocaleString()) : ''}${row('🔥 Daily Drive streak', `${daily.streak()} (best ${m.best || 0})`)}${best ? row('Best score on this device', best.score.toLocaleString()) : ''}</div>`;
}
$('profileBtn').onclick = () => { renderProfile(); $('profile').classList.remove('hidden'); purse.load().catch((e) => console.warn('profile', e)); };
addEventListener('online', () => purse.flush().catch(() => {}));
document.addEventListener('visibilitychange', () => schools.watch(!document.hidden && ['race', 'countdown', 'paused'].includes(G.state)));
schools.onChange(() => {
  const s = schools.mine, b = $('schoolBtn'); finale.setSchool(s); b.innerHTML = s ? `🎓 <span>Racing for <b>${esc(s.short)}</b></span>` : '🎓 <span>Pick your university</span>'; b.style.background = s ? s.bg : ''; b.style.color = s ? s.fg : '';
  $('uniTop').innerHTML = (schools.top.length ? '<li class="hd">THIS WEEK</li>' : '') + schools.top.map((r, i) => `<li style="background:${r.school.bg};color:${r.school.fg}"><b>${i + 1}</b><span>${esc(r.school.short)}</span><small>${(+r.points || 0).toLocaleString()}</small></li>`).join('');
});
const G_ICON = '<svg class="gi" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.900 47 24.500z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
const SIGN_IN = `<button class="btn google sm" data-signin="google">${G_ICON}Continue with Google</button>` + (xSignIn ? '<button class="btn x sm" data-signin="twitter">𝕏&nbsp; Continue with X</button>' : '');
// the home page offers sign-in before the first race
function renderTitleSignin(u) {
  $('titleSignin').innerHTML = u ? `<div class="me">${u.photo ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="av">${esc((u.name || '?')[0])}</span>`}<span>Racing as<b>${esc(u.name)}</b></span><button class="lnk" id="titleOut">Sign out</button></div>`
    : `<p>${lb.guestLabel ? `Racing as <b>${esc(lb.guestLabel)}</b> <button class="lnk" data-rename>Change</button>` : 'Sign in to save your name'}</p>${SIGN_IN}`;
  $('titleSignin').className = `signin${u ? ' in' : lb.guestLabel ? ' named' : ''}`;
  if (u) $('titleOut').onclick = () => lb.signOut();
}
function renderSaveBox(offline = false) {
  const box = $('saveBox');
  saved = false;
  if (!lb.online) { box.textContent = 'Saving on this device…'; return; }
  if (lb.user) { box.textContent = `Saving as ${lb.user.name}…`; return; }
  if (!offline) { box.textContent = 'Saving your score…'; return; }
  box.innerHTML = '<div><b>Sign in to put this score on the online leaderboard:</b></div><div class="row">' + SIGN_IN + '</div>';
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-signin]');
  if (!b) return;
  try { await lb.signIn(b.dataset.signin); if (G.state === 'results') { if (lastRun?.wantsLink && !lastRun.link) makeLink(); if (!saved || !lastRun?.saved) { saved = false; await saveRun(); } } if (!$('leaderboard').classList.contains('hidden')) openLeaderboard(); }
  catch (err) { alertBox(err.message || String(err)); }
});
function alertBox(msg) { popup(msg.slice(0, 80), 'bad'); console.warn(msg); }

// ---------- Leaderboard UI ----------
let lbTab = 'drivers', lbSpan = 'week';
$('lbSpan').onclick = (e) => { if (e.target.value) { lbSpan = e.target.value; openLeaderboard(); } };
$('lbTabs').onclick = (e) => { if (e.target.value) { lbTab = e.target.value; openLeaderboard(); } };
async function openLeaderboard() {
  if ($('leaderboard').classList.contains('hidden')) showScreen('leaderboard', true);
  const tab = lbTab, when = lbSpan, stale = () => tab !== lbTab || when !== lbSpan; $('lbSpan').classList.toggle('hidden', tab !== 'schools'); for (const b of $('lbSpan').children) b.setAttribute('aria-pressed', b.value === when); for (const b of $('lbTabs').children) b.setAttribute('aria-pressed', b.value === tab);
  const list = $('lbList'); list.innerHTML = '<li>Loading…</li>';
  const auth = $('lbAuth');
  if (!lb.online) auth.innerHTML = '';
  else if (lb.user) auth.innerHTML = `<span>Signed in as <b>${esc(lb.user.name)}</b></span><button class="btn ghost sm" id="signOutBtn">Sign out</button>`;
  else auth.innerHTML = `<span>${lb.guestLabel ? `You race as <b>${esc(lb.guestLabel)}</b> <button class="lnk" data-rename>Change</button>` : 'Sign in to race under your own name:'}</span>${SIGN_IN}`;
  const so = $('signOutBtn'); if (so) so.onclick = async () => { await lb.signOut(); openLeaderboard(); };
  $('lbNote').textContent = lb.online ? (tab === 'schools' ? (when === 'week' ? `Campus Wars: ${span(weekLeft())} left. The winner flies its flag on the CN Tower all next week.` : 'Every finished race gives your school 10 to 100 points. Faster is more.') : tab === 'daily' ? `${dailyRace(today()).twist.icon} ${dailyRace(today()).twist.name}. Everyone gets one counted race. New race in ${span(nextIn())}.` : 'Top 50 drivers across Canada.') : 'The online leaderboard is not set up yet. These are your scores on this device.';
  try {
    if (tab === 'schools') {
      const rows = await schools.list(50, when === 'week' ? weekOf() : undefined); if (stale()) return;
      list.innerHTML = rows.map((r, i) => `<li class="${r.school === schools.mine ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="av" style="background:${r.school.bg};color:${r.school.fg}">${esc(r.school.short[0])}</span><span class="nm">${esc(r.school.name)}<small>${esc(r.school.province)} · ${(+r.races || 0).toLocaleString()} race${r.races === 1 ? '' : 's'}</small></span><span class="sc">${(+r.points || 0).toLocaleString()}</span></li>`).join('') || '<li class="empty">No school has points yet. Finish a race and put yours first!</li>';
      return;
    }
    const rows = tab === 'daily' ? await daily.list() : (await lb.top50()).rows; if (stale()) return;
    if (!rows.length) { list.innerHTML = `<li class="empty">${tab === 'daily' ? 'Nobody has finished today\'s race yet. Be the first!' : 'No scores yet. Be the first!'}</li>`; return; }
    list.innerHTML = rows.map((r, i) => {
      const me = r.id === (lb.user ? lb.user.uid : lb.guest?.uid);
      const av = r.photo ? `<img src="${esc(r.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="av">${esc((r.name || '?')[0])}</span>`;
      return `<li class="${me ? 'me' : ''}"><span class="rk">${i + 1}</span>${av}<span class="nm">${esc(r.name || 'Anonymous')} ${school(r.school) ? tag(school(r.school)) : ''}<small>${r.provider === 'guest' ? 'guest · ' : ''}${fmt(r.time || 0)} · ${tab === 'daily' ? `🔥 ${+r.streak || 1} in a row` : `${r.knocks || 0} knockdowns`}</small></span><span class="sc">${(r.score || 0).toLocaleString()}</span></li>`;
    }).join('');
  } catch (e) { list.innerHTML = `<li>Could not load the leaderboard (${esc(e.message)})</li>`; }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
lb.onUser((u) => { if (u && !$('nameBox').classList.contains('hidden')) { afterName = null; $('nameBox').classList.add('hidden'); } $('whoami').textContent = u ? `Signed in as ${u.name}` : ''; renderTitleSignin(u); dailyLabel(); if (u) daily.load().catch((e) => console.warn('streak', e)); if (u) schools.load().then((ask) => { if (ask && G.state !== 'race') askSchool(); }).catch((e) => console.warn('school', e)).then(() => purse.flush()).catch((e) => console.warn('points', e)).then(() => purse.load()).catch(() => {}); });
lb.onUser(() => { purse.profile = null; renderProfile(); }); purse.onChange(renderProfile); daily.onChange(renderProfile);

// ---------- Screens ----------
const screens = ['title', 'how', 'pause', 'results', 'leaderboard', 'settings', 'garage'];
let overlayReturn = null;
function showScreen(id, overlay = false) {
  if (overlay) { overlayReturn = screens.find((s) => !$(s).classList.contains('hidden')) || null; }
  for (const s of screens) $(s).classList.toggle('hidden', s !== id && !(overlay && s === overlayReturn));
  if (id) $(id).classList.remove('hidden');
}
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  b.closest('.screen').classList.add('hidden');
}));
$('startBtn').onclick = () => first(() => begin());
$('continueBtn').onclick = continueRace;
$('lbBtn').onclick = () => openLeaderboard();
$('howBtn').onclick = () => showScreen('how', true);
$('garageBtn').onclick = function show() { if (!booted) { whenPrepared(show); return; } garage.open = true; garage.render($('garage')); showScreen('garage'); };
$('garageDone').onclick = () => { garage.open = false; showScreen('title'); };
const photo = new PhotoMode({ canvas: renderer.domElement, draw: () => { renderer.info.reset(); draw(0, 0); }, redraw: () => { needPausedFrame = true; }, done: () => { needPausedFrame = true; snapCamera(); showScreen('pause'); } });
$('photoBtn').onclick = () => { showScreen(null); photo.open(); };
let refreshSettings = null;
for (const id of ['setBtn', 'setBtn2']) $(id).onclick = () => { refreshSettings?.(); showScreen('settings', true); };
$('pauseBtn').onclick = pause;
// ---------- Full screen + landscape ----------
const fsOK = !PORTAL && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function goFull() {
  if (isFull()) return Promise.resolve();
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return Promise.resolve();
  return Promise.resolve(req.call(el, { navigationUI: 'hide' })).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}
function leaveFull() { if (isFull()) Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {}); }
function toggleFull() { if (isFull()) leaveFull(); else goFull(); }
// iPhone browsers have no full screen for a game: there the button shows how to get it from the home screen
for (const id of ['fsBtn', 'fsBtn2']) {
  const b = $(id); if (PORTAL || (!fsOK && !home.canExplain)) { b.style.display = 'none'; continue; }
  b.onclick = (e) => { e.stopPropagation(); if (fsOK) toggleFull(); else { pause(); home.explain(); } };
}
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && fsOK) toggleFull(); });
$('resumeBtn').onclick = resume;
$('restartBtn').onclick = startRace;
$('menuBtn').onclick = toMenu;
$('againBtn').onclick = () => { if (G.race.kind === 'friends') openRoom(); else startRace(); };
$('resLbBtn').onclick = () => openLeaderboard();
$('resMenuBtn').onclick = toMenu;
$('shareBtn').onclick = async () => {
  if (!lastRun) return;
  const r = lastRun, url = `${location.origin}${location.pathname}`;
  const text = r.twist ? [`🍁 Double Double · Daily Drive · ${dayName(r.day)}`, `${r.twist.icon} ${r.twist.name}`, `⏱ ${fmt(r.time)} · ${r.score.toLocaleString()} pts${r.rank ? ` · #${r.rank} in Canada` : ''}`, ...(r.streak ? [`🔥 ${r.streak} day${r.streak === 1 ? '' : 's'} in a row`] : [])].join('\n')
    : `I drove Toronto → Vancouver in ${fmt(r.time)} and knocked over ${r.knocks} things in Double Double! 🍁 Score: ${r.score.toLocaleString()}`;
  try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text}\n${url}`); $('shareBtn').textContent = 'Copied!'; setTimeout(() => { $('shareBtn').textContent = 'Share'; }, 2000); } } catch { /* cancelled */ }
};
const radio = new Radio(audio); radio.onchange = syncToggles;
function syncToggles() {
  $('musicToggle').textContent = radio.on ? 'Music on' : 'Music off';
  $('soundToggle').textContent = audio.muted ? 'Sound off' : 'Sound on';
}
// music starts with the first tap or key on the home page: browsers allow no sound before that
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (QUICK && G.state !== 'paused') radio.setActive(true); if (!radio.heard && radio.on && G.state !== 'paused') radio.sync(); });
if (!QUICK) radio.setActive(!document.hidden); // from the loading page on, where the browser lets a page make sound by itself
{ const tip = $('loadTip'), t = setInterval(() => { tip.classList.toggle('on', radio.on && !audio.muted && !radio.heard); if (!tip.isConnected) clearInterval(t); }, 400); tip.textContent = isTouch ? '♪ Tap for music' : '♪ Click for music'; }
radio.onsongs = () => { $('songNote').textContent = radio.own ? `${radio.own} of your own song${radio.own === 1 ? '' : 's'}` : "The game's own songs"; $('songClear').classList.toggle('hidden', !radio.own); }; radio.onsongs();
$('songAdd').onclick = () => $('songFile').click(); $('songClear').onclick = () => radio.clearSongs();
$('songFile').onchange = async (e) => { const n = await radio.addSongs(e.target.files); e.target.value = ''; if (!n) $('songNote').textContent = 'Pick music files, like MP3 or M4A'; else if (n < 0) $('songNote').textContent += ' (until you close the game)'; };
$('musicToggle').onclick = () => { radio.toggle(); };
$('soundToggle').onclick = () => { audio.init(); audio.setMuted(!audio.muted); syncToggles(); };

// Title poster: landscape art on wide screens; on phones the tall cover sits at the top (Meter Down style)
// with the "Double Double" logo on its own layer so it can sway, maple leaves drifting down, and
// sparkling headlights pinned to the art.
{
  const ARTS = {
    wide: { src: 'assets/title-art.webp', w: 1662, h: 931, lights: [[667, 657], [970, 650]], fit: 'cover', logo: { x: 84, y: 8, w: 692, h: 344, shine: 'assets/title-shine.webp' } },
    tall: { src: 'assets/title-art-mobile.webp', w: 941, h: 1672, lights: [[126, 1102], [392, 1090]], fit: 'width', logo: { src: 'assets/title-logo-mobile.webp', x: 87, y: 8, w: 804, h: 409, shine: 'assets/title-shine-mobile.webp' } },
  };
  let cur = null;
  const logo = $('titleLogo');
  const place = () => {
    const a = innerHeight > innerWidth * 1.1 ? ARTS.tall : ARTS.wide;
    if (a !== cur) {
      cur = a; const img = new Image();
      img.onload = () => { if (cur === a) { $('titleArt').style.backgroundImage = `url(${a.src})`; $('title').classList.add('poster'); $('title').classList.toggle('tall', a === ARTS.tall); } };
      img.src = a.src;
      if (a.logo.src && !logo.src) logo.src = a.logo.src;
      { const s = $('titleShine').firstElementChild.style; s.maskImage = s.webkitMaskImage = `url(${a.logo.shine})`; }
    }
    // computers and tablets: a menu column on the left, the whole poster beside it
    const side = a === ARTS.wide && innerWidth >= 900 && innerHeight >= 520, col = side ? Math.round(Math.max(Math.min(400, Math.max(300, innerWidth * 0.235)), innerWidth - innerHeight * 1.76)) : 0;
    $('title').classList.toggle('side', side); $('title').style.setProperty('--col', `${col}px`);
    const W = innerWidth - col, Hh = innerHeight;
    const k = a.fit === 'width' ? W / a.w : Math.max(W / a.w, Hh / a.h);
    const ox = a.fit === 'width' ? 0 : (W - a.w * k) * (side ? 0.22 : 0.5), oy = a.fit === 'width' ? 0 : (Hh - a.h * k) * (side ? 0.5 : 0.1);
    ['glintL', 'glintR'].forEach((id, i) => { const el = $(id); el.style.left = `${ox + a.lights[i][0] * k}px`; el.style.top = `${oy + a.lights[i][1] * k}px`; el.style.fontSize = `${k * (a === ARTS.tall ? 16 : 22)}px`; });
    for (const el of [logo, $('titleShine')]) Object.assign(el.style, { left: `${ox + a.logo.x * k}px`, top: `${oy + a.logo.y * k}px`, width: `${a.logo.w * k}px`, height: `${a.logo.h * k}px` });
    Object.assign($('titleShine').style, { left: `${col + ox + a.logo.x * k}px`, fontSize: `${a.logo.w * k / 24}px` });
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
const V_MAX = 86, V_BOOST = 118, ACC = 30; // metres a second; raised from 70 / 100 / 23 when normal driving felt slow
function updatePlayer(dt, inp) {
  const f = frame(P.s);
  P.superT = Math.max(0, (P.superT || 0) - dt); if (!P.superT) P.superN = 0;
  const vmax = P.boosting ? V_BOOST + 7 * P.superN : V_MAX; // bolts from the road make the boost stronger for a while
  P.boosting = inp.boost && P.boost > 0.02 && G.state === 'race';
  if (P.boosting) { P.boost = Math.max(0, P.boost - dt * 0.28); if (!G.wasBoosting) audio.fx.play('boostOn', { vol: 0.5, vary: 0.02 }); }
  else P.boost = Math.min(1, P.boost + dt * 0.012);
  if (G.wasBoosting && !P.boosting && G.state === 'race') audio.fx.play(P.boost <= 0.03 ? 'boostEmpty' : 'boostOff', { vol: 0.32 });
  G.wasBoosting = P.boosting;

  if (G.state !== 'race' || G.finished) { inp = { ...inp, gas: false, coast: G.finished, brake: false, steer: G.finished ? 0 : inp.steer }; }
  if (inp.gas) P.v += (P.boosting ? ACC * (2.2 + 0.3 * P.superN) : ACC * (1 - (P.v / vmax) ** 2)) * dt;
  else if (!inp.coast) P.v -= 6 * dt;
  if (inp.brake) P.v -= 45 * dt;
  if (P.v > vmax) P.v -= (P.v - vmax) * 2 * dt;
  if (G.finished) { P.v = Math.max(0, P.v - G.brake * dt); P.d -= P.d * Math.min(1, dt * 1.2); }
  P.v = Math.max(0, P.v);

  // steering in road space
  P.iceT -= dt;
  P.grip = P.iceT > 0 ? 0.18 : 1;
  const steerPow = 10.5 * Math.min(1, 0.25 + P.v / 22);
  const target = inp.steer * steerPow;
  P.vd += (target - P.vd) * Math.min(1, dt * 7 * P.grip);
  // centrifugal drift on curves (positive curvature = left bend pushes you right)
  const drift = f.k * P.v * P.v * (inGentle(P.s) ? 0.055 : 0.148); // tuned so bends pull as hard at top speed as they did before it was raised
  P.d += (P.vd + drift) * dt;
  P.s += P.v * dt;
  updateVertical(dt);

  // can't leave the road: bounce off the curbs
  const lim = ROAD_HALF - P.wid / 2 - 0.1;
  if (Math.abs(P.d) > lim) {
    P.d = Math.sign(P.d) * lim;
    if (P.v > 8) { P.v *= 1 - 1.6 * dt; P.shake = Math.max(P.shake, 0.15); if (Math.random() < 0.3) audio.fx.play('curb', { vol: 0.35, gap: 0.12 }); }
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
      if (P.hitCooldown <= 0) { audio.fx.play('car', { vol: 0.5 }); P.shake = 0.25; P.hitCooldown = 0.4; if (Math.random() < 0.5) popup('Sorry!', ''); }
    }
  }
}

// flyovers: follow the deck, take off at the broken end, land or drop into the gap
function updateVertical(dt) {
  const sf = fly.at(P.s);
  if (!P.air) {
    if (sf) { P.y = sf.h; P.vy = Math.min(21, P.v * sf.k); return; } // capped: very fast jumps stay readable
    P.air = true; G.airT = 0; audio.fx.play('takeoff', { vol: 0.6 }); // off the kicker!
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
        popup(`BIG AIR! +${pts}`, 'good'); audio.fx.play('land', { vol: 0.95 }); audio.fx.play('score', { vol: 0.35, when: 0.15 }); P.shake = 0.5; P.bump = 0.4;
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
  audio.fx.play('fall', { vol: 0.9 }); popup('FELL IN THE GAP! TOO SLOW', 'bad');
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
  }
}

// a hard crash plays slower for a moment, and not again for a while
let slowT = 0, pace = 1;
function slowMotion(t) { if (chase.reduced || G.raceTime - G.slowAt < 14) return; G.slowAt = G.raceTime; slowT = t; }
const _w = {};
// ---------- Events from collisions ----------
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'knock') {
      G.combo = G.comboT > 0 ? G.combo + 1 : 1;
      G.comboT = 2.4;
      G.bestCombo = Math.max(G.bestCombo, G.combo);
      G.knocks++;
      if (ev.kind === 'cone') coneHit();
      const pts = ev.pts * G.combo;
      G.knockPts += pts;
      // in a rush-hour swarm you plough on at full speed; big things cost a bit more
      if (!ev.swarm && !inSwarm(P.s)) P.v *= ev.kind === 'cone' ? 0.98 : ev.big ? 0.88 : 0.94;
      if (police.knock(ev.kind, ev.swarm)) { popup(`WANTED ${'★'.repeat(police.stars)}`, 'cop'); audio.fx.play('star', { vol: 0.5, rate: 0.94 + police.stars * 0.04, vary: 0 }); }
      P.boost = Math.min(1, P.boost + 0.03);
      P.shake = Math.max(P.shake, 0.12);
      audio.fx.hit(ev.kind, G.combo, (ev.d - P.d) * -0.15);
      popup(`${ev.label} +${pts}`);
      if (ev.big && !ev.swarm && P.v > 60) slowMotion(0.7);
      if (G.combo > 1) { hud.combo.textContent = `${G.combo}X`; hud.combo.classList.remove('show'); void hud.combo.offsetWidth; hud.combo.classList.add('show'); }
    } else if (ev.type === 'near') {
      G.nears = G.raceTime - G.nearAt < 5 ? G.nears + 1 : 1; G.nearAt = G.raceTime;
      const pts = 150 * Math.min(5, G.nears); G.pickupPts += pts; P.boost = Math.min(1, P.boost + 0.06);
      audio.fx.play('takeoff', { vol: 0.3, rate: 1.6 }); popup(`CLOSE CALL${G.nears > 1 ? ` x${Math.min(5, G.nears)}` : ''}! +${pts}`, 'good');
    } else if (ev.type === 'crash') {
      if (P.v > 45) slowMotion(1);
      P.hitCooldown = 1.0;
      P.v *= ev.kind === 'moose' ? 0.15 : 0.35;
      P.vd = ev.dir * 6;
      P.d += ev.dir * 0.8;
      P.shake = 0.7; P.bump = 0.6;
      G.combo = 0; G.comboT = 0;
      audio.fx.hit(ev.kind); audio.fx.play('skid', { vol: 0.4, when: 0.05 });
      popup(ev.label, 'bad');
    } else if (ev.type === 'pickup') {
      audio.fx.play(ev.kind === 'leaf' ? 'coin' : ev.kind === 'bolt' ? 'bolt' : ev.kind === 'coffee' ? 'coffee' : 'timbits', { vol: 0.6, vary: 0.02 });
      if (ev.kind === 'leaf') { purse.coins++; G.pickupPts += 50; }
      else if (ev.kind === 'coffee') { P.boost = Math.min(1, P.boost + 0.4); popup('Double Double! +BOOST', 'good'); G.pickupPts += 100; }
      else if (ev.kind === 'bolt') { P.boost = 1; P.superT = 8; P.superN = Math.min(3, (P.superN || 0) + 1); G.pickupPts += 200; popup(`BOOST POWER x${P.superN + 1}!`, 'good'); }
      else if (ev.kind === 'diploma') { P.boost = 1; G.pickupPts += 1000; popup('GRADUATED! +1000 FULL BOOST', 'good'); }
      else { P.boost = Math.min(1, P.boost + 0.25); G.pickupPts += 300; popup('Tom-bitz! +300', 'good'); }
    } else if (ev.type === 'bike') { bikeEvent(ev);
    } else if (ev.type === 'sticky') {
      P.v *= 0.95; audio.fx.play('puddle', { vol: 0.5, rate: 0.7 }); popup('STICKY!', 'good');
    } else if (ev.type === 'copStuck') {
      G.knockPts += 500; audio.fx.play('puddle', { vol: 0.5, rate: 0.6 }); popup('COP STUCK IN SYRUP! +500', 'good');
    } else if (ev.type === 'gag') {
      if (ev.pts) G.pickupPts += ev.pts;
      if (ev.snd === 'horn') audio.horn(); else audio.fx.play(ev.snd || 'score', { vol: 0.45 });
      popup(ev.text, ev.bad ? 'bad' : 'good');
    } else if (ev.type === 'pothole') {
      P.v *= 0.86; P.shake = 0.45; P.bump = 0.5; audio.fx.play('pothole', { vol: 0.85 }); popup('POTHOLE!', 'bad');
    } else if (ev.type === 'puddle') {
      P.v *= 0.93; P.shake = 0.2; audio.fx.play('puddle', { vol: 0.6 }); popup('SPLASH!', 'good');
    } else if (ev.type === 'police') {
      audio.fx.play('radio', { vol: 0.45 }); popup('POLICE! LOSE THEM!', 'cop');
    } else if (ev.type === 'copDown') {
      audio.fx.play('fall', { vol: 0.55 }); G.knockPts += 1000; popup('COP FELL IN THE GAP! +1000', 'good');
    } else if (ev.type === 'copYeet') {
      ents.throwHandle(ev.h, ev.s, ev.d, ev.v, P.d);
      G.knockPts += 1500; P.v *= 0.85; P.shake = 0.5; audio.fx.hit('police'); popup('COP YEET! +1500', 'cop');
    } else if (ev.type === 'busted') {
      const fine = Math.min(G.knockPts, 1000 + Math.round(G.knockPts * 0.1));
      G.knockPts -= fine; P.v *= 0.15; P.shake = 0.8; G.combo = 0; G.comboT = 0;
      audio.fx.play('busted', { vol: 0.7, vary: 0 }); showBanner('BUSTED!', `−${fine.toLocaleString()} pts fine`, '🚨', '#4da3ff');
    } else if (ev.type === 'rammed') {
      P.v *= 0.93; P.shake = 0.45; audio.fx.hit('police');
      if (ev.left) popup(police.capture > 0.65 ? 'ALMOST CAUGHT! BOOST!' : 'RAMMED! GET AWAY!', 'bad');
    } else if (ev.type === 'evade') {
      audio.fx.play('escaped', { vol: ev.stars ? 0.35 : 0.6, vary: 0 }); popup(ev.stars ? `LOST A STAR ${'★'.repeat(ev.stars)}` : 'YOU LOST THE COPS!', 'good');
    } else if (ev.type === 'ice') {
      if (P.iceT <= 0) { popup('BLACK ICE!', 'bad'); audio.fx.play('ice', { vol: 0.55 }); }
      P.iceT = 1.3;
    }
  }
}

// ---------- Flyovers: first one ~12 s in, then every 30 s ----------
// ---------- Montréal's orange cones: a dozen in a row makes you Mayor of Construction ----------
const CONES_NEEDED = 12;
function coneHit() {
  if (zoneAt(P.s).id !== 'montreal') return;
  G.cones = G.coneT > 0 ? G.cones + 1 : 1; G.coneT = 7;
  if (G.mayor) { G.knockPts += 100; return; }
  if (G.cones === CONES_NEEDED) {
    G.mayor = true; G.knockPts += 5000; P.boost = 1;
    audio.fx.play('driveThru', { vol: 0.7, vary: 0 }); showBanner('MAYOR OF CONSTRUCTION!', `${CONES_NEEDED} cones in a row · +5,000 · full boost`, '🚧', '#ff9f2e');
  } else if (G.cones % 3 === 0) popup(`CONES ${G.cones}/${CONES_NEEDED}`, 'good');
}

const NTH = ['', '1ST', '2ND', '3RD', '4TH'];
function bikeEvent(ev) {
  const good = (pts, text) => { G.knockPts += pts; popup(`${text} +${pts}`, 'good'); };
  if (ev.what === 'club') { audio.horn(); showBanner('THE SORRY BOYS MC', 'Ride beside them, on the right', '🏍️', '#ff9f2e'); }
  else if (ev.what === 'member') { audio.fx.play('score', { vol: 0.6 }); P.boost = 1; good(1500, 'HONORARY MEMBER! FULL BOOST'); }
  else if (ev.what === 'scatter') popup('SORRY! SORRY! SORRY!', 'bad');
  else if (ev.what === 'dare') { audio.fx.play('gapWarn', { vol: 0.4, vary: 0 }); showBanner('BIKE RACE!', 'Three bikers dare you. First to the flag!', '🏁', '#ffc93c'); }
  else if (ev.what === 'gone') popup('THE BIKERS WAVE GOODBYE');
  else if (ev.what === 'last') { purse.coins += 5; good(1500, 'LAST ONE ROLLING! 5 COINS'); }
  else if (ev.what === 'result') {
    if (ev.place === 1) { purse.coins += 10; audio.fx.play('cheer', { vol: 0.5 }); good(3000, 'YOU WON THE BIKE RACE! 10 COINS'); showBanner('BIKE RACE WINNER!', '+3000 points and 10 maple coins', '🏆', '#ffc93c'); }
    else { audio.fx.play('score', { vol: 0.45 }); good([0, 0, 1200, 600, 200][ev.place], `BIKE RACE: ${NTH[ev.place]}`); }
  } else if (ev.what === 'hit') {
    if (ev.h) ents.throwHandle(ev.h, ev.s, ev.d, P.v, P.d);
    G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 2.4; G.bestCombo = Math.max(G.bestCombo, G.combo); G.knocks++; const pts = 400 * G.combo; G.knockPts += pts;
    P.v *= 0.94; P.shake = Math.max(P.shake, 0.2); audio.fx.hit('moped', G.combo, (ev.d - P.d) * -0.15); popup(`${ev.club ? 'MIND THE VEST!' : 'WIPEOUT!'} +${pts}`);
    if (police.knock('moped')) { popup(`WANTED ${'★'.repeat(police.stars)}`, 'cop'); audio.fx.play('star', { vol: 0.5, rate: 0.94 + police.stars * 0.04, vary: 0 }); }
  }
}
function bikeHud() {
  audio.bikes(G.state === 'race' ? bikers.rumble : 0, bikers.mode === 'race', P.v / V_MAX);
  const on = G.state === 'race' && !G.finished && bikers.racing && bikers.flag !== null; put('bikeOn', on, (v) => $('bikeChip').classList.toggle('hidden', !v));
  if (on) put('bike', `🏁 ${NTH[bikers.place]} of ${bikers.riders.length + 1} · ${Math.ceil(bikers.left / 20) * 20} m`, (v) => { $('bikeChip').textContent = v; });
}

const bridgeClear = (a) => {
  for (const w of SWARMS) if (a + FLY_LEN + 30 > w.s0 && a - 30 < w.s1) a = w.s1 + 40;
  for (const w of NO_BRIDGE) if (a + FLY_LEN + 60 > w.s0 && a - 30 < w.s1) a = w.s1 + 40;
  for (const t of DRIVE_THRUS) if (a + FLY_LEN + 30 > t && a - 30 < t + DT_LEN) a = t + DT_LEN + 40;
  return a;
};
// the Daily Drive has its bridges in the same places for everyone
function bridgePlan(race) { const out = []; for (let s = 900 + (race.day * 137) % 300; s < FINISH_S - 400; s += 2700 + (race.day * 211) % 500) { const a = bridgeClear(s); if (a + FLY_LEN < FINISH_S - 150 && !(a - out.at(-1) < 600)) out.push(a); } return out; }
function putBridge(a) { ents.clearRange(a - 15, a + FLY_LEN + 90); /* room to land */ G.flyWarn = fly.spawn(a); G.flown.push(a); }
function scheduleFlyover() {
  if (G.plan) { // a ghost's race, or the day's: bridges stand where they stood
    const f = G.flyWarn; if (f && !f.warned && P.s > f.a - 140) { f.warned = true; audio.fx.play('gapWarn', { vol: 0.4, vary: 0 }); popup('BRIDGE OUT AHEAD! BOOST!', 'bad'); }
    const a = G.plan.find((x) => x > P.s + 60 && x < P.s + 560 && !G.flown.includes(x)); if (a) putBridge(a); return;
  }
  if (G.raceTime < G.nextFly - 6.5) {
    const f = G.flyWarn;
    if (f && !f.warned && P.s > f.a - 140) { f.warned = true; audio.fx.play('gapWarn', { vol: 0.4, vary: 0 }); popup('BRIDGE OUT AHEAD! BOOST!', 'bad'); }
    return;
  }
  const a = bridgeClear(P.s + Math.max(240, Math.min(560, P.v * 6.5)));
  G.nextFly = G.raceTime + 6.5 + 30;
  if (a + FLY_LEN > FINISH_S - 150 || a - P.s > 900) return;
  putBridge(Math.round(a));
}

// ---------- Wanted stars HUD + siren ----------
const wantedEl = $('wanted'), starEls = [...wantedEl.children], captureEl = $('capture'), captureFill = $('captureFill');
let shownStars = -1, shownCapture = -1;
function updateWanted(dt) {
  if (police.stars !== shownStars) {
    shownStars = police.stars;
    starEls.forEach((el, i) => el.classList.toggle('lit', i < shownStars));
    wantedEl.classList.toggle('on', shownStars > 0);
  }
  const cap = Math.round(police.capture * 50) / 50;
  if (cap !== shownCapture) { shownCapture = cap; captureFill.style.transform = `scaleX(${cap})`; captureEl.classList.toggle('on', cap > 0); }
  const near = police.nearestGap(P.s);
  wantedEl.classList.toggle('flash', near < 120);
  audio.sirenLoop(G.state === 'race' && police.cops.length ? Math.max(0, 1 - near / 260) : 0, dt);
  // the swarm banner
  const sw = inSwarm(P.s + 60);
  if (sw && G.swarmShown !== sw && G.state === 'race') { G.swarmShown = sw; showBanner('DELIVERY RUSH HOUR', 'Plough through, you will not slow down!', '🛵', '#3ddc84'); }
}

// ---------- Camera ----------
const chase = new ChaseCamera(camera);
refreshSettings = setupSettings({ night, quality, audio, radio, chase, isTouch });
const R = { s: 0, d: 0, y: 0 };                 // where things are drawn: between the last two simulation steps
const prev = { s: 0, d: 0, y: 0 };
function snapCamera() { R.s = prev.s = P.s; R.d = prev.d = P.d; R.y = prev.y = P.y; chase.snap(R, P); }

// ---------- Simulation: fixed 60 steps a second on every device ----------
const STEP = 1 / 60, MAX_STEPS = 5;
const events = [];
let inp = { steer: 0 };
function simulate(dt) {
  prev.s = P.s; prev.d = P.d; prev.y = P.y;
  G.time += dt;
  if (G.state === 'countdown') countdown(dt);
  if (G.state === 'race' && !G.finished) { rec.step(P); G.raceTime += dt; }
  friends.step(P);
  P.braking = !!inp.brake && P.v > 1;
  updatePlayer(dt, inp);
  updateRivals(dt);
  events.length = 0;
  prof.begin('hits'); ents.step(dt, P, G.time, events, fly); prof.end('hits');
  fly.update(P, events, G.time);
  if (G.state === 'race' && P.v > 25) for (const e of ents.list) { // vehicles rushing past
    if (e.s > P.s) break;
    if (e.s > prev.s && !e.hit && e.len > 1.7 && !e.ground && !e.pickup) audio.fx.play('pass', { vol: Math.max(0, 0.42 - Math.abs(e.d - P.d) * 0.04), pan: (P.d - e.d) * 0.2, rate: e.len > 6 ? 0.7 : 1, gap: 0.12 });
  }
  if (G.state === 'race') {
    police.update(dt, P, V_MAX, fly, events, G.time, ents.sticky); bikers.update(dt, P, fly, ents.list, events); G.coneT -= dt; scheduleFlyover();
    handleEvents(events);
    // Tom Hortuns drive-thru: roll under the canopy in the right lane for a full boost
    for (const t of DRIVE_THRUS) if (P.s > t && P.s < t + DT_LEN && Math.abs(P.d - LANES[3]) < 2.4 && !G.dtUsed.has(t) && P.y < 1) {
      G.dtUsed.add(t); P.boost = 1; G.pickupPts += 500; audio.fx.play('driveThru', { vol: 0.7, vary: 0 }); popup("TOM HORTUNS DRIVE-THRU! FULL BOOST +500", 'good');
    }
  }
  G.comboT -= dt;
  if (G.comboT <= 0 && G.combo) { if (G.combo > 4) audio.fx.play('comboLost', { vol: 0.25 }); G.combo = 0; hud.combo.classList.remove('show'); }
  if (!G.finished && P.s >= FINISH_S && G.state === 'race') finishRace();
  saveSnapshot();
  if (Math.abs(P.s - prev.s) > 6) { prev.s = P.s; prev.y = P.y; } // teleported (fell in the gap): do not smear
}
function countdown(dt) {
  const before = Math.ceil(G.countdown - 0.6); G.countdown -= dt;
  const n = Math.ceil(G.countdown - 0.6), cd = $('countdown');
  if (n !== before || !cd.firstChild) { cd.classList.remove('hidden'); cd.innerHTML = `<span>${n > 0 ? n : 'GO!'}</span>`; audio.fx.play(n <= 0 ? 'go' : 'count', { vol: 0.5, vary: 0 }); }
  if (G.countdown <= 0) { G.state = 'race'; cd.classList.add('hidden'); }
}

// ---------- Main loop ----------
let last = performance.now(), acc = 0, attractT = 0, frameNo = 0, needPausedFrame = true, contextLost = false, booted = false;
const _sf = {}, _sunDir = new THREE.Vector3(), _view = new THREE.Vector3();
let asleep = false; // the site the game runs on has paused all of it
function loop(now) {
  if (asleep) return;
  requestAnimationFrame(loop);
  const real = Math.max(0, (now - last) / 1000); last = now;
  if (contextLost || !booted) return;
  portal.state(G.finished ? 'end' : G.state);
  if (booted && (G.state === 'race' || G.state === 'countdown')) loadFar(warmLater);
  if (G.state === 'paused' || document.hidden) { if (needPausedFrame) { needPausedFrame = false; draw(0, 0); } acc = 0; return; } // nothing moves: no work
  needPausedFrame = true;
  renderer.info.reset(); prof.begin('frame');
  const driving = G.state !== 'menu'; let dt = Math.min(real, 0.1);
  slowT = driving ? Math.max(0, slowT - dt) : 0; pace += ((slowT > 0 ? 0.24 : 1) - pace) * (1 - Math.exp(-dt * (slowT > 0 ? 22 : 5))); if (pace > 0.98 && !slowT) pace = 1; dt *= pace;
  if (driving) {
    prof.begin('sim'); inp = input(); acc += dt; let n = 0;
    while (acc >= STEP && n < MAX_STEPS) { simulate(STEP); acc -= STEP; n++; }
    if (acc >= STEP) acc = 0; // a very slow frame: let time slip instead of piling up work
    prof.end('sim');
  }
  draw(dt, driving ? acc / STEP : 1);
  prof.begin('stream'); jobs.run(real > 0.02 ? 1.5 : 3, driving ? real * 120 : Infinity); prof.end('stream'); // build upcoming streets with the time left over; what is needed much later gets an eighth of the time
  prof.end('frame');
  quality.frame(real);
  const I = renderer.info;
  prof.frame(real * 1000, { s: P.s, calls: I.render.calls, tris: I.render.triangles, geometries: I.memory.geometries, textures: I.memory.textures, programs: I.programs.length, tier: quality.tier, scale: quality.scale, instances: world.statics.shown + dyn.shown, jobs: jobs.jobs.length, worst: jobs.worstStep });
}

function draw(dt, alpha) {
  radio.setHome(G.state === 'menu'); radio.setActive(G.state !== 'paused' && !document.hidden);
  const driving = G.state !== 'menu', back = driving ? (1 - alpha) * STEP : 0;
  animTime.value = G.time - back; frameNo++;
  if (driving) {
    R.s = prev.s + (P.s - prev.s) * alpha; R.d = prev.d + (P.d - prev.d) * alpha; R.y = prev.y + (P.y - prev.y) * alpha;
    truck.update(dt, R, P, P.air ? 0 : fly.at(P.s)?.k, G.time - back);
    chase.update(dt, R, P, V_BOOST); if (photo.on) { toWorld(R.s, R.d, _w); photo.aim(camera, truck.root.position, _w.h); }
    if (G.finished && finale.ready) finale.camera(camera, R, innerWidth > innerHeight * 1.2 && G.state === 'results' ? 2.6 : 0);
    if (dt) { hudFrame(dt); }
  } else {
    // menu: slow orbit around the truck at the start line
    attractT += dt; G.time += dt; R.s = P.s; R.d = P.d; R.y = 0;
    audio.engine(0, false, false);
    truck.update(dt, R, P, 0, attractT);
    toWorld(P.s, P.d, _w);
    const tall = innerHeight > innerWidth, g = garage.open, a = attractT * (g ? 0.35 : 0.15) + 2.2, rad = g ? (tall ? 9.5 : 7) : 14 * Math.max(1, (innerHeight / innerWidth) * 1.4);
    camera.position.set(_w.x + Math.cos(a) * rad, g ? 2.6 : 5 + Math.sin(attractT * 0.3) * 1.2, _w.z + Math.sin(a) * rad); if (g) camera.lookAt(_w.x, tall ? -0.9 : -0.35, _w.z); else camera.lookAt(_w.x, 1.8, _w.z + 4);
    if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  }
  prof.begin('world');
  // the sun follows the truck; it moves in whole shadow-map pixels so shadow edges do not crawl
  const zone = zoneAt(R.s), ahead = Q.shadowDist * 0.55;
  toWorld(R.s + ahead, R.d * 0.5, _w); toWorld(R.s - 40, R.d - 31, _sf); // low afternoon sun over the driver's left shoulder: lights the back of the truck and the street ahead
  toWorld(R.s, R.d, _view);
  _sunDir.set(_sf.x - _view.x, 41, _sf.z - _view.z).normalize();
  const texel = (Q.shadowDist * 2) / Q.shadowSize * 4;
  sun.target.position.set(Math.round(_w.x / texel) * texel, _w.y, Math.round(_w.z / texel) * texel); sun.position.copy(sun.target.position).addScaledVector(_sunDir, 120);
  sun.color.lerp(SUN_TINT[zone.id], dt ? Math.min(1, dt * 0.8) : 1);
  if (driving) skyBanner.update(dt, R.s);
  if (driving && G.race.kind === 'friends') friends.draw(dt, R, camera); else friends.hide();
  if (driving && G.rival) ghost.draw(Math.max(0, G.raceTime - (G.state === 'race' ? back : 0)), R, camera); else ghost.root.visible = false;
  flags.draw(G.time, R.s, camera);
  { const w = driving ? Math.max(hillView(R.s), clearAir(R.s) * 0.45) : 0; scene.fog.near = 130 + w * 420; scene.fog.far = Q.view * 0.95 + w * 1500; } // clear air on the mountain: the whole city shows
  night.step(dt, !!zone.city); world.update(dt, R.s, camera, driving ? P.v : 0, _sunDir);
  sunK += (LIGHT.sun[zone.id === 'toronto' ? 0 : 1] - sunK) * (dt ? Math.min(1, dt * 0.8) : 1);
  hemi.intensity = LIGHT.hemi * world.env.light; sun.intensity = sunK * world.env.light; scene.environmentIntensity = LIGHT.sky; night.light(sun, hemi, scene);
  camera.updateMatrixWorld(); night.aim(camera, truck.root.position.x, truck.root.position.y, truck.root.position.z, truck.root.rotation.y);
  dyn.begin();
  world.refresh(camera, Q, dyn);
  const cx = camera.position.x, cz = camera.position.z;
  ents.draw(back, P, G.time - back, fly, cx, cz, Q, dyn); finale.draw(driving ? dt : 0, G.time - back, R, G.finished, camera, dyn, Q);
  police.draw(back, dt, cx, cz, Q, dyn); bikers.draw(back, G.time - back, fly, cx, cz, Q, dyn);
  dyn.commit();
  prof.end('world');
  if (frameNo % Math.max(Q.shadowEvery, quality.shadowEvery) === 0) renderer.shadowMap.needsUpdate = true;
  prof.begin('render'); prof.gpuBegin();
  post.render(scene, camera, quality.scale, { msaa: quality.msaa, fx: quality.fx, time: G.time, boost: P.boosting && !chase.reduced ? 1 : 0, warm: Math.min(1, world.env.light) * (1 - night.now) });
  prof.gpuEnd(); prof.end('render'); if (touches.children.length) endTouches();
}

// ---------- HUD: the page is only touched when a value on it has changed ----------
const shown = {};
function put(key, value, apply) { if (shown[key] !== value) { shown[key] = value; apply(value); } }
let hudT = 0;
function hudFrame(dt) {
  const z = zoneAt(P.s);
  if (z !== G.zone) { G.zone = z; if (z.city) { showBanner(z.welcome, z.sub); if (G.raceTime > 2) audio.fx.play('city', { vol: 0.45, vary: 0 }); } else showChip(z.road); }
  put('time', fmt(G.raceTime), (v) => { hud.timer.textContent = v; });
  put('score', G.knockPts + G.pickupPts, (v) => { hud.score.textContent = `${v.toLocaleString()} pts`; });
  put('coins', purse.coins, (v) => { const e = $('coins'); e.querySelector('b').textContent = v; e.classList.remove('pop'); if (v) { void e.offsetWidth; e.classList.add('pop'); } });
  put('boost', Math.round(P.boost * 100), (v) => { hud.boostFill.style.transform = `scaleX(${v / 100})`; $('boostRing').style.setProperty('--fill', `${v * 3.6}deg`); });
  put('super', P.superT > 0 ? P.superN : 0, (v) => { hud.boostWrap.dataset.power = v; $('boostRing').dataset.power = v; });
  put('boosting', P.boosting, (v) => hud.boostWrap.classList.toggle('on', v));
  put('hint', G.raceTime > 12, (v) => { hud.hint.style.opacity = v ? 0 : 1; });
  put('speed', Math.round(P.v * 2.35), (v) => drawSpeedo(v, P.boosting));
  if ((hudT += dt) > 0.25) { hudT = 0; drawMinimap(); }
  updateWanted(dt); ghostHud(dt); friendHud(dt); bikeHud();
  const slip = P.iceT > 0 ? 0.9 : Math.max(0, Math.abs(P.vd) / 10 - 0.55) * (P.v / V_MAX) * 2;
  audio.engine(Math.min(1, P.v / V_BOOST), P.boosting, true, slip);
  // brakes: a chirp when you stamp on them, a squeal while they bite, a hiss when you let go
  const bite = P.braking && !P.air && P.v > 9 ? Math.min(1, P.v / 45) : 0;
  if (bite && !G.wasBraking) audio.fx.play('skid', { vol: 0.2 + bite * 0.35, gap: 0.3 });
  if (!P.braking && G.wasBraking) audio.fx.play('brakeHiss', { vol: 0.22, gap: 0.3 });
  G.wasBraking = P.braking && (bite > 0 || G.wasBraking);
  audio.fx.level('squealLoop', bite * 0.22, Math.round((0.75 + bite * 0.35) * 20) / 20);
  audio.fx.level('boostLoop', P.boosting ? 0.1 : 0);
  audio.ambience(z.id, dt, { falls: Math.max(0, 1 - Math.abs(P.s - ZONES.find((q) => q.id === 'niagara').start - 980) / 600) });
}

// ---------- Resize ----------
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, Q.dpr);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  post.configure(renderer.domElement.width, renderer.domElement.height, Q);
  needPausedFrame = true;
}
let resizeT = 0; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(resize, 120); });

// the graphics driver can take the 3D context away (phone calls, tab switching): pause, then carry on when it is back
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; pause(); });
renderer.domElement.addEventListener('webglcontextrestored', () => { saveSnapshot(true); location.reload(); }); // comes back with "Continue race"

// ---------- Boot: load the start, prepare it in slices, warm up the graphics card, then show the menu ----------
const ENV_URL = 'assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr';
const tick = new MessageChannel(); let ticked = null; tick.port1.onmessage = () => ticked();
const nextTick = async () => { await portal.awake(); await new Promise((r) => { ticked = r; tick.port2.postMessage(0); }); }; // setTimeout would add 4 ms to every slice of work
// A graphics card finishes a shader only when something is drawn with it, and that can take a quarter of a second. So one
// triangle is drawn with each shader as soon as it is known, behind the loading screen or in the menu.
const touched = new Set(), touches = new THREE.Group(); touches.name = 'touches'; scene.add(touches);
function firstDraw(root) {
  root.traverse((o) => {
    if (!o.geometry || !o.material) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      const pr = renderer.properties.get(mat).currentProgram; if (!pr) continue;
      const names = Object.keys(o.geometry.attributes).sort(), key = [pr.id, o.isInstancedMesh, !!o.instanceColor, o.receiveShadow, o.isLine, mat.transparent, mat.side, names].join(); if (touched.has(key)) continue; touched.add(key);
      const geo = new THREE.BufferGeometry();
      for (const n of names) { const a = o.geometry.attributes[n]; if (a.isInterleavedBufferAttribute || !a.array?.length) return; geo.setAttribute(n, new a.constructor(a.array.slice(0, a.itemSize * 3), a.itemSize, a.normalized)); }
      const m = o.isLine ? new THREE.LineSegments(geo, mat) : o.isPoints ? new THREE.Points(geo, mat) : o.isInstancedMesh ? new THREE.InstancedMesh(geo, mat, 1) : new THREE.Mesh(geo, mat);
      if (o.isInstancedMesh) { m.setMatrixAt(0, new THREE.Matrix4()); if (o.instanceColor) m.setColorAt(0, new THREE.Color()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); }
      m.frustumCulled = false; m.position.y = -900; m.receiveShadow = o.receiveShadow; m.castShadow = o.castShadow; if (o.customDepthMaterial) m.customDepthMaterial = o.customDepthMaterial; m.userData.left = 2; touches.add(m);
    }
  });
}
function endTouches() { for (const m of [...touches.children]) if (!m.userData.left--) { touches.remove(m); m.geometry.dispose(); m.dispose?.(); } }
async function warmUp() {
  // every material and every instanced variant is compiled now, off-screen, instead of on first sight
  const warm = new THREE.Group(); scene.add(warm);
  for (const p of allProtos()) p.levels[0].parts.forEach((part) => {
    if (part.warm) return; part.warm = true;
    const geo = new THREE.BufferGeometry(); geo.index = part.geo.index; for (const k in part.geo.attributes) geo.setAttribute(k, part.geo.attributes[k]); // shares the data
    if (p.anim) geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    const m = new THREE.InstancedMesh(geo, part.mat, 1); if (tinted(part.mat)) m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(camera.position.x, -500, camera.position.z)); m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); m.receiveShadow = true; m.castShadow = p.shadow && !part.noShadow; if (part.depth) m.customDepthMaterial = part.depth;
    warm.add(m);
  });
  const bridge = { a: -4000, obj: new THREE.Group(), cups: [] }; for (const _ of fly.build(bridge)) { /* all at once: we are behind the loading screen */ }
  bridge.obj.position.y = -900; warm.add(bridge.obj);
  if (booted) warm.visible = false; // in the middle of a race: prepared, but never drawn
  world.weather.mesh.visible = !booted;
  // kinds of paint that signs, banners and landmarks built later will use
  const c = document.createElement('canvas'); c.width = c.height = 2; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const normalMap = new THREE.CanvasTexture(c), D = THREE.DoubleSide, B = THREE.BackSide;
  const tri = new THREE.PlaneGeometry(1, 1); tri.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
  for (const [K, list] of [[THREE.MeshBasicMaterial, [{}, { transparent: true }, { map }, { map, side: D }, { map, side: B }, { map, transparent: true }, { map, transparent: true, side: B }, { map, transparent: true, side: D }, { map, vertexColors: true, side: D }]],
    [THREE.MeshLambertMaterial, [{ flatShading: true }, { map, vertexColors: true, side: D }, { map, emissiveMap: map, emissive: '#fff' }, { map, transparent: true }]],
    [THREE.MeshStandardMaterial, [{}, { map }, { map, normalMap, side: D }, { map, emissiveMap: map, emissive: '#fff' }, { map, emissiveMap: map, emissive: '#fff', side: D }]]]) for (const o of list) for (const lit of K === THREE.MeshBasicMaterial ? [false] : [false, true]) { const m = new THREE.Mesh(tri, new K(o)); m.position.y = -900; m.frustumCulled = false; m.receiveShadow = lit; warm.add(m); }
  for (const o of [{ mown: true }, { mown: true, leaves: true }, { crop: true }]) { const m = new THREE.Mesh(tri, landMaterial(o)); m.position.y = -900; m.frustumCulled = false; m.receiveShadow = true; warm.add(m); }
  { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial()); l.position.y = -900; l.frustumCulled = false; warm.add(l); }
  try { await renderer.compileAsync(scene, camera); } catch { /* falls back to compiling when first drawn */ }
  firstDraw(scene); // also what is hidden for now: planes, flags
  world.weather.mesh.visible = false;
  return () => { scene.remove(warm); for (const m of warm.children) m.dispose?.(); /* the geometry data stays: the real batches share it */ };
}
const warmLater = () => jobs.add('warm2', 90, function* () { const end = warmUp(); yield; end.then((f) => f()); });
function homeReady() {
  $('continueBtn').classList.toggle('hidden', !readSnapshot());
  document.body.classList.add('ready'); portal.loaded();
}
// QUICK: the home page is a picture with buttons, so it can be used long before the road can. Its picture comes first, then the rest.
async function openHome() {
  const until = performance.now() + 4000; while (!$('title').classList.contains('poster') && performance.now() < until) await nextTick();
  $('loading').classList.add('away'); homeReady();
}
async function boot() {
  const lib = libraryJobs(), stops = ['Toronto', 'Niagara Falls', 'Ottawa', 'Québec', 'Montréal', 'Calgary', 'Vancouver'];
  // real progress drives the truck across the country: Toronto at 0 %, Vancouver at 100 %
  const show = (p) => {
    const trip = $('loadTrip'); p = Math.min(1, p);
    $('loadBar').style.transform = `translateX(${(p - 1) * 100}%)`; $('loadPct').textContent = `${Math.round(p * 100)}%`;
    $('loadLabel').textContent = `Loading · ${stops[Math.min(stops.length - 1, Math.floor(p * stops.length))]}`;
    trip.style.transform = `translateX(${-p * Math.max(0, trip.offsetWidth - innerWidth - trip.offsetHeight * 0.35)}px)`;
  };
  applyQuality();
  if (QUICK) await openHome();
  let env = false, roadReady = null; loadEnvironment(renderer, scene, ENV_URL).then(() => { env = true; }, () => { env = true; });
  const people = loadPeople((t) => renderer.initTexture(t)).catch((e) => console.warn('people failed', e));
  Promise.all([loadAssets(renderer, scene, jobs, PORTAL && !readSnapshot(), QUICK && new Promise((r) => { roadReady = r; })), people]).then(() => jobs.add('library', 4, () => buildLibrary(lib.core), () => { libDone = true; }));
  let libDone = false, asked = false;
  resetRace(false);
  for (;;) {
    jobs.run($('loading').classList.contains('away') ? 10 : 24); await nextTick();
    const got = CORE.filter((n) => hasModelOrFailed(n)).length, bad = failedCore();
    const p = got / CORE.length * 0.7 + (libDone ? 0.15 : 0) + (env ? 0.05 : 0);
    show(p);
    if (bad.length && got === CORE.length) { if (!asked) { asked = true; $('loading').classList.add('error'); $('retryBtn').onclick = () => { asked = false; $('loading').classList.remove('error'); retryFailed(); }; $('skipBtn').onclick = () => { skip = true; }; } if (!skip) continue; }
    if (got === CORE.length && libDone && env) break;
  }
  world.onLandmark = (o) => renderer.compileAsync(o, camera, scene).then(() => firstDraw(o)).catch(() => {});
  let warmed = false; jobs.add('zones', 20, () => world.prewarm((t) => renderer.initTexture(t), (o) => { renderer.compile(o, camera, scene); firstDraw(o); }), () => { warmed = true; });
  world.reset(0); world.request(P.s); snapCamera();
  while (!world.ready(P.s, 7) || !warmed) { world.request(P.s); jobs.run(12); await nextTick(); }
  show(0.97);
  const done = await warmUp();
  booted = true; last = performance.now();
  // draw a few real frames behind the loading screen: uploads everything and measures this device
  const gl = renderer.getContext(), px = new Uint8Array(4); let best = 1e9;
  for (let i = 0; i < 8; i++) { if (i === 3) done(); /* everything has been uploaded; from here on measure what a race draws */ const t = performance.now(); draw(1 / 60, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) best = Math.min(best, performance.now() - t); await nextTick(); }
  quality.assess(best); show(1);
  const l = $('loading'); l.style.opacity = 0; setTimeout(() => l.remove(), 450);
  if (!QUICK) homeReady(); setupVisits(store, $('visits'), $('visitsRow'));
  // the rest of Canada is prepared while the menu is up and in spare moments of the first minutes
  jobs.add('library2', 50, () => buildLibrary(lib.later), warmLater);
  roadReady?.(); whenLoaded(['tree_fall'], () => world.prebuildLandmarks()); wanted?.(); wanted = null;
  jobs.add('finale', 70, () => finale.build(), () => { finale.root.visible = true; renderer.compileAsync(finale.root, camera, scene).then(() => firstDraw(finale.root)).catch(() => {}); finale.root.visible = false; });
}
let skip = false;
const hasModelOrFailed = (n) => !!model0(n) || failedCore().includes(n);
import { hasModel as model0 } from './assets.js';
syncToggles(); openChallenge(); if (!PORTAL && linkCode()) showRoom();
jobs.add('sounds', QUICK ? 45 : 6, () => audio.fx.prepare());
addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.closest('#touch')) return; audio.init(); audio.fx.play(/resume|start|again|continue/i.test(b.id) ? 'click' : /menu|close|back/i.test(b.id + b.className) ? 'back' : 'click', { vol: 0.35 }); }, true);
requestAnimationFrame(loop);
boot().catch((e) => { console.error(e); $('loading').classList.add('error'); $('retryBtn').onclick = () => location.reload(); });

// debugging / testing hook
window.__ddd = { friends, LIGHT, night, handleEvents, garage, photo, finale, simulate, endParty, lb, schools, purse, daily, ghosts, ghost, flags, rec, begin, dailyRace, saveRun, get lastRun() { return lastRun; }, skyBanner, home, radio, bikers, audio, G, P, R, ents, world, fly, police, startRace, finishRace, Q, quality, camera, truck, sun, hemi, scene, renderer, jobs, prof, post, dyn, chase, draw, warmUp };
