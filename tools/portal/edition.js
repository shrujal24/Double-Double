// The CrazyGames copy: no sign-in, sharing, full screen button or visitor counting (the site has its own), and the game
// tells the site when somebody is really driving. Without the site's script (blocked, or run elsewhere) all of this is silent.
export const PORTAL = true;
let game = null, playing = false, loaded = false, mute = () => {};
const tell = (what) => { try { game?.[what](); } catch (e) { console.warn('CrazyGames', what, e); } };
const muted = (s) => mute(!!s?.muteAudio);
export const portal = {
  state(s) { const p = s === 'race' || s === 'countdown'; if (p === playing) return; playing = p; check(); tell(p ? 'gameplayStart' : 'gameplayStop'); },
  loaded() { check(); if (loaded) return; loaded = true; tell('loadingStop'); },
  happy() { tell('happytime'); },
  onMute(f) { mute = f; if (game) muted(game.settings); },
};
(async () => {
  const sdk = window.CrazyGames?.SDK; if (!sdk) return;
  await sdk.init(); if (sdk.environment === 'disabled') return;
  game = sdk.game; muted(game.settings); game.addSettingsChangeListener?.(muted);
  if (!loaded) tell('loadingStart'); if (playing) tell('gameplayStart'); // whatever happened while the script was starting
})().catch((e) => console.warn('CrazyGames', e));

// CrazyGames wants no text under 11 px, down to a frame of 800 x 450. Checked when a screen changes, never while driving.
const LEAST = 11, grown = new Set(); let soon = [];
function readable() {
  const small = []; for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg, #loading, script, style') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility?.()) continue;
    if (parseFloat(getComputedStyle(e).fontSize) < LEAST) small.push(e);
  }
  for (const e of small) { e.style.fontSize = `${LEAST}px`; grown.add(e); }
}
const check = () => { soon.forEach(clearTimeout); soon = [30, 500].map((ms) => setTimeout(readable, ms)); };
addEventListener('click', check); addEventListener('resize', () => { for (const e of grown) e.style.fontSize = ''; grown.clear(); check(); });
