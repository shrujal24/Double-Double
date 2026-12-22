// Graphics quality: three fixed presets plus Auto. Auto picks a preset from a short start-up test, then
// trims the internal 3D resolution while you play. Nothing here touches traffic, hazards or physics.
export const PRESETS = {
  performance: { dpr: 1, scaleMin: 0.6, shadowSize: 1024, shadowDist: 34, view: 380, entityView: 260, lod: 0.6, particles: 350, crowd: 0.35, bloom: false, ao: false, msaa: 2, shadowEvery: 2 },
  balanced: { dpr: 1.35, scaleMin: 0.6, shadowSize: 1536, shadowDist: 46, view: 500, entityView: 320, lod: 0.85, particles: 700, crowd: 0.7, bloom: true, ao: false, msaa: 4, shadowEvery: 1 },
  ultra: { dpr: 2, scaleMin: 0.7, shadowSize: 2048, shadowDist: 60, view: 620, entityView: 360, lod: 1.25, particles: 1200, crowd: 1, bloom: true, ao: true, msaa: 4, shadowEvery: 1 },
};
const ORDER = ['performance', 'balanced', 'ultra'];
const KEY = 'ddd_quality';

export class Quality {
  constructor(touch) {
    let m = null; try { m = localStorage.getItem(KEY); } catch { /* private mode */ }
    this.mode = m === 'auto' || PRESETS[m] ? m : 'auto';
    this.tier = this.mode === 'auto' ? (touch ? 'performance' : 'balanced') : this.mode;
    this.touch = touch;
    this.scale = 1; this.listeners = [];
    this.q = { ...PRESETS[this.tier] };
    this.resetStats(); this.upWait = 8; this.lastUp = -99; this.clock = 0;
  }
  onChange(f) { this.listeners.push(f); }
  setMode(m) { this.mode = m; try { localStorage.setItem(KEY, m); } catch { /* private mode */ } this.scale = 1; this.setTier(m === 'auto' ? this.tier : m, true); this.resetStats(); }
  setTier(t, force) { if (t === this.tier && !force) return; this.tier = t; Object.assign(this.q, PRESETS[t]); for (const f of this.listeners) f(this.q, t); }
  // ms: cost of one full frame measured behind the loading screen
  assess(ms) {
    if (this.mode !== 'auto') return;
    this.setTier(ms < (this.touch ? 6 : 7) ? (this.touch ? 'balanced' : 'ultra') : ms < 15 ? 'balanced' : 'performance');
  }
  resetStats() { this.n = 0; this.t = 0; this.slow = 0; this.late = 0; this.badWindows = 0; }

  // called once per displayed frame with the real time since the previous one
  frame(dt) {
    this.clock += dt;
    if (this.mode !== 'auto' || dt > 0.25) return; // tab switches are not slow frames
    this.n++; this.t += dt; if (dt > 1 / 48) this.slow++;
    if (this.t < 1.5) return;
    const avg = this.t / this.n, slowShare = this.slow / this.n;
    this.n = 0; this.t = 0; this.slow = 0;
    // hysteresis: down after two bad windows, up only after a long good stretch, and each failed attempt
    // to go up doubles the wait before the next one
    if (avg > 1 / 52 || slowShare > 0.25) {
      this.good = 0;
      if (++this.badWindows < 2) return;
      this.badWindows = 0;
      if (this.clock - this.lastUp < 6) this.upWait = Math.min(120, this.upWait * 2);
      if (this.scale > this.q.scaleMin + 0.01) this.scale = Math.max(this.q.scaleMin, this.scale - (avg > 1 / 35 ? 0.2 : 0.1));
      else { const i = ORDER.indexOf(this.tier); if (i > 0) { this.scale = 0.85; this.setTier(ORDER[i - 1]); } }
    } else {
      this.badWindows = 0; this.good = (this.good || 0) + 1.5;
      if (avg < 1 / 57 && this.good >= this.upWait && this.scale < 1) { this.good = 0; this.lastUp = this.clock; this.scale = Math.min(1, this.scale + 0.1); }
    }
  }
}
