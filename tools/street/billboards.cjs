// Draws the sports billboards (our own artwork, made-up teams): node billboards.cjs <game folder>
// One picture, 2 x 2 boards of 1024 x 512: Toronto baseball on top, Montréal hockey below.
const { chromium } = require('playwright'), path = require('path');
const F = "font-family=\"'Lilita One','Liberation Sans Narrow',Impact,sans-serif\" font-weight=\"bold\"";
const rays = (cx, cy, a, b) => Array.from({ length: 18 }, (_, i) => { const t = (i / 18) * 6.2832, u = t + 0.175, R = 1400; return `<path d="M${cx} ${cy}L${cx + Math.cos(t) * R} ${cy + Math.sin(t) * R}L${cx + Math.cos(u) * R} ${cy + Math.sin(u) * R}Z" fill="${i % 1 ? a : b}"/>`; }).join('');
const txt = (t, x, y, s, f, o = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" ${F} ${o}>${t}</text>`;
const shadow = (t, x, y, s, f, d, o = '') => txt(t, x + 5, y + 6, s, d, o) + txt(t, x, y, s, f, o);
const LEAF = 'M0-50 9-34C11-31 14-31 17-33L29-39 21 0C19 6 24 6 27 2L45-19 49-10C50-8 52-7 55-8L74-12 67 8C66 11 65 13 68 14L76 18 45 42C42 45 43 47 44 50L47 59 18 55C14 55 11 55 11 60L12 92H-12L-11 60C-11 55-14 55-18 55L-47 59-44 50C-43 47-42 45-45 42L-76 18-68 14C-65 13-66 11-67 8L-74-12-55-8C-52-7-50-8-49-10L-45-19-27 2C-24 6-19 6-21 0L-29-39-17-33C-14-31-11-31-9-34Z';
const leaf = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${s})" d="${LEAF}" fill="${f}"/>`;
const ball = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(-20)"><circle r="${r}" fill="url(#ball)"/><g fill="none" stroke="#c8102e" stroke-width="${r * 0.07}"><path d="M${-r * 0.62} ${-r * 0.78}Q${-r * 0.1} 0 ${-r * 0.62} ${r * 0.78}"/><path d="M${r * 0.62} ${-r * 0.78}Q${r * 0.1} 0 ${r * 0.62} ${r * 0.78}"/><path stroke-width="${r * 0.26}" stroke-dasharray="${r * 0.05} ${r * 0.13}" d="M${-r * 0.62} ${-r * 0.78}Q${-r * 0.1} 0 ${-r * 0.62} ${r * 0.78}M${r * 0.62} ${-r * 0.78}Q${r * 0.1} 0 ${r * 0.62} ${r * 0.78}"/></g></g>`;
const limb = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

// a real blue jay: crest, black necklace, white face, barred wing
const jay = `<g>
  <path d="M-10 520C0 420 60 350 92 292C100 262 96 214 78 176C66 140 44 104 6 62C70 70 130 74 186 92C250 104 306 140 326 196L318 236C300 300 300 340 330 400C350 440 356 480 352 520Z" fill="url(#jblue)"/>
  <path d="M6 62C70 82 130 100 176 128C130 116 96 112 60 112C48 98 28 80 6 62Z" fill="#8fc3f5" opacity=".55"/>
  <path d="M326 192C286 176 240 182 206 206C180 230 186 280 214 312C250 350 300 342 322 316C338 296 338 262 332 232Z" fill="#f7f8fb"/>
  <path d="M214 312C250 350 296 344 322 316C340 350 356 420 352 520H150C150 450 170 370 214 312Z" fill="#dfe6ee"/>
  <path d="M180 176C164 230 172 286 202 324C238 362 296 362 330 326C326 350 300 384 252 380C196 374 150 316 150 248C150 216 162 190 180 176Z" fill="#131a26"/>
  <path d="M238 204C262 190 300 184 328 196L330 222C300 212 268 212 238 204Z" fill="#131a26"/>
  <circle cx="268" cy="214" r="19" fill="#0b0f16"/><circle cx="274" cy="208" r="6" fill="#fff"/>
  <path d="M322 192C360 196 396 212 420 240C390 246 360 252 328 252C318 234 316 210 322 192Z" fill="#20262f"/><path d="M326 224C362 226 392 231 420 240" stroke="#59636f" stroke-width="4" fill="none"/>
  <path d="M-10 520C6 440 50 400 104 380C124 430 120 480 106 520Z" fill="#1d5fb4"/>
  ${[0, 1, 2, 3, 4].map((i) => `<path d="M${14 + i * 22} ${500 - i * 26}L${40 + i * 20} ${520 - i * 4}" stroke="#0c1524" stroke-width="9"/><path d="M${20 + i * 22} ${488 - i * 26}L${52 + i * 18} ${512 - i * 10}" stroke="#fff" stroke-width="5"/>`).join('')}</g>`;

const b1 = `<rect width="1024" height="512" fill="#0f3b82"/>${rays(230, 300, '#0f3b82', '#164a9c')}<circle cx="235" cy="280" r="225" fill="#f7efdc"/><circle cx="235" cy="280" r="206" fill="#7cb8ea"/>
  <g transform="translate(6 -4)">${jay}</g>${ball(908, 400, 72)}
  ${shadow('GO JAYBIRDS,', 484, 122, 76, '#fff4dc', '#08204b')}${shadow('GO, EH!', 484, 226, 108, '#ff4152', '#08204b')}
  ${txt('TORONTO BASEBALL', 482, 292, 40, '#bfe0ff', 'letter-spacing="3"')}${txt('All summer long.', 486, 396, 30, '#fff4dc')}${txt('Bring a glove.', 486, 438, 30, '#fff4dc')}`;

const batter = `<g transform="translate(236 46) scale(.93)">
  ${limb('M40 330L-34 452', 46, '#f3f5f8')}${limb('M66 330L136 392L170 470', 46, '#f3f5f8')}${limb('M-34 452L-62 462', 26, '#12264a')}${limb('M170 470L200 474', 26, '#12264a')}
  <path d="M-4 190C30 168 92 168 118 196L104 346H8Z" fill="#1c5fbd"/><path d="M8 330H105V346H8Z" fill="#12264a"/><path d="M46 178L54 344" stroke="#fff" stroke-width="5"/>
  ${limb('M8 206L-52 236L-84 184', 34, '#1c5fbd')}${limb('M104 206L20 250L-72 190', 32, '#1c5fbd')}<circle cx="-80" cy="180" r="21" fill="#e9b48b"/>
  <path d="M-84 190L-214 14C-222 -6 -192 -22 -178 -6L-70 172Z" fill="url(#wood)"/>
  <circle cx="62" cy="128" r="42" fill="#e9b48b"/><path d="M18 122C16 76 52 60 84 72C106 82 108 104 106 120L140 128C142 138 128 140 104 136Z" fill="#12264a"/><circle cx="62" cy="96" r="13" fill="#ff4152"/></g>`;
const b2 = `<rect width="1024" height="512" fill="url(#dusk)"/><circle cx="700" cy="330" r="150" fill="#ffd98f"/>
  <path d="M0 420C200 396 760 396 1024 420V512H0Z" fill="#2f7d46"/><path d="M0 452C300 420 760 420 1024 452V512H0Z" fill="#b5713d"/>
  <g fill="#1b2f5c"><path d="M590 404V346C640 300 770 300 820 346V404Z"/><path d="M590 346C640 296 770 296 820 346" fill="#e8eef6"/><path d="M700 300V344M656 306L650 344M746 306L754 344" stroke="#9fb1c9" stroke-width="4"/><path d="M880 404L889 190L892 158L895 190L904 404Z"/><ellipse cx="892" cy="212" rx="26" ry="13"/><rect x="940" y="250" width="44" height="160"/><rect x="982" y="300" width="42" height="110"/><rect x="520" y="300" width="40" height="108"/></g>
  ${batter}${ball(470, 238, 30)}<path d="M500 230C560 214 610 210 660 214" stroke="#fff" stroke-width="7" stroke-dasharray="26 16" fill="none" opacity=".8"/>
  ${shadow('HOME RUN CITY', 412, 92, 74, '#fff4dc', '#12264a')}${txt('TORONTO JAYBIRDS · TONIGHT 7:07-ISH', 414, 138, 27, '#12264a')}`;

const skater = (j, tr) => `<g transform="${tr}">
  ${limb('M52 300L-26 380L-92 430', 58, '#182c5b')}${limb('M92 300L160 368L196 452', 58, '#182c5b')}${limb('M-40 392L-92 430', 58, j)}${limb('M170 392L194 444', 58, j)}${limb('M-60 408L-72 416M180 416L186 430', 60, '#fff')}
  <path d="M-128 422L-84 474L-112 486L-154 440Z" fill="#15181d"/><path d="M-168 446L-104 500" stroke="#cfd8e2" stroke-width="9"/><path d="M168 456H232L240 482H168Z" fill="#15181d"/><path d="M160 494H254" stroke="#cfd8e2" stroke-width="9"/>
  <path d="M0 168C40 140 124 142 156 178L138 326H6Z" fill="${j}"/><path d="M3 252H147L143 284H4Z" fill="#fff"/><path d="M3 262H146L144 274H4Z" fill="#182c5b"/>${leaf(76, 208, 0.42, '#fff')}
  ${limb('M150 192L206 262L150 316', 46, j)}${limb('M12 190L-40 268L34 316', 46, j)}<circle cx="152" cy="318" r="28" fill="#15181d"/><circle cx="40" cy="322" r="28" fill="#15181d"/>
  <path d="M176 292L-150 470L-236 476" fill="none" stroke="#c98f4a" stroke-width="15" stroke-linejoin="round"/><path d="M-140 465L-236 476" stroke="#15181d" stroke-width="20" stroke-linecap="round"/>
  <circle cx="82" cy="112" r="42" fill="#e9b48b"/><path d="M36 112C30 58 74 42 108 58C130 70 130 96 126 112L38 116Z" fill="#fff"/><path d="M36 112H128V124H36Z" fill="#182c5b"/></g>`;
const ice = '<path d="M0 400H1024V512H0Z" fill="#e9f4fb"/><path d="M0 430L1024 412M0 480L700 512M300 400L520 512" stroke="#c7deec" stroke-width="5"/>';
const b3 = `<rect width="1024" height="512" fill="#a4121f"/>${rays(760, 230, '#a4121f', '#b91c2b')}${ice}<path d="M0 392H1024V404H0Z" fill="#182c5b"/>
  ${skater('#c8102e', 'translate(700 6) scale(1)')}<ellipse cx="420" cy="482" rx="32" ry="12" fill="#15181d"/><ellipse cx="420" cy="474" rx="32" ry="12" fill="#30363f"/>
  ${shadow('ICI, ON', 50, 122, 104, '#fff', '#5b0711')}${shadow('LANCE!', 50, 226, 112, '#ffd98f', '#5b0711')}${txt('HOCKEY MONTRÉAL', 54, 288, 42, '#fff', 'letter-spacing="3"')}${txt('Samedi soir · 19 h', 54, 340, 34, '#ffd0c8')}`;

const b4 = `<rect width="1024" height="512" fill="#182c5b"/>${rays(250, 270, '#182c5b', '#20397a')}
  <circle cx="250" cy="262" r="212" fill="#c8102e"/><circle cx="250" cy="262" r="194" fill="none" stroke="#fff" stroke-width="10"/>
  <path d="M130 200C130 96 200 62 250 62S370 96 370 200C372 300 344 396 304 430C274 452 226 452 196 430C156 396 128 300 130 200Z" fill="#f7f9fb"/><path d="M130 200C130 96 200 62 250 62S370 96 370 200C330 160 300 150 250 150S170 160 130 200Z" fill="#182c5b"/>${leaf(250, 98, 0.4, '#fff')}
  <path d="M160 222C182 200 220 204 234 230C228 262 178 268 160 222ZM340 222C318 200 280 204 266 230C272 262 322 268 340 222Z" fill="#10151d"/><path d="M250 236V318M214 338H286" stroke="#a9b8c6" stroke-width="9" stroke-linecap="round"/>
  ${[0, 1, 2].map((i) => `<path d="M${206 - i * 4} ${362 + i * 22}H${294 + i * 4 - i * 8}" stroke="#10151d" stroke-width="11" stroke-linecap="round"/>`).join('')}<path d="M150 300L190 320M350 300L310 320" stroke="#c8102e" stroke-width="13"/>
  ${shadow('LES HABITUÉS', 496, 126, 70, '#fff', '#0a1634')}${shadow('ET LE BUUUT!', 496, 218, 72, '#ff4152', '#0a1634')}${txt('LE HOCKEY, C’EST ICI', 496, 290, 40, '#ffd98f', 'letter-spacing="2"')}
  ${limb('M560 470L860 350L960 344', 16, '#c98f4a')}${limb('M868 348L966 342', 24, '#f7f9fb')}<ellipse cx="560" cy="380" rx="48" ry="18" fill="#0b0f16"/><ellipse cx="560" cy="366" rx="48" ry="18" fill="#30363f"/>`;

const defs = `<defs><linearGradient id="jblue" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#4b9ae6"/><stop offset="1" stop-color="#1a55a8"/></linearGradient><radialGradient id="ball" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9d2c4"/></radialGradient><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8fd0"/><stop offset=".55" stop-color="#ffb86b"/><stop offset="1" stop-color="#ff8f5a"/></linearGradient><linearGradient id="wood"><stop offset="0" stop-color="#e3b374"/><stop offset="1" stop-color="#b27a3c"/></linearGradient></defs>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2048, height: 1024 } });
  await p.setContent(`<style>body{margin:0}</style><svg width="2048" height="1024">${defs}${[b1, b2, b3, b4].map((s, i) => `<svg x="${(i % 2) * 1024}" y="${(i >> 1) * 512}" width="1024" height="512">${s}</svg>`).join('')}</svg>`);
  await p.screenshot({ path: path.join(process.argv[2], 'assets/textures/billboards.jpg'), type: 'jpeg', quality: 86 }); await b.close();
})();
