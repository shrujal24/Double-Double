// Developer-only performance overlay. Open the game with ?debug or press F3. Costs nothing when off.
const N = 600;
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))] || 0;
export class Profiler {
  constructor(renderer) {
    this.r = renderer; this.on = /[?&]debug\b/.test(location.search);
    this.ft = new Float32Array(N); this.i = 0; this.cpu = {}; this.t0 = {}; this.gpu = 0; this.stalls = []; this.programs = 0; this.heapDrops = 0; this.lastHeap = 0; this.uiT = 0;
    const gl = renderer.getContext(); this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = [];
    addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); this.on = !this.on; if (this.el) this.el.style.display = this.on ? '' : 'none'; } });
  }
  begin(k) { this.t0[k] = performance.now(); }
  end(k) { const ms = performance.now() - this.t0[k]; this.cpu[k] = (this.cpu[k] ?? ms) * 0.92 + ms * 0.08; return ms; }
  gpuBegin() { if (!this.on || !this.ext || this.q) return; this.q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); }
  gpuEnd() {
    if (this.q) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.queries.push(this.q); this.q = null; }
    while (this.queries.length && this.gl.getQueryParameter(this.queries[0], this.gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.queries.shift(); if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.gpu = this.gpu * 0.9 + (this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6) * 0.1; this.gl.deleteQuery(q);
    }
  }
  frame(ms, info) {
    this.ft[this.i++ % N] = ms;
    if (!this.on) return;
    if (ms > 40) { this.stalls.push(`${ms.toFixed(0)} ms at ${info.s | 0} m${info.programs > this.programs ? ' (shader)' : ''}`); if (this.stalls.length > 5) this.stalls.shift(); }
    this.programs = info.programs;
    const mem = performance.memory; if (mem) { if (mem.usedJSHeapSize < this.lastHeap - 4e6) this.heapDrops++; this.lastHeap = mem.usedJSHeapSize; }
    if ((this.uiT += ms) < 400) return; this.uiT = 0;
    if (!this.el) { this.el = document.createElement('pre'); this.el.id = 'debugPanel'; document.body.appendChild(this.el); }
    const a = Array.from(this.ft.subarray(0, Math.min(this.i, N))).sort((x, y) => x - y), avg = a.reduce((x, y) => x + y, 0) / a.length;
    const slow = a.slice(Math.floor(a.length * 0.99)), low = slow.reduce((x, y) => x + y, 0) / slow.length;
    this.el.textContent = `FPS avg ${(1000 / avg).toFixed(0)}  1% low ${(1000 / low).toFixed(0)}
frame med ${pct(a, 0.5).toFixed(1)}  p95 ${pct(a, 0.95).toFixed(1)} ms
GPU ${this.ext ? this.gpu.toFixed(1) + ' ms' : 'n/a'}  tier ${info.tier} x${info.scale.toFixed(2)}
CPU ${Object.entries(this.cpu).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  ')}
draws ${info.calls}  tris ${(info.tris / 1000).toFixed(0)}k  instances ${info.instances}
geo ${info.geometries}  tex ${info.textures}  programs ${info.programs}
heap ${mem ? (mem.usedJSHeapSize / 1e6).toFixed(0) + ' MB' : 'n/a'}  GC ${this.heapDrops}  jobs ${info.jobs}  worst step ${info.worst.toFixed(1)} ms
stalls: ${this.stalls.join(' | ') || 'none'}`;
  }
}
