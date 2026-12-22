// For the copies on other sites: CrazyGames wants no text under 11 px, down to a frame of 800 x 450, and it helps on YouTube too. Checked when a screen changes, never while driving.
const LEAST = 11, grown = new Set(); let soon = [];
function readable() {
  const small = []; for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg, #loading, script, style') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility?.()) continue;
    if (parseFloat(getComputedStyle(e).fontSize) < LEAST) small.push(e);
  }
  for (const e of small) { e.style.fontSize = `${LEAST}px`; grown.add(e); }
}
export const check = () => { soon.forEach(clearTimeout); soon = [30, 500].map((ms) => setTimeout(readable, ms)); };
addEventListener('click', check); addEventListener('resize', () => { for (const e of grown) e.style.fontSize = ''; grown.clear(); check(); });
