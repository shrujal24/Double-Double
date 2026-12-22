// Post-processing: one HDR scene target, optional bloom and ambient occlusion, then a single grading pass.
// The 3D picture can be rendered smaller than the screen, and the HUD, being HTML, always stays sharp. The target gets the
// smaller size itself: smoothing edges costs a copy of the whole target every frame, however little of it is drawn.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.size = new THREE.Vector2(1, 1); this.uvs = new THREE.Vector2(1, 1);
    this.bright = pass({ t: { value: null }, uvs: { value: this.uvs }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 uvs; uniform vec2 px; varying vec2 vUv;
      vec3 b(vec2 u){ vec3 c = min(texture2D(t, min(u, uvs - px)).rgb, vec3(12.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(1.0, 2.2, l); }
      void main(){ vec2 u = vUv * uvs; gl_FragColor = vec4((b(u + px * vec2(-1., -1.)) + b(u + px * vec2(1., -1.)) + b(u + px * vec2(-1., 1.)) + b(u + px)) * 0.25, 1.0); }`);
    this.blur = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
    this.aoMat = pass({ tD: { value: null }, uvs: { value: this.uvs }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(0.3, 4000) }, proj: { value: new THREE.Vector2() } }, `
      uniform sampler2D tD; uniform vec2 uvs, px, nf, proj; varying vec2 vUv;
      float z(vec2 u){ float d = texture2D(tD, clamp(u, vec2(0.0), uvs - px)).r; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){
        vec2 u = vUv * uvs; float c = z(u); if (c > 90.0) { gl_FragColor = vec4(1.0); return; }
        float rad = clamp(0.55 * proj.y / c, 0.004, 0.09), occ = 0.0;
        float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        float dx = (z(u + vec2(px.x, 0.0)) - z(u - vec2(px.x, 0.0))) * 0.5, dy = (z(u + vec2(0.0, px.y)) - z(u - vec2(0.0, px.y))) * 0.5;
        for (int i = 0; i < 10; i++) {
          float r = (float(i) + 0.6) / 10.0; a += 2.39996; vec2 o = vec2(cos(a), sin(a) * proj.x) * rad * r * uvs;
          float expect = c + clamp(dx * o.x / px.x, -1.5, 1.5) + clamp(dy * o.y / px.y, -1.5, 1.5);
          float diff = expect - z(u + o); occ += smoothstep(0.03, 0.35, diff) * (1.0 - smoothstep(0.6, 1.8, diff));
        }
        gl_FragColor = vec4(vec3(1.0 - occ / 10.0 * 0.95 * (1.0 - smoothstep(50.0, 90.0, c))), 1.0);
      }`);
    this.out = pass({ t: { value: null }, tB: { value: null }, tB2: { value: null }, tA: { value: null }, bloom: { value: 0 }, ao: { value: 0 }, uvs: { value: this.uvs }, px: { value: new THREE.Vector2() }, time: { value: 0 }, boost: { value: 0 }, res: { value: this.size }, warm: { value: 1 }, sharp: { value: 0 }, expo: { value: 1 } }, `
      uniform sampler2D t, tB, tB2, tA; uniform float bloom, ao, time, boost, warm, sharp, expo; uniform vec2 uvs, px, res; varying vec2 vUv;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // AgX-like curve: keeps highlights from clipping and colours from going neon
      vec3 tone(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 S(vec2 u){ return texture2D(t, clamp(u, px * 0.5, uvs - px)).rgb; }
      void main(){
        vec2 c = vUv - 0.5; vec2 u = vUv * uvs; vec3 col = S(u);
        if (boost > 0.01) { float w = dot(c, c) * boost; for (int i = 1; i < 6; i++) col += S((vUv - c * float(i) * 0.022 * w * 2.0) * uvs); col /= 6.0; }
        else if (sharp > 0.0) { vec3 n = S(u + vec2(px.x, 0.)) + S(u - vec2(px.x, 0.)) + S(u + vec2(0., px.y)) + S(u - vec2(0., px.y)); col = max(vec3(0.0), col + clamp((col * 4.0 - n) * sharp, -0.15, 0.15)); }
        if (ao > 0.0) { float a = texture2D(tA, vUv).r; col *= mix(1.0, a, ao); }
        if (bloom > 0.0) col += (texture2D(tB, vUv).rgb * 0.6 + texture2D(tB2, vUv).rgb * 0.7) * bloom;
        col = tone(col * expo);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, 1.1);
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
        col += vec3(0.022, 0.01, -0.012) * warm * smoothstep(0.35, 1.0, l);
        col = mix(col, col * vec3(0.94, 1.0, 1.06), (1.0 - l) * 0.35);
        col *= 1.0 - dot(c, c) * 0.38;
        vec3 o = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
        o += (hash(vUv * res + fract(time) * 311.0) - 0.5) * 0.022; // a hint of film grain, also hides banding
        gl_FragColor = vec4(o, 1.0);
      }`);
    // 32 bits a dot instead of 64 where the graphics card can draw to it: half the memory traffic, no difference to see
    this.compact = !!renderer.getContext().getExtension('EXT_color_buffer_float');
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  // w, h: canvas pixels; q: quality preset
  configure(w, h, q) {
    const cap = Math.max(1, w), mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.dispose();
    this.w = cap; this.h = Math.max(1, h); this.q = q; this.size.set(w, h);
    this.fit(this.k || 1, Math.min(q.msaa, this.s ?? q.msaa));
    if (q.ao) { this.ao = mk(w / 2, h / 2, { type: THREE.UnsignedByteType }); }
    if (q.bloom) { this.b1 = mk(w / 4, h / 4); this.b2 = mk(w / 4, h / 4); this.b3 = mk(w / 16, h / 16); this.b4 = mk(w / 16, h / 16); }
  }
  // the target for the 3D picture: k = share of the screen's resolution, s = samples for smooth edges
  fit(k, s) {
    if (this.rt) { if (this.rt.depthTexture) this.rt.depthTexture.dispose(); this.rt.dispose(); }
    this.k = k; this.s = s; const w = Math.max(1, Math.floor(this.w * k)), h = Math.max(1, Math.floor(this.h * k));
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: this.compact ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: this.compact ? THREE.RGBFormat : THREE.RGBAFormat, samples: s });
    if (this.q.ao) this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  }
  dispose() { for (const k of ['rt', 'ao', 'b1', 'b2', 'b3', 'b4']) if (this[k]) { if (this[k].depthTexture) this[k].depthTexture.dispose(); this[k].dispose(); this[k] = null; } }
  run(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, scale, o) {
    const r = this.r, s = Math.min(this.q.msaa, o.msaa ?? 8); if (scale !== this.k || s !== this.s) this.fit(scale, s);
    const W = this.rt.width, H = this.rt.height;
    r.setRenderTarget(this.rt); r.render(scene, camera);
    const u = this.out.uniforms, auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const fx = o.fx ?? 2;
    if (this.q.bloom && fx > 0) {
      this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / W, 1 / H); this.run(this.bright, this.b1);
      const B = this.blur.uniforms;
      B.t.value = this.b1.texture; B.d.value.set(1 / this.b1.width, 0); this.run(this.blur, this.b2);
      B.t.value = this.b2.texture; B.d.value.set(0, 1 / this.b1.height); this.run(this.blur, this.b1);
      B.t.value = this.b1.texture; B.d.value.set(1.2 / this.b3.width, 0); this.run(this.blur, this.b3);
      B.t.value = this.b3.texture; B.d.value.set(0, 1.2 / this.b3.height); this.run(this.blur, this.b4);
      u.tB.value = this.b1.texture; u.tB2.value = this.b4.texture; u.bloom.value = 0.35;
    } else { u.tB.value = u.tB2.value = this.black; u.bloom.value = 0; }
    if (this.q.ao && fx > 1) {
      const A = this.aoMat.uniforms; A.tD.value = this.rt.depthTexture; A.px.value.set(1 / W, 1 / H); A.nf.value.set(camera.near, camera.far);
      A.proj.value.set(camera.aspect, 1 / Math.tan(camera.fov * Math.PI / 360) * 0.5); this.run(this.aoMat, this.ao);
      u.tA.value = this.ao.texture; u.ao.value = 0.75;
    } else { u.tA.value = this.black; u.ao.value = 0; }
    u.t.value = this.rt.texture; u.px.value.set(1 / W, 1 / H); u.time.value = o.time; u.boost.value = o.boost; u.warm.value = o.warm; u.expo.value = o.expo ?? 1; u.sharp.value = scale < 0.95 ? 0.16 : 0.07;
    this.run(this.out, null);
    r.shadowMap.autoUpdate = auto;
  }
}
