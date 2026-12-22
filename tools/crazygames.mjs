// Builds the copy for CrazyGames into dist/crazygames/ and packs it as dist/double-double-crazygames.zip.
// The same game as the site, without sign-in, sharing, visitor counting, full screen buttons and real names
// (tools/portal/), and with everything it needs inside, so it only talks to CrazyGames.   node tools/crazygames.mjs
// With --hook it goes to dist/crazygames-test/ and keeps the test hook, to look around in it. Never upload that one.
import { build, transform } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CROWD, NAMES, REAL, SCHOOLS } from './portal/names.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), hook = process.argv.includes('--hook'), out = join(root, hook ? 'dist/crazygames-test' : 'dist/crazygames'), zip = join(root, 'dist/double-double-crazygames.zip');
rmSync(out, { recursive: true, force: true }); if (!hook) rmSync(zip, { force: true }); mkdirSync(join(out, 'src'), { recursive: true });
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const rename = (t) => NAMES.reduce((s, [real, made]) => s.replaceAll(real, made), t);
// every change must find its place, so an edit of the game can't quietly put something back
const swap = (t, a, b) => { if (typeof a === 'string' ? !t.includes(a) : !a.test(t)) throw new Error(`nothing to replace: ${a}`); return t.replace(a, () => b); };

const EDIT = {
  'edition.js': () => read('tools/portal/edition.js'),
  'firebase-config.js': () => 'export const firebaseConfig = null; export const xSignIn = false;', // scores stay on the device
  'visits.js': () => 'export const setupVisits = (store, box, row) => { box.remove(); row.remove(); };',
  'leaderboard.js': (t) => swap(t, /const FB = '[^']*';/, "const FB = '';"),
  'schools.js': (t) => swap(t, /const LIST = \{[\s\S]*?\n\};/, `const LIST = ${SCHOOLS};`),
  'finale.js': (t) => swap(swap(t, /const LEFT = \[[^\]]*\];/, `const LEFT = ${JSON.stringify(CROWD[0])};`), /const RIGHT = \[[^\]]*\];/, `const RIGHT = ${JSON.stringify(CROWD[1])};`),
  'main.js': (t) => { let s = hook ? t : t.replace(/^window\.__ddd = \{.*\};?\s*$/m, ''); if (!hook && s.includes('window.__ddd')) throw new Error('the test hook is still in the release');
    s = swap(s, 'Pick your university', 'Pick your school flag'); s = swap(s, 'The online leaderboard is not set up yet. These are your scores on this device.', 'Your best drives on this device.'); return s; },
};
const r = await build({
  entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', minify: true, target: 'es2022', write: false, legalComments: 'none', charset: 'utf8',
  alias: { three: join(root, 'vendor/three.module.js') },
  plugins: [{ name: 'crazygames', setup(b) { b.onLoad({ filter: /[\\/]src[\\/][\w-]+\.js$/ }, ({ path }) => { const t = readFileSync(path, 'utf8'); return { contents: rename((EDIT[basename(path)] || ((x) => x))(t)), loader: 'js' }; }); } }],
});
const js = r.outputFiles[0].text, name = `src/game.${createHash('sha1').update(js).digest('hex').slice(0, 10)}.js`; writeFileSync(join(out, name), js);
const font = (file, range) => `@font-face{font-family:"Lilita One";font-display:swap;src:url(assets/fonts/${file}.woff2) format("woff2");unicode-range:${range}}`;
const css = `${font('lilita-ext', 'U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+1E00-1E9F,U+20A0-20AB')}${font('lilita', 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212')}\n${read('style.css')}
  body.portal :is(.signin, .legal .own, #shareBtn, #fsBtn, #fsBtn2, #lbTabs, #lbSpan, #lbAuth, #ghostBox:empty) { display: none !important; }
  body.portal #title.poster:not(.side):not(.tall) .title-card { flex-wrap: wrap; justify-content: center; row-gap: 0.25em; } body.portal #title.poster:not(.side):not(.tall) #startBtn { font-size: 1.9em; }`;
writeFileSync(join(out, 'style.css'), (await transform(css, { loader: 'css', minify: true })).code);
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true, filter: (f) => !/share\.jpg$|apple-touch-icon/.test(f) }); cpSync(join(root, 'tools/portal/fonts'), join(out, 'assets/fonts'), { recursive: true });

let page = read('index.html').replace(/<!--(?!\[)[\s\S]*?-->/g, '').replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
page = page.replace(/^\s*<(meta (property="og|name="(twitter|apple|mobile))|link (rel="(modulepreload|manifest|apple-touch-icon|preconnect)"|href="https:\/\/fonts))[^>]*>\n/gm, '');
page = swap(page, /src="src\/main\.js[^"]*"/, `src="${name}"`);
page = swap(page, '</head>', '  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n</head>');
page = swap(page, '<body>', '<body class="portal">');
page = swap(page, /<p class="legal">.*?<\/p>/, '<p class="legal"><a href="credits.html" target="_blank" rel="noopener">Credits</a></p>');
page = swap(page, /<div id="visits"[\s\S]*?<\/div>/, '<div id="visits" hidden></div>');
page = swap(page, /\s*<li><b>Challenge a friend<\/b>.*?<\/li>/, '');
page = swap(page, /<li>Pick your <b>university or college<\/b>:.*?<\/li>/, '<li>Pick a <b>school flag</b>: its fans wait for you at the finish line in Vancouver.</li>');
page = swap(page, 'one point each, for you and your school. ', 'one point each. ');
page = swap(page, /<p id="schoolNote">.*?<\/p>/, '<p id="schoolNote">Pick a school. Its fans and its flag wait for you at the finish line in Vancouver!</p>');
page = swap(page, '<span class="lbl"> Leaderboard</span>', '<span class="lbl"> Scores</span>'); page = swap(page, '<h2>🏆 Leaderboard</h2>', '<h2>🏆 My best drives</h2>'); page = swap(page, '🏆 Leaderboard</button>', '🏆 Scores</button>');
page = swap(page, 'like McGill or Sheridan', 'like Lobster or Zamboni'); page = swap(page, "I'm not in school", 'No school, thanks');
page = rename(page); writeFileSync(join(out, 'index.html'), page);
writeFileSync(join(out, 'credits.html'), swap(read('credits.html'), '<p><a href="./">← Double Double</a></p>', ''));

// the last check: no real names, and nothing on the page that calls another site
for (const f of [name, 'index.html']) { const t = readFileSync(join(out, f), 'utf8'), m = t.match(REAL); if (m) throw new Error(`${f}: "${t.slice(Math.max(0, m.index - 60), m.index + 60)}"`); }
const files = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(out);
const mb = files.reduce((n, f) => n + statSync(f).size, 0) / 1048576;
if (mb > 50 || files.length > 1500) throw new Error(`too big for CrazyGames: ${mb.toFixed(1)} MB, ${files.length} files`);
if (hook) { console.log('test copy', name); process.exit(0); }
execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1][:-4], "zip", sys.argv[2])', zip, out]); if (!existsSync(zip)) throw new Error('no zip');
console.log(name, `${mb.toFixed(1)} MB in ${files.length} files, zip ${(statSync(zip).size / 1048576).toFixed(1)} MB`);
