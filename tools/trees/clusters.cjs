// Paints one leafy twig per season (transparent PNG): node clusters.cjs <out folder>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const SETS = { summer: [['#4f7d2a', '#6a9a34', '#87b53f', '#a4c94f', '#3d6a24'], '#5a4632', 'maple'], fall: [['#c4481a', '#e07a1f', '#f0a92c', '#a8321a', '#d9601c'], '#4d382a', 'maple'], cherry: [['#f3b9cb', '#f9d5df', '#fff0f4', '#eaa0b8', '#f6c6d4'], '#4a3530', 'petal'] };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.setContent('<canvas id=c width=512 height=512></canvas>');
  for (const k in SETS) {
    const url = await p.evaluate(([cols, bark, kind]) => {
      const c = document.getElementById('c'), g = c.getContext('2d'); g.clearRect(0, 0, 512, 512);
      let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const maple = new Path2D('M0-50 9-34C11-31 14-31 17-33L29-39 21 0C19 6 24 6 27 2L45-19 49-10C50-8 52-7 55-8L74-12 67 8C66 11 65 13 68 14L76 18 45 42C42 45 43 47 44 50L47 59 18 55C14 55 11 55 11 60L6 92H-6L-11 60C-11 55-14 55-18 55L-47 59-44 50C-43 47-42 45-45 42L-76 18-68 14C-65 13-66 11-67 8L-74-12-55-8C-52-7-50-8-49-10L-45-19-27 2C-24 6-19 6-21 0L-29-39-17-33C-14-31-11-31-9-34Z');
      const tips = []; g.strokeStyle = bark; g.lineCap = 'round';
      const twig = (x, y, a, l, w, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); for (let t = 0.25; t <= 1; t += 0.25) tips.push([x + (x2 - x) * t, y + (y2 - y) * t]); if (d) for (let i = 0; i < 3; i++) twig(x + (x2 - x) * (0.45 + i * 0.27), y + (y2 - y) * (0.45 + i * 0.27), a + (R() - 0.5) * 2.4, l * (0.55 + R() * 0.25), w * 0.6, d - 1); };
      for (let i = 0; i < 6; i++) twig(256, 256, (i / 6) * 6.283 + R() * 0.7, 88 + R() * 30, 5, 2);
      const spots = tips.map((t) => ({ x: t[0] + (R() - 0.5) * 46, y: t[1] + (R() - 0.5) * 46 })).filter((s) => Math.hypot(s.x - 256, s.y - 256) < 226).sort(() => R() - 0.5).slice(0, 330);
      spots.forEach((s, i) => {
        const f = i / spots.length, z = kind === 'petal' ? 9 + R() * 5 : 0.17 + R() * 0.11, col = cols[Math.min(cols.length - 1, (R() * cols.length) | 0)];
        g.save(); g.translate(s.x, s.y); g.rotate(R() * 6.283); if (kind === 'petal') { g.fillStyle = col; g.filter = `brightness(${0.8 + f * 0.3})`; for (let q = 0; q < 5; q++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, -z * 0.7, z * 0.45, z * 0.62, 0, 0, 7); g.fill(); } }
        else { g.scale(z, z * (0.6 + R() * 0.4)); g.fillStyle = col; g.filter = `brightness(${0.62 + f * 0.5})`; g.fill(maple); g.strokeStyle = 'rgba(255,255,220,.22)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 60); g.lineTo(0, -36); g.moveTo(0, 30); g.lineTo(44, -8); g.moveTo(0, 30); g.lineTo(-44, -8); g.stroke(); }
        g.restore();
      });
      return c.toDataURL('image/png');
    }, SETS[k]);
    fs.writeFileSync(path.join(process.argv[2], `cluster_${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
