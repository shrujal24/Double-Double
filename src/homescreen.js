// "Save the game to your home screen", offered once a race is over. Chrome and Edge let a page open their own install
// window; on an iPhone only the person can do it, from the Share menu, so there the box shows the two steps.
const KEY = 'ddd_home', LATER = 3 * 864e5;
const $ = (id) => document.getElementById(id);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const opened = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement);

export class HomeScreen {
  constructor(store) {
    this.store = store; this.offer = null;
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.offer = e; });
    addEventListener('appinstalled', () => { store.setItem(KEY, 'saved'); this.close(); });
    $('homeNo').onclick = () => { store.setItem(KEY, String(Date.now())); this.close(); };
    $('homeYes').onclick = () => this.save();
  }
  close() { $('homeBox').classList.add('hidden'); }
  get wanted() {
    const v = this.store.getItem(KEY); if (v === 'saved' || opened() || (!ios && !this.offer)) return false;
    return !v || Date.now() - +v > LATER;
  }
  get canExplain() { return ios && !opened(); }
  // from the full screen button on an iPhone
  explain() { clearTimeout(this.t); this.show('Play in full screen', 'iPhone browsers keep their bars on screen. Opened from your home screen, the game fills it all.'); }
  show(title, text) {
    $('homeTitle').textContent = title; $('homeText').textContent = text;
    $('homeSteps').classList.toggle('hidden', !ios); $('homeYes').textContent = ios ? 'Got it' : 'Save it';
    $('homeBox').classList.remove('hidden'); $('homeYes').focus({ preventScroll: true });
  }
  // after a race; still: is the finish screen still open?
  ask(still) { clearTimeout(this.t); this.t = setTimeout(() => { if (still() && this.wanted) this.show('Keep Double Double close', 'Save the game to your home screen. It opens full screen, like an app.'); }, 1800); }
  async save() {
    if (ios) { this.store.setItem(KEY, String(Date.now())); this.close(); return; }
    const e = this.offer; this.offer = null; this.close(); if (!e) return;
    try { await e.prompt(); const { outcome } = await e.userChoice; this.store.setItem(KEY, outcome === 'accepted' ? 'saved' : String(Date.now())); } catch { /* the browser said no */ }
  }
}
