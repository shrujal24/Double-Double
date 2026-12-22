// The CrazyGames copy: no sign-in, sharing, full screen button or visitor counting (the site has its own), and the game
// tells the site when somebody is really driving. Without the site's script (blocked, or run elsewhere) all of this is silent.
import { check } from './readable.js';
export const PORTAL = true, QUICK = false, PACKED = false;
let game = null, playing = false, loaded = false, mute = () => {};
const tell = (what) => { try { game?.[what](); } catch (e) { console.warn('CrazyGames', what, e); } };
const muted = (s) => mute(!!s?.muteAudio);
export const portal = {
  state(s) { const p = s === 'race' || s === 'countdown'; if (p === playing) return; playing = p; check(); tell(p ? 'gameplayStart' : 'gameplayStop'); },
  loaded() { check(); if (loaded) return; loaded = true; tell('loadingStop'); },
  happy() { tell('happytime'); },
  onMute(f) { mute = f; if (game) muted(game.settings); },
  best() {}, onSleep() {}, awake: () => null,
};
(async () => {
  const sdk = window.CrazyGames?.SDK; if (!sdk) return;
  await sdk.init(); if (sdk.environment === 'disabled') return;
  game = sdk.game; muted(game.settings); game.addSettingsChangeListener?.(muted);
  if (!loaded) tell('loadingStart'); if (playing) tell('gameplayStart'); // whatever happened while the script was starting
})().catch((e) => console.warn('CrazyGames', e));
