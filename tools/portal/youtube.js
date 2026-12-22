// The YouTube Playables copy: no sign-in, sharing, links to other sites or visitor counting. YouTube keeps the player's
// progress, switches the sound, and pauses all of the game. start.js has already fetched the saved progress (window.__save).
import { check } from './readable.js';
export const PORTAL = true, QUICK = true, PACKED = true;
const yt = window.ytgame?.IN_PLAYABLES_ENV ? window.ytgame : null, save = window.__save, $ = (id) => document.getElementById(id);
let sleeping = false, wake = [], opened = false, sent = 0, shown = '', sleep = () => {}, up = () => {};
export const portal = {
  state(s) { if (s !== shown) { shown = s; check(); } }, happy() {},
  loaded() { check(); if (opened) return; opened = true; requestAnimationFrame(() => requestAnimationFrame(() => yt?.game.gameReady())); }, // once the home page is really on the screen
  onMute(f) { if (!yt) return; const set = (on) => f(!on); set(yt.system.isAudioEnabled()); yt.system.onAudioEnabledChange(set); },
  onSleep(down, again) { sleep = down; up = again; },
  // resolves at once, or when YouTube lets the game go on
  awake: () => (sleeping ? new Promise((r) => wake.push(r)) : null),
  // YouTube's number has to be the best score in the saved game
  best(score) { if (score > sent && score > 0) { sent = Math.round(score); yt?.engagement.sendScore({ value: sent }).catch(() => { sent = 0; }); } },
};
yt?.system.onPause(() => { if (sleeping) return; sleeping = true; document.body.classList.add('asleep'); sleep(); save.flush(); });
yt?.system.onResume(() => { if (!sleeping) return; sleeping = false; document.body.classList.remove('asleep'); for (const r of wake.splice(0)) r(); up(); });

// the credits are part of the page here, because a link would leave the game
const credits = $('credits'), close = () => credits.classList.add('hidden');
$('creditsBtn').onclick = () => credits.classList.remove('hidden');
for (const t of ['keydown', 'pointerdown', 'click']) addEventListener(t, (e) => { if (sleeping) e.stopImmediatePropagation(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); $('how').classList.add('hidden'); } });
