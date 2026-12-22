// Counts visitors with Google Analytics, and only those who said yes to the small question on the home screen.
// Until then nothing is loaded from Google Analytics and no cookie is set.
const ID = 'G-BQ1PMEZKSS'; // the measurement ID, G-…; empty turns all of this off
const HOST = 'double-double.shrujalbhandari.in', KEY = 'ddd_visits'; // copies on other addresses are not counted

export function setupVisits(store, box, row) {
  if (!ID || location.hostname !== HOST) { box.remove(); row.remove(); return; }
  const refused = navigator.globalPrivacyControl === true; // the browser already says no for its owner
  const answer = () => store.getItem(KEY) ?? (refused ? 'no' : null);
  const off = `ga-disable-${ID}`;
  const show = () => { box.hidden = answer() !== null; for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === (answer() ?? 'no')); };
  const set = (v) => { store.setItem(KEY, v); show(); if (v === 'yes') count(); else stop(); };
  for (const b of [...box.querySelectorAll('button'), ...row.querySelectorAll('button')]) b.onclick = () => set(b.value);

  function count() {
    window[off] = false; if (window.dataLayer) return;
    window.dataLayer = []; const gtag = function () { window.dataLayer.push(arguments); };
    // measuring visits only: everything to do with ads stays off
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gtag('js', new Date());
    // challenge links carry a player's id, so only the campaign part of the address is sent
    const from = new URLSearchParams([...new URLSearchParams(location.search)].filter(([k]) => k.startsWith('utm_'))).toString();
    gtag('config', ID, { cookie_domain: 'none', allow_google_signals: false, allow_ad_personalization_signals: false, page_location: location.origin + location.pathname + (from && `?${from}`) });
    const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`; document.head.append(s);
  }
  function stop() {
    window[off] = true;
    for (const c of document.cookie.split('; ')) if (c.startsWith('_ga')) document.cookie = `${c.split('=')[0]}=; Max-Age=0; path=/`;
  }
  show(); if (answer() === 'yes') count();
}
