// The truck's radio. Real songs play in YouTube's own small player, so nothing is copied into the game and the artists
// are paid as usual. YouTube asks for that player to stay visible, uncovered and at least 200 x 200 while it plays.
// The last "station" is the game's own tune, which is also what plays when YouTube cannot be reached.
import { store } from './store.js';

export const SONGS = [
  ['Shape of You', 'Ed Sheeran', 'JGwWNGJdvx8'], ['Blinding Lights', 'The Weeknd', '4NRXx6U8ABQ'], ['Daru Badnaam', 'Kamal Kahlon & Param Singh', 'zSJ6d4DOxO4'],
  ['Baby', 'Justin Bieber ft. Ludacris', 'kffacxfA7G4'], ['Uptown Funk', 'Mark Ronson ft. Bruno Mars', 'OPf0YbXqDm0'], ['Chammak Challo', 'Akon & Hamsika Iyer', 'oAVhUAaVCVQ'],
  ['bad guy', 'Billie Eilish', 'DyDfgMOUjCI'], ['Perfect', 'Ed Sheeran', '2Vv-BfVoq4g'], ['See You Again', 'Wiz Khalifa ft. Charlie Puth', 'RgKAFK5djSk'], ['Game tune', 'Double Double', null],
];
const TUNE = SONGS.length - 1;
const $ = (id) => document.getElementById(id);

export class Radio {
  constructor(audio, big) {
    this.audio = audio; this.on = audio.musicOn; this.active = false; this.player = null; this.fails = 0;
    const saved = +(store.getItem('ddd_song') ?? NaN); this.i = saved >= 0 && saved < SONGS.length ? saved : big ? 0 : TUNE; // phones start on the light, built-in tune
    $('musicBtn').onclick = (e) => { e.currentTarget.blur(); this.toggle(); }; $('nextBtn').onclick = (e) => { e.currentTarget.blur(); this.next(); };
    // a click on the video would otherwise take the arrow keys away from the truck
    addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME' && $('radio').contains(a)) { a.blur(); window.focus(); } }, 250));
    this.show();
  }
  get song() { return SONGS[this.i]; }
  toggle() { this.audio.init(); this.on = !this.on; this.sync(); this.onchange?.(); }
  next() { this.audio.init(); this.on = true; this.fails = 0; this.go(1); this.onchange?.(); }
  go(step) { this.i = (this.i + step) % SONGS.length; store.setItem('ddd_song', this.i); this.sync(); }
  setActive(v) { if (this.active !== v) { this.active = v; this.sync(); } } // only while driving: menus would cover the player
  setMuted(v) { if (this.ready) v ? this.player.mute() : this.player.unMute(); }
  // make what is heard and what is on screen match the settings
  sync() {
    const id = this.song[2], play = this.on && this.active && !!id;
    this.audio.setMusic(this.on); this.audio.setTune(!id);
    this.show();
    if (play) { this.load(); if (this.ready) { if (this.now !== id) { this.now = id; this.player.loadVideoById(id); } else this.player.playVideo(); this.level(); } } else if (this.ready && this.now) this.player.pauseVideo();
  }
  level() { this.player.setVolume(Math.round(this.audio.musicLevel * 100)); this.setMuted(this.audio.muted); }
  setLevel() { if (this.ready) this.level(); }
  show() {
    $('radio').classList.toggle('off', !this.on); $('radio').classList.toggle('video', this.on && !!this.song[2]);
    $('songName').textContent = this.on ? this.song[0] : ''; $('musicBtn').setAttribute('aria-pressed', this.on); $('nextBtn').title = `Next song (N) · now: ${this.song[0]}, ${this.song[1]}`;
  }
  load() {
    if (this.loading) return; this.loading = true;
    const fail = () => { if (this.ready) return; this.loading = false; clearTimeout(timer); if (this.song[2]) { this.i = TUNE; this.sync(); } }; // offline or blocked: play the built-in tune
    const timer = setTimeout(fail, 12000);
    window.onYouTubeIframeAPIReady = () => {
      this.player = new window.YT.Player('ytPlayer', {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', playerVars: { playsinline: 1, disablekb: 1, fs: 0, rel: 0, origin: location.origin },
        events: {
          onReady: () => { clearTimeout(timer); this.ready = true; this.sync(); },
          onStateChange: (e) => { if (e.data === 1) { this.fails = 0; if (!this.on || !this.active || !this.song[2]) this.player.pauseVideo(); } if (e.data === 0) this.go(1); },
          onError: () => { if (++this.fails < SONGS.length - 1) this.go(1); else { this.i = TUNE; this.sync(); } }, // a video that may not be embedded in this country: skip it
        },
      });
    };
    if (window.YT?.Player) { window.onYouTubeIframeAPIReady(); return; }
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = fail; document.head.append(s);
  }
}
