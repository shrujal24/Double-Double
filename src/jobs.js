// Work that must not happen in one frame (building streets, landmarks, prototypes) is written as
// generator functions and run here in small slices inside a per-frame time budget.
const LATER = 40; // work with this priority or a higher number can wait
export class JobQueue {
  constructor() { this.jobs = []; this.lastMs = 0; this.worstStep = 0; this.bank = 0; }
  // prio: lower runs first. key: a job already queued under the same key is not queued twice.
  add(key, prio, gen, done) {
    if (this.jobs.some((j) => j.key === key)) return;
    this.jobs.push({ key, prio, it: gen(), done });
    this.jobs.sort((a, b) => a.prio - b.prio);
  }
  reprioritise(fn) { for (const j of this.jobs) j.prio = fn(j); this.jobs.sort((a, b) => a.prio - b.prio); }
  raise(key, prio) { const j = this.jobs.find((q) => q.key === key); if (j && j.prio > prio) { j.prio = prio; this.jobs.sort((a, b) => a.prio - b.prio); } }
  has(key) { return this.jobs.some((j) => j.key === key); }
  cancel(pred) { this.jobs = this.jobs.filter((j) => !pred(j.key)); }
  // calm: milliseconds a frame, on average, for work that can wait (places far ahead, clothes for later seasons). One of its
  // steps can take longer than a frame has to spare, so after each one it stays away until that time is paid back.
  run(budgetMs, calm = Infinity) {
    const t0 = performance.now(); let t = t0; this.bank = Math.min(0, this.bank + calm) || 0;
    while (this.jobs.length) {
      const j = this.jobs[0], waits = calm !== Infinity && j.prio >= LATER; if (waits && (this.bank < 0 || t > t0)) break;
      const r = j.it.next(), n = performance.now(); if (waits) this.bank -= n - t;
      if (n - t > this.worstStep) this.worstStep = n - t;
      t = n;
      if (r.done) { this.jobs.shift(); if (j.done) j.done(r.value); }
      if (t - t0 >= budgetMs) break;
    }
    this.lastMs = t - t0;
  }
  finish(key) { // run one job to the end now (last resort: the road ahead is missing)
    const i = this.jobs.findIndex((j) => j.key === key); if (i < 0) return;
    const j = this.jobs[i]; let r; do r = j.it.next(); while (!r.done);
    this.jobs.splice(i, 1); if (j.done) j.done(r.value);
  }
}
