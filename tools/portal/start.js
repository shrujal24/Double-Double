// First thing in the YouTube copy: fetch the saved progress, then start the game with it. The game reads and writes it as
// if it were localStorage (YouTube allows no other place for progress); changes go to YouTube a moment later, together.
(() => {
  const game = document.currentScript.dataset.game;
  const yt = window.ytgame?.IN_PLAYABLES_ENV ? window.ytgame : null, EVERY = 3000;
  let data = {}, may = false, timer = 0, last = 0;
  const send = () => {
    clearTimeout(timer); timer = 0; if (!may) return; last = Date.now();
    yt.game.saveData(JSON.stringify(data)).catch((e) => { console.warn('save', e); yt.health?.logWarning(); });
  };
  const later = () => { timer ||= setTimeout(send, Math.max(300, last + EVERY - Date.now())); };
  window.__save = {
    getItem: (k) => (Object.hasOwn(data, k) ? data[k] : null),
    setItem(k, v) { v = String(v); if (data[k] === v) return; data[k] = v; later(); },
    removeItem(k) { if (Object.hasOwn(data, k)) { delete data[k]; later(); } },
    flush() { if (timer) send(); },
  };
  requestAnimationFrame(() => yt?.game.firstFrameReady());
  const load = async () => {
    if (!yt) return;
    try { const t = await yt.game.loadData(); may = true; try { data = JSON.parse(t || '{}') || {}; } catch { console.warn('unreadable save'); } } // without a good answer nothing is saved, so old progress is never overwritten
    catch (e) { console.warn('load', e); yt.health?.logError(); }
  };
  load().then(() => import(game));
})();
