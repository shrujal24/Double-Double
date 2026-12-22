// The finish in Vancouver: students of ten schools line the last stretch with their flags, cheer the truck in and keep
// cheering while the results are up. Bodies go through the shared instancer; all flags are one draw call, all confetti another.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { FINISH_S, TOTAL, ROAD_HALF, toWorld, frame, rng } from './track.js';
import { defineAnimated, getProto, makeHandle } from './instancer.js';
import { SCHOOLS } from './schools.js';
import { drawLeaf } from './textures.js';
import * as M from './models.js';

export const STOP_S = FINISH_S + 132;               // where the truck comes to rest
const END_S = FINISH_S + 204, SECTION = 30, ROWS = 4, DEEP = 1.3, RISE = 0.5, D0 = ROAD_HALF + 1.9;
// the big stand across the end of the road
const END_ROWS = 7;
// Left and right of the road, from the finish line on. Calgary and Vancouver send their two biggest schools.
const LEFT = ['concordia-university', 'university-of-toronto', 'sheridan-college', 'mcgill-university', 'conestoga-college'];
const RIGHT = ['university-of-calgary', 'simon-fraser-university', 'southern-alberta-institute-of-technology', 'university-of-british-columbia', null]; // null: the player's own school
const CANADA = { id: 'canada', short: 'CANADA', name: 'Canada', bg: '#d52b1e', fg: '#ffffff' };
const LOOKS = 3, W = 1024, TILE = 128, font = (n) => `${n}px "Lilita One", "Arial Black", sans-serif`;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const _w = {};

export class Finale {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.time = { value: 0 }; this.fans = []; this.mine = null; this.t = 0; this.ready = false;
    const by = (id) => SCHOOLS.find((s) => s.id === id); this.places = [...LEFT, ...RIGHT].map((id) => (id ? by(id) : null));
    const c = document.createElement('canvas'); c.width = W; c.height = TILE * 11; this.q = c.getContext('2d');
    this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
  }
  // the player's school gets the tenth place, right where the truck stops; if it has one already, the maple leaf does
  setSchool(s) { this.mine = s; if (this.ready) this.paint(9, this.own()); }
  own() { return this.mine && !this.places.includes(this.mine) ? this.mine : CANADA; }
  who(i) { return this.places[i] || this.own(); }

  // one strip per school: a flag on the left, a long banner on the right
  paint(i, s) {
    const q = this.q, y = i * TILE, F = 224; q.fillStyle = s.bg; q.fillRect(0, y, W, TILE); q.textAlign = 'center'; q.textBaseline = 'middle';
    if (s === CANADA) { q.fillStyle = '#fff'; q.fillRect(56, y, 112, TILE); drawLeaf(q, 112, y + 66, 44, '#d52b1e'); }
    else { q.strokeStyle = s.fg; q.lineWidth = 6; q.strokeRect(8, y + 8, F - 16, TILE - 16); q.fillStyle = s.fg; q.font = font(60); q.font = font(Math.min(60, 60 * 180 / q.measureText(s.short).width)); q.fillText(s.short, F / 2, y + 68); }
    q.fillStyle = s.fg; const say = s === CANADA ? 'TRUE NORTH, STRONG AND FREE' : `GO ${s.name.toUpperCase()} GO!`; q.font = font(72); q.font = font(Math.min(72, 72 * 740 / q.measureText(say).width)); q.fillText(say, (F + W) / 2, y + 68);
    q.fillStyle = s.fg; q.fillRect(F, y, 5, TILE); q.fillRect(W - 6, y, 6, TILE); this.map.needsUpdate = true;
  }

  * build() {
    for (let i = 0; i < 10; i++) this.paint(i, this.who(i));
    { const q = this.q, y = 10 * TILE; q.fillStyle = '#c8102e'; q.fillRect(0, y, W, TILE); q.fillStyle = '#fff3dc'; q.font = font(84); q.fillText('YOU MADE IT TO VANCOUVER, EH!', W / 2, y + 68, W - 90); }
    yield;
    // fans: arms up, shirts in the school's colour
    for (let k = 0; k < LOOKS; k++) {
      const p = M.human(rng(4100 + k * 31), { season: 'summer', top: '#ff00fe', hat: k === 1 ? 'cap' : undefined }), shirt = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, name: 'paint shirt' }), hit = new THREE.Color('#ff00fe');
      p.traverse((o) => { if (o.isMesh && o.material.color?.getHex() === hit.getHex()) o.material = shirt; });
      const body = new THREE.Group(), [L, R] = p.userData.arms, legs = p.userData.legs; body.add(p);
      yield* defineAnimated(`fan:${k}`, body, (u) => {
        const a = u * Math.PI * 2, up = Math.max(0, Math.sin(a)), s = Math.sin(a * 2);
        p.position.y = up * 0.26; p.rotation.z = Math.sin(a) * 0.05;
        L.rotation.set(-2.75 + s * 0.22, 0, k === 2 ? 0.5 + s * 0.3 : 0.25); R.rotation.set(k === 2 ? -2.75 - s * 0.22 : -2.5, 0, -0.18 - Math.sin(a) * 0.14);
        for (const [i, l] of legs.entries()) { l.rotation.x = -0.35 * (1 - up) * 0.5; l.userData.shin.rotation.x = 0.35 * (1 - up) + (i ? up * 0.5 : 0); }
      }, 10, { view: 170 });
      yield;
    }
    // where everybody stands
    const r = rng(777), spots = [], put = (s, d, y, face, school, rank) => { toWorld(s, d, _w); spots.push({ x: _w.x, y, z: _w.z, ry: _w.h + face, school, rank, k: (r() * LOOKS) | 0, ph: r(), sp: 0.85 + r() * 0.45, flag: r() < 0.42, size: 0.95 + r() * 0.12 }); };
    for (let i = 0; i < 10; i++) for (let row = 0; row < ROWS; row++) for (let s = 1.2; s < SECTION - 1.6; s += 1.25 + r() * 0.5) if (r() < 0.9) put(FINISH_S + 8 + (i % 5) * SECTION + s, (i < 5 ? -1 : 1) * (D0 + 0.55 + row * DEEP), 0.16 + row * RISE, (i < 5 ? 1 : -1) * -Math.PI / 2 + (r() - 0.5) * 0.7, i, r());
    for (let row = 0; row < END_ROWS; row++) for (let d = -12; d < 12.2; d += 1.2 + r() * 0.4) put(END_S + 0.6 + row * DEEP, d, 0.16 + row * RISE, Math.PI + (r() - 0.5) * 0.5, Math.min(9, Math.floor((d + 12) / 2.45)), r());
    this.spots = spots; yield;
    this.stands(); yield; this.flags(spots.filter((p) => p.flag)); yield; this.confetti();
    { // the harbour behind it all
      const f = frame(TOTAL), sea = new THREE.Mesh(new THREE.PlaneGeometry(3200, 1500).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2f6f8f', roughness: 0.25, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
      sea.position.set(f.x + f.fx * 790, 0.02, f.z + f.fz * 790); sea.rotation.y = f.h; this.root.add(sea);
      const pier = M.sailsPier(); pier.position.set(f.x + f.fx * 150 + f.rx * 85, 0, f.z + f.fz * 150 + f.rz * 85); pier.rotation.y = f.h; this.root.add(pier);
    }
    this.ready = true;
  }

  stands() {
    const geos = [], signs = [], m = new THREE.Matrix4(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), qn = new THREE.Quaternion();
    const box = (w, h, l, s, d, y, ry = 0) => { toWorld(s, d, _w); const g = new THREE.BoxGeometry(w, h, l); g.deleteAttribute('uv'); geos.push(g.applyMatrix4(m.compose(v.set(_w.x, y, _w.z), qn.setFromEuler(e.set(0, _w.h + ry, 0)), one))); };
    // u0..u1 of strip i on a board w by h, its face turned by `ry` from the direction of travel
    const sign = (i, w, h, s, d, y, ry) => { toWorld(s, d, _w); const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, i === 10 ? uv.getX(k) : (230 + uv.getX(k) * (W - 230)) / W, 1 - (i + 1 - uv.getY(k)) / 11); signs.push(g.applyMatrix4(m.compose(v.set(_w.x, y, _w.z), qn.setFromEuler(e.set(0, _w.h + ry, 0)), one))); };
    for (let i = 0; i < 10; i++) {
      const side = i < 5 ? -1 : 1, s = FINISH_S + 8 + (i % 5) * SECTION + SECTION / 2, L = SECTION - 1, face = side * Math.PI / 2, out = D0 + ROWS * DEEP + 0.15;
      for (let row = 1; row < ROWS; row++) box(DEEP, row * RISE, L, s, side * (D0 + (row + 0.5) * DEEP), 0.16 + row * RISE / 2);
      box(0.12, 1.02, L, s, side * (D0 - 0.35), 0.66); sign(i, 8.4, 0.98, s - 9.6, side * (D0 - 0.43), 0.67, face); sign(i, 8.4, 0.98, s, side * (D0 - 0.43), 0.67, face); sign(i, 8.4, 0.98, s + 9.6, side * (D0 - 0.43), 0.67, face);
      for (const o of [-9, 0, 9]) box(0.16, 6.1, 0.16, s + o, side * out, 3.05); box(0.12, 2.5, 21, s, side * out, 5.2); sign(i, 20.4, 2.3, s, side * (out - 0.08), 5.2, face);
    }
    for (let row = 1; row < END_ROWS; row++) box(25, row * RISE, DEEP, END_S + (row + 0.5) * DEEP, 0, 0.16 + row * RISE / 2);
    box(25, 1.02, 0.12, END_S - 0.35, 0, 0.66); for (let k = 0; k < 3; k++) sign([3, 9, 6][k], 8, 0.98, END_S - 0.43, (k - 1) * 8.2, 0.67, Math.PI);
    const back = END_S + END_ROWS * DEEP + 0.4; for (const d of [-13, 13]) box(0.5, 12.6, 0.5, back, d, 6.3); box(28, 4, 0.3, back, 0, 10.2); sign(10, 27.4, 3.5, back - 0.2, 0, 10.2, Math.PI);
    const steel = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: '#b9c0c6', roughness: 0.6, metalness: 0.2 })), board = new THREE.Mesh(mergeGeometries(signs), new THREE.MeshBasicMaterial({ map: this.map })); steel.receiveShadow = true; this.root.add(steel, board);
    for (const g of [...geos, ...signs]) g.dispose();
  }

  flags(spots) {
    const cloth = new THREE.PlaneGeometry(1.75, 1, 8, 1).translate(0.875, 2.85, 0), pole = new THREE.CylinderGeometry(0.022, 0.022, 1.6, 5).translate(0, 2.6, 0);
    { const u = pole.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, -1, 0); }
    const geo = mergeGeometries([cloth, pole]), n = spots.length, m = new THREE.InstancedMesh(geo, null, n), at = new Float32Array(n * 3), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), v = new THREE.Vector3();
    spots.sort((a, b) => a.rank - b.rank); this.flagRank = spots.map((p) => p.rank);
    spots.forEach((p, i) => { m.setMatrixAt(i, M4.compose(v.set(p.x + Math.sin(p.ry) * 0.12 - Math.cos(p.ry) * 0.28, p.y, p.z + Math.cos(p.ry) * 0.12 + Math.sin(p.ry) * 0.28), q.setFromAxisAngle(up, p.ry), sc.setScalar(p.size))); at.set([p.school, p.ph, p.sp], i * 3); });
    geo.setAttribute('aFlag', new THREE.InstancedBufferAttribute(at, 3));
    const mat = new THREE.MeshBasicMaterial({ map: this.map, side: THREE.DoubleSide, fog: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.ft = this.time;
      s.vertexShader = 'uniform float ft; attribute vec3 aFlag; varying float vShade; varying float vPole;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvPole = uv.x < -0.5 ? 1.0 : 0.0; vMapUv = vec2(uv.x * 224.0 / 1024.0, 1.0 - (aFlag.x + 1.0 - uv.y) / 11.0);')
        .replace('#include <begin_vertex>', `vec3 transformed = position; { float t = (ft * aFlag.z + aFlag.y) * 6.2832, x = vPole > 0.5 ? 0.0 : uv.x, p = x * 7.0 - ft * 9.0 - aFlag.y * 20.0;
          transformed.z += sin(p) * 0.17 * x; transformed.y -= x * x * 0.12; vShade = 0.92 + 0.2 * cos(p) * min(1.0, x * 3.0);
          float a = sin(t * 0.5 + aFlag.y * 9.0) * 0.32, c = cos(a), n = sin(a); vec2 o = transformed.xy - vec2(0.0, 1.9); transformed.xy = vec2(o.x * c - o.y * n, o.x * n + o.y * c) + vec2(0.0, 1.9 + max(0.0, sin(t)) * 0.26); }`);
      s.fragmentShader = 'varying float vShade; varying float vPole;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (vPole > 0.5) diffuseColor.rgb = vec3(0.86, 0.8, 0.7); diffuseColor.rgb *= vShade;');
    };
    m.material = mat; m.frustumCulled = false; this.root.add(m); this.flagMesh = m;
  }

  confetti() {
    const n = 260, geo = new THREE.PlaneGeometry(0.13, 0.2), at = new Float32Array(n * 4), col = new Float32Array(n * 3), r = rng(5), C = ['#ffc93c', '#e01b34', '#fff3dc', '#2a9d8f', '#3f7fd0'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) { at.set([r(), r(), r(), r()], i * 4); const c = C[i % 5]; col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    const u = (this.conf = { ft: this.time, on: { value: 0 }, mid: { value: new THREE.Vector3() } });
    const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `uniform float ft, on; uniform vec3 mid; attribute vec4 aAt; attribute vec3 aCol; varying vec3 vC;
      void main() { float t = ft * (0.8 + aAt.w * 0.6), a = t * 3.0 + aAt.x * 40.0, b = t * 2.1 + aAt.y * 40.0; vec3 p = position; p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xz;
        vec3 o = vec3((aAt.x - 0.5) * 30.0 + sin(t + aAt.w * 9.0) * 0.8, mod(aAt.y * 13.0 - t * 1.5, 13.0), (aAt.z - 0.5) * 30.0); vC = aCol * (0.75 + 0.25 * abs(cos(a)));
        gl_Position = projectionMatrix * viewMatrix * vec4(mid + o + p * on, 1.0); }`, fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }' });
    const m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4()); m.frustumCulled = false; m.visible = false; this.root.add(m); this.paper = m;
  }

  // the race is over: start the party
  start() { this.t = 0; }
  draw(dt, time, R, finished, camera, dyn, q) {
    const on = this.ready && R.s > FINISH_S - 420; this.root.visible = on; if (!on) return; this.time.value = time; if (finished) this.t += dt;
    let n = this.flagRank.findIndex((k) => k > q.crowd); this.flagMesh.count = n < 0 ? this.flagRank.length : n;
    const cx = camera.position.x, cz = camera.position.z, fx = -camera.matrixWorld.elements[8], fz = -camera.matrixWorld.elements[10];
    for (const p of this.spots) {
      if (p.rank > q.crowd && !(p.rank < 0.55 && finished)) continue; const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 > 28900 || (d2 > 100 && dx * fx + dz * fz < 0)) continue;
      if (!p.h) { const pr = getProto(`fan:${p.k}`); if (!pr) continue; p.h = makeHandle(pr, 0xffffff, p.ph, p.sp); const c = Math.cos(p.ry) * p.size, s = Math.sin(p.ry) * p.size; p.h.m.set([c, 0, -s, 0, 0, p.size, 0, 0, s, 0, c, 0, p.x, p.y, p.z, 1]); }
      const w = this.who(p.school); if (p.of !== w) { p.of = w; const c = _c.set(w.bg); p.h.extra[0] = c.r; p.h.extra[1] = c.g; p.h.extra[2] = c.b; } // shirts in the school's colour
      dyn.addOne(p.h, d2, q);
    }
    const party = finished && this.t > 0.2; this.paper.visible = party; if (party) { this.conf.on.value = Math.min(1, this.t); toWorld(R.s, 0, _w); this.conf.mid.value.set(_w.x, 0, _w.z); }
  }
  // the camera swings round the truck, so the crowd is all around it
  camera(cam, R, aside) {
    const k = ease((this.t - 1.6) / 3.2); if (k <= 0) return; toWorld(R.s, R.d, _w);
    const tall = innerHeight > innerWidth, a = k * 2.5 + Math.sin(Math.max(0, this.t - 4.8) * 0.16) * 0.75, rad = tall ? 10.5 : 9, x = _w.x - Math.sin(_w.h + a) * rad, z = _w.z - Math.cos(_w.h + a) * rad;
    _p.copy(cam.position).lerp(_v.set(x, 2.5, z), k); cam.position.copy(_p);
    const rx = -Math.cos(_w.h + a) * aside, rz = Math.sin(_w.h + a) * aside; cam.getWorldDirection(_v).multiplyScalar(14).add(_p).lerp(_l.set(_w.x + rx, 1.75, _w.z + rz), k); cam.lookAt(_v);
    const fov = cam.fov + (62 - cam.fov) * k; if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
const _c = new THREE.Color(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _l = new THREE.Vector3();
