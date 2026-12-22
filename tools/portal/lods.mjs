// Writes tools/portal/youtube/models/lods.bin (read by src/lods.js): what the game itself works out when it simplifies its
// models, on a computer and on a phone. Run it after a model has changed, with the test copy on a local server:
//   node tools/portal/build.mjs youtube --hook   then   node tools/portal/lods.mjs http://localhost:8145/
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const all = new Map(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const phone of [false, true]) {
  const p = await b.newPage({ viewport: phone ? { width: 393, height: 740 } : { width: 800, height: 450 }, isMobile: phone, hasTouch: phone });
  await p.route(/game_api|lods\.bin/, (r) => r.abort());
  await p.addInitScript(() => { window.__lods = []; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {}; });
  await p.goto(process.argv[2]); await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 });
  await p.click('#startBtn'); await p.waitForFunction(() => { const n = window.__lods.length, same = n === window.__n; window.__n = n; return same && !window.__ddd.jobs.jobs.some((j) => /proto|library/.test(j.key)); }, null, { timeout: 60000, polling: 4000 });
  for (const [k, v] of await p.evaluate(() => window.__lods.map(([k, o]) => [k, [...o]]))) all.set(k, v);
  await p.close(); console.log(phone ? 'phone' : 'computer', all.size, 'parts');
}
await b.close();
const list = Buffer.from(JSON.stringify([...all].map(([k, v]) => [k, v.length]))), data = [...all.values()].map((v) => {
  const o = Buffer.alloc(v.length * 3); let last = 0; v.forEach((x, i) => { const d = x - last, z = d < 0 ? -d * 2 - 1 : d * 2; last = x; o[i] = z & 255; o[v.length + i] = z >> 8 & 255; o[v.length * 2 + i] = z >> 16; }); return o; });
const n = Buffer.alloc(4); n.writeUInt32LE(list.length); const to = join(dirname(fileURLToPath(import.meta.url)), 'youtube/models'); mkdirSync(to, { recursive: true });
writeFileSync(join(to, 'lods.bin'), Buffer.concat([n, list, ...data])); console.log('lods.bin written');
