// Rain, snow, falling leaves and blossom: one instanced mesh whose particles are moved entirely by the
// vertex shader. The four kinds cross-fade, so a season change never swaps or uploads anything.
import * as THREE from 'three';
const KINDS = ['rain', 'snow', 'leaves', 'blossom'];
export class Weather {
  constructor(scene, max = 1200) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(max * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = max;
    this.amount = new THREE.Vector4(); this.max = max; this.offset = new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, amt: { value: this.amount }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, light: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float time; uniform vec4 amt; uniform vec3 cam, vel; varying vec2 vP; varying vec4 vC; varying float vK;
        void main(){
          float tot = amt.x + amt.y + amt.z + amt.w, pick = fract(seed.w * 7.31) * max(tot, 0.001);
          float k = pick < amt.x ? 0.0 : pick < amt.x + amt.y ? 1.0 : pick < amt.x + amt.y + amt.z ? 2.0 : 3.0; vK = k;
          float fall = k < 0.5 ? 26.0 : k < 1.5 ? 4.0 : 2.0; vec3 box = vec3(56.0, 26.0, 56.0);
          vec3 p = seed.xyz * box; p.y -= time * fall * (0.8 + 0.4 * seed.w); p.xz += k < 0.5 ? vec2(time * 1.5) : vec2(sin(time * 0.9 + seed.w * 40.0), cos(time * 0.7 + seed.x * 40.0)) * 1.2 + time * vec2(1.4, 0.6);
          vec3 o = cam + vec3(0.0, 6.0, 0.0); p = mod(p - o + box * 0.5, box) - box * 0.5 + o;
          vec4 mv = viewMatrix * vec4(p, 1.0); vec2 q = position.xy; vP = q;
          if (k < 0.5) { vec3 dir = normalize((viewMatrix * vec4(vec3(1.5, -26.0, 1.5) - vel * 0.6, 0.0)).xyz); vec2 d2 = normalize(dir.xy + vec2(1e-4)); mv.xyz += dir * q.y * 0.9; mv.xy += vec2(-d2.y, d2.x) * q.x * 0.014; }
          else { float a = time * (k > 1.5 ? 3.0 : 0.4) * (seed.w - 0.5) + seed.x * 6.28; float sz = k < 1.5 ? 0.07 + seed.w * 0.06 : k < 2.5 ? 0.2 : 0.11; vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; if (k > 1.5) r.x *= 0.35 + 0.65 * abs(sin(time * 2.0 + seed.y * 20.0)); mv.xy += r * sz; }
          vec3 leaf = mix(vec3(0.72, 0.16, 0.03), vec3(0.9, 0.5, 0.06), seed.y);
          vC = k < 0.5 ? vec4(0.75, 0.83, 0.9, 0.34) : k < 1.5 ? vec4(1.0, 1.0, 1.0, 0.85) : k < 2.5 ? vec4(leaf, 1.0) : vec4(1.0, 0.7, 0.8, 0.95);
          vC.a *= step(seed.w, tot) * smoothstep(1.0, 3.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; varying float vK; uniform float light;
        void main(){ float a = 1.0; if (vK > 0.5) { float r = length(vP * (vK > 1.5 ? vec2(1.5, 1.0) : vec2(1.0))); a = vK > 1.5 ? step(r, 0.5) : smoothstep(0.5, 0.1, r); } else a = 1.0 - abs(vP.x) * 1.6; if (a * vC.a < 0.02) discard; gl_FragColor = vec4(vC.rgb * light, vC.a * a); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh);
  }
  // kind: what this stretch of road wants; fades there over a couple of seconds
  update(dt, kind, strength, count, camPos, vel, light) {
    let any = 0; const a = this.amount, k = Math.min(1, dt * 0.6);
    KINDS.forEach((n, i) => { const v = a.getComponent(i), t = n === kind ? strength : 0; a.setComponent(i, v + (t - v) * k); any += a.getComponent(i); });
    this.mesh.visible = any > 0.01; if (!this.mesh.visible) return;
    const u = this.mat.uniforms; u.time.value += dt; u.cam.value.copy(camPos); u.vel.value.copy(vel); u.light.value = light;
    this.mesh.geometry.instanceCount = Math.min(this.max, count);
  }
}
