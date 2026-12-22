// Daily Drive: one special race a day. Everyone in Canada gets the same road, traffic, bridges and twist until midnight
// (Eastern standard time). The first finish of the day is the one that counts, and racing on days in a row builds a streak.
import { rng } from './track.js';

const DAY = 864e5, EAST = 5 * 36e5; // the same clock as in firestore.rules
export const today = (t = Date.now()) => Math.floor((t - EAST) / DAY);
export const nextIn = (t = Date.now()) => (today(t) + 1) * DAY + EAST - t;             // milliseconds until the next race
export const weekOf = (day = today()) => Math.floor((day + 3) / 7);                    // school seasons run Monday to Sunday
export const weekLeft = (t = Date.now()) => ((weekOf(today(t)) + 1) * 7 - 3) * DAY + EAST - t;
export const dayName = (day) => new Date(day * DAY).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const span = (ms) => { const m = Math.max(1, Math.ceil(ms / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d} d ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`; };

// `extra` adds things to the road; `kinds` it uses must be ones that already exist in the game
const every = (r, a, b, f) => ({ add, s0, s1 }) => { for (let s = s0 + 90; s < s1; s += a + r() * b) f(add, s, r); };
const lanes = [-6.6, -2.2, 2.2, 6.6], lane = (r) => lanes[(r() * 4) | 0];
export const TWISTS = [
  { id: 'geese', icon: '🪿', name: 'Goose Migration', about: 'The geese are heading south, and they are all on your road.', extra: (r) => every(r, 70, 50, (add, s) => { const l = lane(r), k = r() < 0.5 ? -1 : 1; for (let i = 0; i < 6; i++) add('goose', s + i * 1.4, l + (i % 2) * 1.2 - 0.6, { vd: 0.6 * k, honk: true }); }) },
  { id: 'ice', icon: '🧊', name: 'All Black Ice', about: 'It snows from Toronto to Vancouver. Steer early!', weather: 'snow', extra: (r) => every(r, 130, 90, (add, s) => add('ice', s, lane(r))) },
  { id: 'moving', icon: '🛋️', name: 'Moving Day', about: 'All of Canada moves today. Couches everywhere.', extra: (r) => every(r, 45, 45, (add, s) => add('couch', s, lane(r))) },
  { id: 'cones', icon: '🚧', name: 'Construction Season', about: 'There are more cones than road. Hit them in a row!', extra: (r) => every(r, 90, 60, (add, s) => { const l = lane(r); for (let i = 0; i < 9; i++) add('cone', s + i * 4, l + Math.sin(i * 0.6) * 1.1); }) },
  { id: 'bolts', icon: '⚡', name: 'Lightning Round', about: 'Boost bolts every few metres. Hold on to your antlers.', extra: (r) => every(r, 80, 50, (add, s) => add('bolt', s, lane(r))) },
  { id: 'pandas', icon: '🦝', name: 'Trash Panda Party', about: 'It is garbage day, and the raccoons know it.', extra: (r) => every(r, 55, 45, (add, s) => { const k = r() < 0.5 ? -1 : 1; if (r() < 0.5) add('pizzacoon', s, lane(r)); else add('raccoon', s, -k * 12.5, { vd: k * (5 + r() * 2), trigger: 45 }); }) },
  { id: 'wanted', icon: '🚨', name: 'Most Wanted', about: 'You start with two stars. Run!', stars: 2 },
];
// everything a race needs to know about a day
export function dailyRace(day) { return { kind: 'daily', day, seed: 7000 + day, twist: TWISTS[((day % TWISTS.length) + TWISTS.length) % TWISTS.length], fly: null }; }
export const NORMAL = { kind: 'normal', day: 0, seed: 4242, twist: null, fly: null };
export const twistDice = (day) => rng(99000 + day);

const KEY = 'ddd_daily';
export class DailyBoard {
  constructor(lb, store) { this.lb = lb; this.store = store; this.listeners = []; this.accounts = new Map(); }
  onChange(f) { this.listeners.push(f); f(this); }
  tell() { for (const f of this.listeners) f(this); }
  get id() { return this.lb.online && this.lb.user ? this.lb.user.uid : 'guest'; }
  all() { try { return JSON.parse(this.store.getItem(KEY)) || {}; } catch { return {}; } }
  mine() { return this.all()[this.id] || { day: 0, n: 0, best: 0 }; }              // last counted day and the streak
  keep(id, v) { this.store.setItem(KEY, JSON.stringify({ ...this.all(), [id]: v })); this.tell(); }
  done(day = today()) { return this.mine().day >= day; }
  streak(day = today()) { const m = this.mine(); return m.day >= day - 1 ? m.n : 0; }  // 0 once a day was missed

  ref(...p) { return this.lb.F.doc(this.lb.db, ...p); }
  // after signing in: the streak saved in the account
  load() { const id = this.lb.user?.uid; if (!id || !this.lb.online) return Promise.resolve(); if (!this.accounts.has(id)) this.accounts.set(id, this.fetchMine(id).catch((e) => { this.accounts.delete(id); throw e; })); return this.accounts.get(id); }
  async fetchMine(id) { const d = await this.lb.F.getDoc(this.ref('streaks', id)); if (d.exists()) { const { day, n, best } = d.data(); this.keep(id, { day, n, best }); } }

  // a finished Daily Drive. Only the first one of the day is ranked; the result and the streak are saved together
  async add(run, school = '') {
    const day = run.day; await this.lb.ready;
    if (!this.lb.online || !this.lb.user) {
      const first = !this.done(day); if (first) this.keep('guest', this.next(this.mine(), day)); return { why: first ? 'guest' : 'again', first, streak: this.streak(day) };
    }
    await this.load().catch(() => {}); if (this.done(day)) return { why: 'again', streak: this.streak(day), rank: await this.rank(day).catch(() => 0) };
    const { writeBatch, serverTimestamp } = this.lb.F, u = this.lb.user, row = { name: u.name.slice(0, 40), photo: this.lb.photo(u), school, score: Math.round(run.score), time: Math.round(run.time * 100) / 100, updatedAt: serverTimestamp() };
    const s = this.next(this.mine(), day), b = writeBatch(this.lb.db); b.set(this.ref('streaks', u.uid), s); b.set(this.ref('daily', String(day), 'scores', u.uid), { ...row, streak: s.n }); await b.commit();
    this.keep(u.uid, s); return { saved: true, streak: s.n, rank: await this.rank(day).catch(() => 0) };
  }
  next(m, day) { const n = m.day === day - 1 ? m.n + 1 : 1; return { day, n, best: Math.max(m.best || 0, n) }; }
  async rank(day) { const { getDoc, getCountFromServer, query, collection, where } = this.lb.F, d = await getDoc(this.ref('daily', String(day), 'scores', this.lb.user.uid)); return d.exists() ? 1 + (await getCountFromServer(query(collection(this.lb.db, 'daily', String(day), 'scores'), where('score', '>', d.data().score)))).data().count : 0; }
  async list(day = today()) { await this.lb.ready; if (!this.lb.online) return []; const { query, collection, orderBy, limit, getDocs } = this.lb.F; return (await getDocs(query(collection(this.lb.db, 'daily', String(day), 'scores'), orderBy('score', 'desc'), limit(50)))).docs.map((d) => ({ id: d.id, ...d.data() })); }
}
