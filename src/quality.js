// Graphics quality: three fixed presets plus Auto. Auto picks a preset from a short start-up test, then
// trims resolution, edges and shadows while you play, in every mode. Nothing here touches traffic, hazards or physics.
export const PRESETS = {
  performance: { dpr: 1, scaleMin: 0.6, shadowSize: 1024, shadowDist: 34, view: 380, entityView: 260, lod: 0.6, particles: 350, crowd: 0.35, bloom: false, ao: false, msaa: 2, shadowEvery: 2 },
  balanced: { dpr: 1.35, scaleMin: 0.6, shadowSize: 1536, shadowDist: 46, view: 500, entityView: 320, lod: 0.85, particles: 700, crowd: 0.7, bloom: true, ao: false, msaa: 4, shadowEvery: 1 },
  ultra: { dpr: 2, scaleMin: 0.6, shadowSize: 2048, shadowDist: 60, view: 600, entityView: 360, lod: 1, particles: 1200, crowd: 1, bloom: true, ao: true, msaa: 4, shadowEvery: 1 },
};
const ORDER = ['performance', 'balanced', 'ultra'];
// [share of the resolution, samples for smooth edges, shadows redrawn every so many frames, share of the detail distance,
// effects: 2 all, 1 without the soft corner shading, 0 none], from the best picture to the fastest
const STEPS = [[1, 8, 1, 1, 2], [1, 2, 1, 1, 2], [0.85, 2, 2, 1, 1], [0.72, 2, 2, 0.9, 1], [0.6, 2, 2, 0.8, 0]];
const KEY = 'ddd_quality';

export class Quality {
  constructor(touch) {
    let m = null; try { m = localStorage.getItem(KEY); } catch { /* private mode */ }
    this.mode = m === 'auto' || PRESETS[m] ? m : 'auto';
    this.tier = this.mode === 'auto' ? (touch ? 'performance' : 'balanced') : this.mode;
    this.touch = touch;
    this.listeners = []; this.q = { ...PRESETS[this.tier] }; this.trim(0);
    this.resetStats(); this.upWait = 10; this.lastUp = -99; this.clock = 0;
  }
  onChange(f) { this.listeners.push(f); }
  setMode(m) { this.mode = m; try { localStorage.setItem(KEY, m); } catch { /* private mode */ } this.setTier(m === 'auto' ? this.tier : m, true); this.trim(0); this.upWait = 10; this.resetStats(); }
  setTier(t, force) { if (t === this.tier && !force) return; this.tier = t; Object.assign(this.q, PRESETS[t]); for (const f of this.listeners) f(this.q, t); }
  // ms: cost of one full frame measured behind the loading screen
  assess(ms) {
    if (this.mode !== 'auto') return;
    this.setTier(ms < (this.touch ? 6 : 7) ? (this.touch ? 'balanced' : 'ultra') : ms < 15 ? 'balanced' : 'performance');
  }
  resetStats() { this.n = 0; this.t = 0; this.slow = 0; this.badWindows = 0; this.good = 0; }
  // how far the picture is trimmed right now: 0 = everything the preset offers
  trim(k) { this.step = k; const [scale, msaa, shadows, lod, fx] = STEPS[k]; this.fx = fx; this.q.lod = PRESETS[this.tier].lod * lod; this.scale = Math.max(scale, this.q.scaleMin); this.msaa = msaa; this.shadowEvery = shadows; }

  // Called once per displayed frame with the real time since the previous one. A smooth ride comes before a sharp picture in
  // every mode, also the ones picked by hand: those keep their view distance and effects, Auto may also change the preset.
  frame(dt) {
    this.clock += dt;
    if (dt > 0.25) return; // tab switches are not slow frames
    this.n++; this.t += dt; if (dt > 1 / 45) this.slow++;
    if (this.t < 0.8) return;
    const avg = this.t / this.n, slowShare = this.slow / this.n;
    this.n = 0; this.t = 0; this.slow = 0;
    // down after two slow windows (or one very slow one), up only after a long good stretch, and each failed attempt
    // to go up doubles the wait before the next one
    if (avg > 1 / 53 || slowShare > 0.2) {
      this.good = 0;
      if (++this.badWindows < 2 && avg < 1 / 40) return;
      this.badWindows = 0;
      if (this.clock - this.lastUp < 6) this.upWait = Math.min(240, this.upWait * 2);
      if (this.step < STEPS.length - 1) this.trim(Math.min(STEPS.length - 1, this.step + (avg > 1 / 38 ? 2 : 1)));
      else if (this.mode === 'auto') { const i = ORDER.indexOf(this.tier); if (i > 0) { this.setTier(ORDER[i - 1]); this.trim(1); } }
    } else {
      this.badWindows = 0; this.good += 0.8;
      if (avg < 1 / 57 && this.good >= this.upWait && this.step > 0) { this.good = 0; this.lastUp = this.clock; this.trim(this.step - 1); }
    }
  }
}
