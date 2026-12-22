// Draws the joke road signs: node jokes.cjs <game folder>. One picture, two boards of 1024 x 512.
const { chromium } = require('playwright'), path = require('path');
const F = "font-family=\"'Liberation Sans Narrow','Liberation Sans',Arial,sans-serif\" font-weight=\"bold\"";
const t = (s, x, y, z, f, o = '') => `<text x="${x}" y="${y}" font-size="${z}" fill="${f}" ${F} ${o}>${s}</text>`;
const lily = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff"><path d="M0-50C22-26 20 0 8 24H-8C-20 0-22-26 0-50Z"/><path d="M12 24C10-4 26-26 46-18C60-10 56 10 40 12C44 2 34-6 28 4C22 12 22 20 20 24ZM-12 24C-10-4-26-26-46-18C-60-10-56 10-40 12C-44 2-34-6-28 4C-22 12-22 20-20 24Z"/><path d="M-26 26H26V34H-26ZM-7 36H7L12 54L0 64L-12 54Z"/></g>`;
const fr = `<rect width="1024" height="512" fill="#0f4aa1"/><rect x="18" y="18" width="988" height="476" rx="22" fill="none" stroke="#fff" stroke-width="10"/>${lily(96, 100, 0.95)}${lily(928, 100, 0.95)}${lily(96, 408, 0.95)}${lily(928, 408, 0.95)}
  ${t('PLEASE', 512, 130, 92, '#fff', 'text-anchor="middle"')}${t('SPEAK FRENCH', 512, 244, 104, '#fff', 'text-anchor="middle"')}
  <g transform="rotate(-3 512 340)"><rect x="196" y="284" width="632" height="100" rx="8" fill="#ffd23f"/>${t('PARLEZ FRANÇAIS, SVP !', 512, 352, 44, '#1b1b1b', 'text-anchor="middle"')}</g>${t('(this sign was fined for being in English)', 512, 448, 31, '#cfe0ff', 'text-anchor="middle"')}`;
const br = `<rect width="1024" height="512" fill="#0b6b3a"/><rect x="16" y="16" width="992" height="480" rx="26" fill="none" stroke="#fff" stroke-width="11"/>
  ${t('ROAD TO', 66, 134, 76, '#fff')}${t('BRAMPTON', 62, 270, 118, '#fff')}<path d="M838 268L838 130L786 130L872 42L958 130L906 130L906 268Z" fill="#fff" transform="rotate(38 872 156)"/>
  <rect x="60" y="322" width="904" height="128" rx="12" fill="#ffd23f"/>${t('TURN SIGNALS OPTIONAL', 512, 408, 66, '#1b1b1b', 'text-anchor="middle"')}`;
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2048, height: 512 } });
  await p.setContent(`<style>body{margin:0}</style><svg width="2048" height="512">${[fr, br].map((s, i) => `<svg x="${i * 1024}" width="1024" height="512">${s}</svg>`).join('')}</svg>`);
  await p.screenshot({ path: path.join(process.argv[2], 'assets/textures/jokes.jpg'), type: 'jpeg', quality: 86 }); await b.close(); })();
