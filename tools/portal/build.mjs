// Builds the copy for another site into dist/<site>/ and packs it as dist/double-double-<site>.zip.
//   node tools/portal/build.mjs crazygames      node tools/portal/build.mjs youtube
// The same game as our own site, without sign-in, sharing, visitor counting, full screen buttons and real names, and with
// everything it needs inside, so it only talks to the site it runs on. <site>.js here is what joins the two.
// With --hook it goes to dist/<site>-test/ and keeps the test hook, to look around in it. Never upload that one.
import { build, transform } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CROWD, NAMES, REAL, SCHOOLS } from './names.mjs';

// limits: MB in all, MB in one file, number of files
const SITES = { crazygames: { title: 'CrazyGames', sdk: 'https://sdk.crazygames.com/crazygames-sdk-v3.js', most: [50, 50, 1500] }, youtube: { title: 'YouTube', sdk: 'https://www.youtube.com/game_api/v1', most: [250, 30, 8000] } };
const id = process.argv[2], site = SITES[id], YT = id === 'youtube'; if (!site) { console.error('which one? crazygames or youtube'); process.exit(1); }
const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), hook = process.argv.includes('--hook'), out = join(root, 'dist', hook ? `${id}-test` : id), zip = join(root, `dist/double-double-${id}.zip`);
rmSync(out, { recursive: true, force: true }); if (!hook) rmSync(zip, { force: true }); mkdirSync(join(out, 'src'), { recursive: true });
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const rename = (t) => NAMES.reduce((s, [real, made]) => s.replaceAll(real, made), t);
// every change must find its place, so an edit of the game can't quietly put something back
const swap = (t, a, b) => { if (typeof a === 'string' ? !t.includes(a) : !a.test(t)) throw new Error(`nothing to replace: ${a}`); return t.replace(a, () => b); };

const EDIT = {
  'edition.js': () => read(`tools/portal/${id}.js`),
  'firebase-config.js': () => 'export const firebaseConfig = null; export const xSignIn = false;', // scores stay on the device
  'visits.js': () => 'export const setupVisits = (store, box, row) => { box.remove(); row.remove(); };',
  'leaderboard.js': (t) => swap(t, /const FB = '[^']*';/, "const FB = '';"),
  'schools.js': (t) => swap(t, /const LIST = \{[\s\S]*?\n\};/, `const LIST = ${SCHOOLS};`),
  'finale.js': (t) => swap(swap(t, /const LEFT = \[[^\]]*\];/, `const LEFT = ${JSON.stringify(CROWD[0])};`), /const RIGHT = \[[^\]]*\];/, `const RIGHT = ${JSON.stringify(CROWD[1])};`),
  'main.js': (t) => { let s = hook ? t : t.replace(/^window\.__ddd = \{.*\};?\s*$/m, ''); if (!hook && s.includes('window.__ddd')) throw new Error('the test hook is still in the release');
    s = swap(s, 'Pick your university', 'Pick your school flag'); s = swap(s, 'The online leaderboard is not set up yet. These are your scores on this device.', 'Your best drives on this device.');
    if (YT) { // YouTube says when to pause and when to be quiet: not the browser tab, not a mute button of ours
      s = swap(s, /^document\.addEventListener\('visibilitychange', \(\) => \{.*$/m, ''); s = swap(s, /^document\.addEventListener\('visibilitychange', \(\) => schools.*$/m, '');
      s = swap(s, /^addEventListener\('blur'.*$/m, ''); s = swap(s, /^addEventListener\('pagehide'.*$/m, ''); s = s.replaceAll('document.hidden', 'asleep');
      s = swap(s, "  if (e.code === 'KeyM') { audio.setMuted(!audio.muted); syncToggles(); }\n", ''); s = swap(s, 'Your best drives on this device.', 'Your best drives.'); s = swap(s, "'Saved on this device.'", "'Saved.'");
    }
    return s; },
};
const r = await build({
  entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', minify: true, target: 'es2022', write: false, legalComments: 'none', charset: 'utf8',
  alias: { three: join(root, 'vendor/three.module.js') },
  define: YT ? { localStorage: '__save', indexedDB: 'undefined' } : {}, // progress goes to YouTube and nowhere else (start.js)
  plugins: [{ name: 'portal', setup(b) { b.onLoad({ filter: /[\\/]src[\\/][\w-]+\.js$/ }, ({ path }) => { const t = readFileSync(path, 'utf8'); return { contents: rename((EDIT[basename(path)] || ((x) => x))(t)), loader: 'js' }; }); } }],
});
const js = r.outputFiles[0].text, name = `src/game.${createHash('sha1').update(js).digest('hex').slice(0, 10)}.js`; writeFileSync(join(out, name), js);
const font = (file, range) => `@font-face{font-family:"Lilita One";font-display:swap;src:url(assets/fonts/${file}.woff2) format("woff2");unicode-range:${range}}`;
const css = `${font('lilita-ext', 'U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+1E00-1E9F,U+20A0-20AB')}${font('lilita', 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212')}\n${read('style.css')}
  body.portal :is(#friendsBtn, .signin, .legal .own, #shareBtn, #fsBtn, #fsBtn2, #lbTabs, #lbSpan, #lbAuth, #ghostBox:empty) { display: none !important; }
  body.portal #title.poster:not(.side):not(.tall) .title-card { flex-wrap: wrap; justify-content: center; row-gap: 0.25em; } body.portal #title.poster:not(.side):not(.tall) #startBtn { font-size: 1.9em; }
  ${YT ? `#loading.away { display: none; } body.asleep, body.asleep * { animation-play-state: paused !important; pointer-events: none !important; } .no-yt { display: none !important; }
  #credits .card { text-align: left; } #credits :is(h2, h3) { text-align: center; } #credits li, #credits p { font: 14px/1.5 system-ui, sans-serif; letter-spacing: 0; overflow-wrap: anywhere; } #creditsBtn { background: none; border: 0; padding: 0.5em; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }` : ''}`;
writeFileSync(join(out, 'style.css'), (await transform(css, { loader: 'css', minify: true })).code);
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true, filter: (f) => !/share\.jpg$|apple-touch-icon/.test(f) }); cpSync(join(root, 'tools/portal/fonts'), join(out, 'assets/fonts'), { recursive: true });

let page = read('index.html').replace(/<!--(?!\[)[\s\S]*?-->/g, '').replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
page = page.replace(/^\s*<(meta (property="og|name="(twitter|apple|mobile))|link (rel="(modulepreload|manifest|apple-touch-icon|preconnect)"|href="https:\/\/fonts))[^>]*>\n/gm, '');
if (YT) { // their script before anything of the game; the saved progress before the game starts; the first picture at once
  page = swap(page, '<title>', `<script src="${site.sdk}"></script>\n  <title>`); page = swap(page, /<script type="module" src="src\/main\.js[^"]*"><\/script>/, `<script src="src/start.js" data-game="./${basename(name)}"></script>`);
  const art = (f) => `assets/${f}.webp`, first = (f, m) => `  <link rel="preload" as="image" href="${f}" media="${m}" fetchpriority="high">\n`;
  page = swap(page, '</head>', `  <link rel="modulepreload" href="${name}">\n${first(art('title-art-mobile'), '(max-aspect-ratio: 10/11)')}${first(art('title-art'), '(min-aspect-ratio: 10/11)')}</head>`);
  cpSync(join(root, 'tools/portal/youtube'), join(out, 'assets'), { recursive: true }); cpSync(join(root, 'tools/portal/start.js'), join(out, 'src/start.js'));
  for (const d of ['assets/models', 'assets/hdri']) for (const f of readdirSync(join(out, d))) if (/\.(glb|bin|hdr)$/.test(f)) writeFileSync(join(out, d, `${f}.z`), gzipSync(readFileSync(join(out, d, f)), { level: 9 })); // src/unpack.js
} else { page = swap(page, /src="src\/main\.js[^"]*"/, `src="${name}"`); page = swap(page, '</head>', `  <script src="${site.sdk}"></script>\n</head>`); }
page = swap(page, '<body>', '<body class="portal">');
page = swap(page, /<p class="legal">.*?<\/p>/, '<p class="legal"><a href="credits.html" target="_blank" rel="noopener">Credits</a></p>');
page = swap(page, /<div id="visits"[\s\S]*?<\/div>/, '<div id="visits" hidden></div>');
page = swap(page, /\s*<li><b>Challenge a friend<\/b>.*?<\/li>/, '');
page = swap(page, /<li>Pick your <b>university or college<\/b>:.*?<\/li>/, '<li>Pick a <b>school flag</b>: its fans wait for you at the finish line in Vancouver.</li>');
page = swap(page, /<li><b>Race friends<\/b>:.*?<\/li>\s*/, ''); page = swap(page, 'one point each, for you and your school. ', 'one point each. ');
page = swap(page, /<p id="schoolNote">.*?<\/p>/, '<p id="schoolNote">Pick a school. Its fans and its flag wait for you at the finish line in Vancouver!</p>');
page = swap(page, '<span class="lbl"> Leaderboard</span>', '<span class="lbl"> Scores</span>'); page = swap(page, '<h2>🏆 Leaderboard</h2>', '<h2>🏆 My best drives</h2>'); page = swap(page, '🏆 Leaderboard</button>', '🏆 Scores</button>');
page = swap(page, 'like McGill or Sheridan', 'like Lobster or Zamboni'); page = swap(page, "I'm not in school", 'No school, thanks');
if (YT) {
  // no links to other sites and no page of its own: the credits become a panel, with the addresses written out
  const body = read('credits.html').match(/<body>([\s\S]*)<\/body>/)[1].replace(/<p><a href="\.\/">.*?<\/p>/, '').replace(/<h1>.*?<\/h1>/, '').replaceAll('h2>', 'h3>').replace(/<a href="https:\/\/([^"]+)">(.*?)<\/a>/g, '$2 ($1)');
  page = swap(page, '<a href="credits.html" target="_blank" rel="noopener">Credits</a>', '<button id="creditsBtn">Credits</button>');
  page = swap(page, '<section id="results"', `<section id="credits" class="screen modal hidden"><div class="card"><h2>Credits</h2>${body}<button class="btn primary" data-close>Close</button></div></section>\n  <section id="results"`);
  page = swap(page, '<button class="btn dark sm" id="soundToggle">', '<button class="btn dark sm no-yt" id="soundToggle">'); page = swap(page, '<div><kbd>H</kbd> Horn</div><div><kbd>M</kbd> Mute</div>', '<div><kbd>H</kbd> Horn</div>'); page = swap(page, /\s*<div><kbd>M<\/kbd> Mute<\/div>/, '');
  page = swap(page, '<div class="set"><b>My songs</b>', '<div class="set no-yt"><b>My songs</b>'); page = swap(page, 'class="fine" id="songNote"', 'class="fine no-yt" id="songNote"');
} else writeFileSync(join(out, 'credits.html'), swap(read('credits.html'), '<p><a href="./">← Double Double</a></p>', ''));
page = rename(page); writeFileSync(join(out, 'index.html'), page);
if (YT && /<a\s/.test(page)) throw new Error('a link is left in the page');

// the last check: no real names, and nothing on the page that calls another site
for (const f of [name, 'index.html']) { const t = readFileSync(join(out, f), 'utf8'), m = t.match(REAL); if (m) throw new Error(`${f}: "${t.slice(Math.max(0, m.index - 60), m.index + 60)}"`); }
const files = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(out);
const mb = files.reduce((n, f) => n + statSync(f).size, 0) / 1048576;
if (mb > site.most[0] || files.length > site.most[2] || files.some((f) => statSync(f).size > site.most[1] * 1048576)) throw new Error(`too big for ${site.title}: ${mb.toFixed(1)} MB, ${files.length} files`);
if (YT && files.some((f) => /[^\w.-]/.test(basename(f)))) throw new Error('a file name YouTube does not take');
if (hook) { console.log('test copy', name); process.exit(0); }
execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1][:-4], "zip", sys.argv[2])', zip, out]); if (!existsSync(zip)) throw new Error('no zip');
console.log(name, `${mb.toFixed(1)} MB in ${files.length} files, zip ${(statSync(zip).size / 1048576).toFixed(1)} MB`);
