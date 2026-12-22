// University points: the maple coins picked up on the road, plus a bonus for reaching Vancouver. They are counted on this
// device and then saved online, for the player and the player's school together. Nothing is lost on the way: a race that is
// left, closed or cut off still gives its coins, and points that could not be sent yet wait here for the next visit.
import { racePoints, POINTS_A_DAY } from './schools.js';

const KEY = 'ddd_purse', GAP = 3300, SETTLE = 6000; // milliseconds between two saves (also in firestore.rules)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Purse {
  constructor(lb, schools, store) {
    this.lb = lb; this.schools = schools; this.store = store; this.listeners = []; this.coins = 0; this.done = 0; this.live = false; this.profile = null; this.sent = new Map();
    const run = this.data().run; // a race this page did not finish: the phone closed it, or it goes on in another tab
    if (run) setTimeout(() => { const now = this.data().run; if (!this.live && now?.at === run.at) { this.settle(); this.flush(); } }, SETTLE);
  }
  onChange(f) { this.listeners.push(f); f(this); }
  tell() { for (const f of this.listeners) f(this); }
  data() { let o; try { o = JSON.parse(this.store.getItem(KEY)); } catch { /* damaged: start again */ } return { run: o?.run || null, due: Array.isArray(o?.due) ? o.due : [] }; }
  keep(d) { this.store.setItem(KEY, JSON.stringify(d)); }

  // ---------- during a race ----------
  // coins: already in the purse when a race is carried on; those have been counted before
  start(coins = 0) { this.settle(); this.coins = this.done = coins; this.live = true; }
  save(time) { if (!this.live || this.coins === this.done) return; const d = this.data(); d.run = { coins: this.coins - this.done, time: Math.round(time * 100) / 100, at: Date.now() }; this.keep(d); }
  // the race is over, one way or another; returns what it was worth, or null for nothing
  end(finished, time) {
    if (!this.live) return null; this.save(time); this.live = false; const r = this.settle(finished ? { time } : null); this.tell(); return r;
  }
  settle(finish = null) {
    const d = this.data(), coins = d.run?.coins || 0; if (!coins && !finish) return null;
    const time = Math.round((finish?.time ?? d.run.time) * 100) / 100, r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), uid: this.lb.user?.uid || null, coins, bonus: finish ? racePoints(time) : 0, time, done: !!finish };
    this.keep({ run: null, due: [...d.due, r].slice(-40) }); return r;
  }

  // ---------- after a race ----------
  // points on this device that are not in the account yet
  get waiting() { const u = this.lb.user?.uid; return this.data().due.reduce((n, r) => n + (!r.uid || r.uid === u ? r.coins + r.bonus : 0), 0); }
  drop(id) { const d = this.data(); d.due = d.due.filter((r) => r.id !== id); this.keep(d); }
  // sends everything that waits, oldest first; gives back what happened to the race with this id
  async flush(id) {
    const before = this.busy; let mine; this.busy = (async () => { await before?.catch(() => {}); mine = await this.send(id); })(); await this.busy; return mine;
  }
  async send(id) {
    await this.lb.ready; const u = this.lb.user; if (!this.lb.online || !u) return { why: 'guest' };
    try {
      await this.schools.load().catch(() => {});
      for (const r of this.data().due.filter((r) => !r.uid || r.uid === u.uid)) {
        if (this.lb.user?.uid !== u.uid) break;
        const left = (this.last || 0) + GAP - Date.now(); if (left > 0) await wait(left);
        const out = await this.schools.bank(r); this.last = Date.now(); this.drop(r.id); if (out.profile) this.profile = out.profile; this.sent.set(r.id, out); this.tell();
      }
    } finally { this.tell(); }
    return this.sent.get(id) || { why: 'saved' };
  }
  async load() { const p = await this.schools.profile(); if (p) { this.profile = p; this.tell(); } }
}
export { POINTS_A_DAY };
