// The truck's radio: calm songs composed for this game (tools/music/compose.py). On screen it is two small buttons and the
// song's name. One <audio> element streams the files, so a song never sits decoded in memory and costs nothing per frame.
import { store } from './store.js';

export const SONGS = [
  ['Maple Mornings', 'maple-mornings'], ['Queen Street Glide', 'queen-street-glide'], ['Blue Line Groove', 'blue-line-groove'],
  ['Mount Royal Sunset', 'mount-royal-sunset'], ['Prairie Gold', 'prairie-gold'], ['Pacific Rain', 'pacific-rain'],
];
const url = (i) => { const u = `assets/music/${SONGS[i][1]}.mp3`, v = globalThis.__versions?.[u]; return v ? `${u}?v=${v}` : u; };
const $ = (id) => document.getElementById(id);

export class Radio {
  constructor(audio) {
    this.audio = audio; this.on = audio.musicOn; this.active = false; this.fails = 0;
    const saved = +(store.getItem('ddd_track') ?? 0); this.i = saved >= 0 && saved < SONGS.length ? saved | 0 : 0;
    const el = (this.el = new window.Audio()); el.preload = 'none';
    el.onended = () => this.go(1);
    el.onplaying = () => { this.fails = 0; };
    el.onerror = () => { if (el.src && ++this.fails < SONGS.length) this.go(1); }; // a file that did not arrive: try the next one
    $('musicBtn').onclick = (e) => { e.currentTarget.blur(); this.toggle(); }; $('nextBtn').onclick = (e) => { e.currentTarget.blur(); this.next(); };
    this.show();
  }
  get song() { return SONGS[this.i]; }
  toggle() { this.on = !this.on; this.fails = 0; this.sync(); this.onchange?.(); }
  next() { this.on = true; this.fails = 0; this.go(1); this.onchange?.(); }
  go(step) { this.i = (this.i + step) % SONGS.length; store.setItem('ddd_track', this.i); this.sync(); }
  setActive(v) { if (this.active !== v) { this.active = v; this.sync(); } } // only while driving
  // make what is heard and what is on screen match the settings
  sync() {
    this.audio.init(); this.audio.setMusic(this.on); this.show();
    if (!(this.on && this.active)) { this.el.pause(); return; }
    if (!this.wired && this.audio.ctx) { this.wired = true; this.audio.ctx.createMediaElementSource(this.el).connect(this.audio.musicGain); } // iPhones ignore the element's own volume
    if (this.now !== this.i) { this.now = this.i; this.el.src = url(this.i); }
    this.el.play().catch(() => { /* the browser wants a tap first: the next button press starts it */ });
  }
  show() {
    $('radio').classList.toggle('off', !this.on);
    $('songName').textContent = this.on ? this.song[0] : ''; $('musicBtn').setAttribute('aria-pressed', this.on); $('nextBtn').title = `Next song (N) · now: ${this.song[0]}`;
  }
}
