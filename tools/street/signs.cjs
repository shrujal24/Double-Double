// Draws every shop name (all made up) into one picture: node signs.cjs <out folder> <toronto|canada>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const out = process.argv[2];
const S = 'Georgia, "Liberation Serif", serif', H = '"Liberation Sans Narrow", "Liberation Sans", sans-serif';
const TORONTO = [
  ['King St. Café', '#7d1220', '#f6e3b8', S, 1], ['Loonie & Toonie Books', '#17302b', '#f0d9a0', S], ['Maple & Main Bakery', '#c8102e', '#ffffff', S, 1], ['The Distilled Market', '#1f4a35', '#f3e6c4', S, 1],
  ['Double Double Coffee', '#3a1d14', '#ffd9a0', H], ['Toque & Mitt', '#15181a', '#ffffff', H, 1], ['Eh-Side Records', '#e06c2c', '#1b1210', H], ['Two-Four Taproom', '#20252a', '#f2c14e', S],
  ['Beaver & Sons Outfitters', '#24303f', '#f1e4c8', S], ['Nanaimo Bar Co.', '#22324a', '#ffe7b5', S, 1], ['The Polite Moose Bookshop', '#5a2630', '#f6e2bd', S], ['Hogtown Espresso', '#1b1e20', '#ffffff', H],
  ['Six Point Grocer', '#2c6e3f', '#ffffff', H, 1], ['Plaid Habit', '#8e1b22', '#ffffff', H], ['Zamboney Vinyl', '#1d3f52', '#f4e3bf', H], ['Queen West Kettle', '#1f2b26', '#f0d59a', S, 1],
];
const CANADA = [
  ['Dépanneur du Coin', '#1d3a5f', '#ffffff', H, 1], ['Boulangerie Ma Blonde', '#c8102e', '#ffffff', S], ['Café Croissant Rouge', '#1f5a48', '#f6e3b8', S], ['Librairie Tabarnouche', '#3a2417', '#ffd98a', S],
  ['Tuque & Mitaine', '#1b2430', '#ffffff', H], ['Poutine Royale', '#8a1626', '#ffe7b5', S, 1], ['Yeehaw, Eh? Boots', '#3a1f12', '#ffcf7a', S, 1], ['Big Hat Outfitters', '#4a2a18', '#f6e2bd', S],
  ['Chinook Coffee', '#8e2f1c', '#ffe9c4', S, 1], ['Snowdrift Espresso', '#2b4a66', '#ffffff', H], ['Foothills Grocer', '#2c6e3f', '#ffffff', H], ['Long Johns & Co.', '#a8322b', '#ffffff', H],
  ['Rainy Day Roasters', '#1f4438', '#f0dca6', S], ['Kelp & Cedar Market', '#23525a', '#ffffff', H, 1], ['Umbrella Republic', '#1c2224', '#7fd0d8', H], ['Foggy Bookshop', '#2f3d4a', '#f1e4c8', S],
  ['Sea to Rye Bagels', '#23525a', '#ffe7b5', S], ['Sorry, Sushi!', '#c8102e', '#ffffff', H], ['Gore-Texture', '#e06c2c', '#1b1210', H],
];
const LIST = process.argv[3] === 'canada' ? CANADA : TORONTO;
const COLS = 2, CW = 768, CH = 96, ROWS = Math.ceil(LIST.length / COLS), W = COLS * CW, Hh = 1024;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: Hh } });
  await p.setContent('<body style="margin:0"><canvas id=c></canvas>');
  const url = await p.evaluate(([LIST, COLS, CW, CH, W, Hh]) => {
    const c = document.getElementById('c'); c.width = W; c.height = Hh; const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, W, Hh);
    const leaf = new Path2D('M0-50 9-34C11-31 14-31 17-33L29-39 21 0C19 6 24 6 27 2L45-19 49-10C50-8 52-7 55-8L74-12 67 8C66 11 65 13 68 14L76 18 45 42C42 45 43 47 44 50L47 59 18 55C14 55 11 55 11 60L12 92H4M0-50-9-34C-11-31-14-31-17-33L-29-39-21 0C-19 6-24 6-27 2L-45-19-49-10C-50-8-52-7-55-8L-74-12-67 8C-66 11-65 13-68 14L-76 18-45 42C-42 45-43 47-44 50L-47 59-18 55C-14 55-11 55-11 60L-12 92H-4');
    LIST.forEach(([t, bg, fg, font, lf], i) => {
      const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH; g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.fillStyle = bg; g.fillRect(x, y, CW, CH);
      let px = 66; g.font = `bold ${px}px ${font}`; const pad = lf ? 190 : 60; while (g.measureText(t).width > CW - pad) g.font = `bold ${--px}px ${font}`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(t, x + CW / 2 + 2, y + CH / 2 + 5); g.fillStyle = fg; g.fillText(t, x + CW / 2, y + CH / 2 + 2);
      if (lf) for (const s of [-1, 1]) { g.save(); g.translate(x + CW / 2 + s * (g.measureText(t).width / 2 + 42), y + CH / 2 - 6); g.scale(0.36, 0.36); g.fill(leaf); g.restore(); }
      g.restore();
    });
    return c.toDataURL('image/png');
  }, [LIST, COLS, CW, CH, W, Hh]);
  fs.writeFileSync(path.join(out, 'signs.png'), Buffer.from(url.split(',')[1], 'base64'));
  const e = 1.5; // stay clear of the neighbours
  fs.writeFileSync(path.join(out, 'signs.json'), JSON.stringify(LIST.map(([t, bg], i) => { const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH; return { name: t, bg, uv: [(x + e) / W, (y + e) / Hh, (x + CW - e) / W, (y + CH - e) / Hh] }; })));
  await b.close();
})();
