// The truck's radio: calm songs composed for this game (tools/music/compose.py). On screen it is two small buttons and the
// song's name. One <audio> element streams the files, so a song never sits decoded in memory and costs nothing per frame.
import { store } from './store.js';

export const SONGS = [
  ['Maple Mornings', 'maple-mornings'], ['Queen Street Glide', 'queen-street-glide'], ['Blue Line Groove', 'blue-line-groove'],
  ['Slow Snow', 'slow-snow'], ['Dhol on the 401', 'dhol-on-the-401'], ['Mount Royal Sunset', 'mount-royal-sunset'], ['Prairie Gold', 'prairie-gold'], ['Dance in Old Québec', 'dance-in-old-quebec'], ['Brampton Nights', 'brampton-nights'], ['Pacific Rain', 'pacific-rain'],
];
// on the loading and home pages: only the soft ones
const HOME = SONGS.filter((s) => ['slow-snow', 'maple-mornings', 'mount-royal-sunset', 'pacific-rain'].includes(s[1])).sort((a, b) => (b[1] === 'slow-snow') - (a[1] === 'slow-snow'));
const url = (song) => { if (song[2]) return song[2]; const u = `assets/music/${song[1]}.mp3`, v = globalThis.__versions?.[u]; return v ? `${u}?v=${v}` : u; };
const $ = (id) => document.getElementById(id);

// Songs the player adds from their own device. The files stay in this browser (IndexedDB) and are never sent anywhere.
const MAX_OWN = 30, MAX_BYTES = 40e6;
const shelf = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('ddd_songs', 1); o.onupgradeneeded = () => o.result.createObjectStore('songs', { autoIncrement: true }); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('songs', mode), r = f(t.objectStore('songs')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});
const entry = ({ name, file }) => [name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').slice(0, 60) || 'My song', '', URL.createObjectURL(file)];

export class Radio {
  constructor(audio) {
    this.audio = audio; this.on = audio.musicOn; this.active = false; this.fails = 0;
    const saved = +(store.getItem('ddd_track') ?? 0); this.home = true; this.track = saved >= 0 && saved < SONGS.length ? saved | 0 : 0; this.list = HOME; this.own = 0; this.i = 0;
    shelf('readonly', (s) => s.getAll()).then((rows) => { if (rows.length) this.setOwn(rows.map(entry)); }).catch(() => { /* private mode: only the game's songs */ });
    const el = (this.el = new window.Audio()); el.preload = 'none';
    el.onended = () => this.go(1);
    el.onplaying = () => { this.fails = 0; };
    el.onerror = () => { if (el.src && ++this.fails < this.list.length) this.go(1); }; // a file that did not arrive: try the next one
    $('musicBtn').onclick = (e) => { e.currentTarget.blur(); this.toggle(); }; $('nextBtn').onclick = (e) => { e.currentTarget.blur(); this.next(); };
    this.show();
  }
  get song() { return this.list[this.i]; }
  // own songs come first; once there are some, only they are played
  setOwn(own) { for (const s of this.list) if (s[2]) URL.revokeObjectURL(s[2]); this.own = own.length; this.list = own.length ? own : this.home ? HOME : SONGS; this.i = own.length || this.home ? 0 : this.track; this.now = null; this.fails = 0; this.sync(); this.onsongs?.(); }
  async addSongs(files) {
    const good = [...files].filter((f) => (f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name)) && f.size < MAX_BYTES).slice(0, MAX_OWN - this.own); if (!good.length) return 0;
    const rows = good.map((file) => ({ name: file.name, file })), old = this.own ? this.list : []; this.on = true;
    const kept = await shelf('readwrite', (s) => { let r; for (const x of rows) r = s.add(x); return r; }).then(() => true, () => false); // no room: they play until the page is closed
    const at = old.length; this.own = at + rows.length; this.list = [...old, ...rows.map(entry)]; this.i = at; this.fails = 0; this.sync(); this.onsongs?.(); this.onchange?.(); return kept ? rows.length : -rows.length;
  }
  async clearSongs() { await shelf('readwrite', (s) => s.clear()).catch(() => {}); this.setOwn([]); }
  toggle() { this.on = !this.on; this.fails = 0; this.sync(); this.onchange?.(); }
  next() { this.on = true; this.fails = 0; this.go(1); this.onchange?.(); }
  go(step) { this.i = (this.i + step) % this.list.length; if (!this.own && !this.home) store.setItem('ddd_track', (this.track = this.i)); this.sync(); }
  // soft songs until the race starts, then the driving songs from where the player left them; a player's own songs just play on
  setHome(v) { if (this.home === v) return; this.home = v; if (this.own) return; this.list = v ? HOME : SONGS; this.i = v ? 0 : this.track; this.fails = 0; this.sync(); }
  get heard() { return !this.el.paused && this.audio.ctx?.state === 'running'; }
  setActive(v) { if (this.active !== v) { this.active = v; this.sync(); } } // everywhere but in a pause
  // make what is heard and what is on screen match the settings
  sync() {
    this.audio.init(); this.audio.ownSong = !!this.own; this.audio.setMusic(this.on); this.show();
    if (!(this.on && this.active)) { this.el.pause(); return; }
    if (!this.wired && this.audio.ctx) { this.wired = true; this.audio.ctx.createMediaElementSource(this.el).connect(this.audio.musicGain); } // iPhones ignore the element's own volume
    if (this.now !== this.song) { this.now = this.song; this.el.src = url(this.song); this.audio.fadeMusic(); }
    this.el.play().catch(() => { /* the browser wants a tap first: the next button press starts it */ });
  }
  show() {
    $('radio').classList.toggle('off', !this.on);
    $('songName').textContent = this.on ? this.song[0] : ''; $('musicBtn').setAttribute('aria-pressed', this.on); $('nextBtn').title = `Next song (N) · now: ${this.song[0]}`;
  }
}
