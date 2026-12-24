// Builds the public copy of the game into dist/: one scrambled script (names shortened, comments and test
// hooks removed), only the files the game loads, and strict security headers.   node tools/release.mjs
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist');
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'src'), { recursive: true });
const hash = (b, how = 'sha1', as = 'hex') => createHash(how).update(b).digest(as);

const r = await build({
  entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', minify: true, target: 'es2022', write: false, legalComments: 'none', charset: 'utf8',
  external: ['https://*'], alias: { three: join(root, 'vendor/three.module.js') },
  plugins: [{ name: 'no-test-hooks', setup(b) { b.onLoad({ filter: /src[\\/]main\.js$/ }, ({ path }) => {
    const code = readFileSync(path, 'utf8'), clean = code.replace(/^window\.__ddd = \{.*\};?\s*$/m, ''); // the hook lets anyone set their score from the console
    if (clean.includes('window.__ddd')) throw new Error('the test hook is still in the release'); return { contents: clean, loader: 'js' }; }); } }],
});
const js = r.outputFiles[0].contents, name = `src/game.${hash(js).slice(0, 10)}.js`; writeFileSync(join(out, name), js);
writeFileSync(join(out, 'style.css'), (await transform(readFileSync(join(root, 'style.css'), 'utf8'), { loader: 'css', minify: true })).code);
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true });
for (const f of ['privacy.html', 'terms.html', 'credits.html', 'app.webmanifest']) cpSync(join(root, f), join(out, f));

let page = readFileSync(join(root, 'index.html'), 'utf8').replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '').replace(/src="src\/main\.js[^"]*"/, `src="${name}"`).replace(/<!--(?!\[)[\s\S]*?-->/g, '').replace(/^\s*<link rel="modulepreload"[^>]*>\n/gm, '');
page = page.replace(/<!doctype html>/i, (d) => `${d}\n<!-- © 2026 Shrujal Bhandari. All rights reserved. Copying or reusing this game's code is not allowed. Third-party models are credited in the game's asset list. -->`);
writeFileSync(join(out, 'index.html'), page);
const inline = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${hash(m[1], 'sha256', 'base64')}'`);
const fire = 'https://double-double-game.firebaseapp.com', recaptcha = 'https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/';
const csp = [
  "default-src 'none'", `script-src 'self' 'wasm-unsafe-eval' ${inline.join(' ')} https://www.gstatic.com/firebasejs/ https://apis.google.com https://www.googletagmanager.com/gtag/ ${recaptcha}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com', "img-src 'self' data: blob: https://*.googleusercontent.com https://pbs.twimg.com https://*.google-analytics.com https://www.googletagmanager.com",
  `connect-src 'self' wss://double-double.shrujalbhandari.in data: blob: https://*.googleapis.com ${fire} https://www.google.com/recaptcha/ https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`, "media-src 'self' blob:", "worker-src 'self' blob:", `frame-src ${fire} https://accounts.google.com ${recaptcha}`,
  "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "object-src 'none'",
].join('; ');
writeFileSync(join(root, 'dist', '_headers'), `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
/src/*
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  Cache-Control: public, max-age=86400
`);
writeFileSync(join(out, '_redirects'), '/Double-Double/* /:splat 301\n/Double-Double / 301\n'); // the game used to live in a folder
if (csp.length > 1900) throw new Error('the security header is too long for Cloudflare');
console.log(name, `${(js.length / 1024).toFixed(0)} KB`, 'header', csp.length);
