// Sound effects, synthesised in code and rendered once into short clips. No recordings, so no licences
// and nothing to download. Each clip is built from a few layers (impact, body, debris, voice), several
// have more than one take, and playback varies the pitch slightly so repeats do not sound the same.
const SR = 32000, TAU = Math.PI * 2;

class Clip {
  constructor(dur, seed = 1) { this.d = new Float32Array(Math.ceil(dur * SR)); this.s = seed * 7919 + 13; }
  rnd() { this.s = (Math.imul(this.s, 1103515245) + 12345) & 0x7fffffff; return this.s / 0x7fffffff; }
  // attack then exponential decay; `hold` keeps it level first
  static env(t, dur, atk, hold = 0) { return t < atk ? t / atk : t < atk + hold ? 1 : Math.exp(-5.5 * (t - atk - hold) / Math.max(0.001, dur - atk - hold)); }
  // filtered noise; the filter frequency glides from f to f1. mode: lp, bp, hp
  noise(t0, dur, f, { f1 = f, q = 0.8, vol = 1, atk = 0.002, hold = 0, mode = 'bp', grain = 0 } = {}) {
    const o = Math.floor(t0 * SR), n = Math.min(this.d.length - o, Math.floor(dur * SR)); let lo = 0, bd = 0, g = 1, k = 0; const damp = 1 / q;
    for (let i = 0; i < n; i++) {
      const t = i / SR; if (!(i & 15)) k = 2 * Math.sin(Math.PI * Math.min(0.23, f * (f1 / f) ** (t / dur) / SR));
      if (grain && this.rnd() < grain / SR) g = 0.3 + this.rnd() * 1.4; else if (grain) g *= 0.9985; // crackle, gravel, debris
      const x = (this.rnd() * 2 - 1) * g; lo += k * bd; const hi = x - lo - bd * Math.min(damp, 2 - k); bd += k * hi;
      this.d[o + i] += (mode === 'lp' ? lo : mode === 'hp' ? hi : bd) * vol * Clip.env(t, dur, atk, hold);
    }
    return this;
  }
  tone(t0, dur, f, { f1 = f, vol = 1, atk = 0.002, hold = 0, wave = 'sin', fm = 0, ratio = 2, vib = 0, vr = 6 } = {}) {
    const o = Math.floor(t0 * SR), n = Math.min(this.d.length - o, Math.floor(dur * SR)); let p = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, fr = f * (f1 / f) ** (t / dur) * (1 + vib * Math.sin(TAU * vr * t)), e = Clip.env(t, dur, atk, hold);
      p += fr / SR; m += fr * ratio / SR; const a = TAU * p + (fm ? fm * e * Math.sin(TAU * m) : 0);
      const x = wave === 'sin' ? Math.sin(a) : wave === 'tri' ? Math.asin(Math.sin(a)) * 0.6366 : Math.tanh(3 * Math.sin(a)) * 0.8;
      this.d[o + i] += x * vol * e;
    }
    return this;
  }
  // struck objects: a handful of ringing modes [frequency, level, seconds]
  modes(t0, list, vol = 1) { for (const [f, a, dur] of list) this.tone(t0, dur, f, { vol: a * vol, atk: 0.0008 }); return this; }
  // a voice: buzzy source through three moving vowel resonances. path: [[share of time, pitch, vowel], ...]
  voice(t0, dur, path, { vol = 1, size = 1, breath = 0.06, nasal = 0 } = {}) {
    const V = { a: [800, 1250, 2600], o: [480, 850, 2500], u: [330, 750, 2350], e: [530, 1850, 2550], i: [290, 2250, 3000], w: [300, 640, 2200], y: [270, 2200, 2900] };
    const o = Math.floor(t0 * SR), n = Math.min(this.d.length - o, Math.floor(dur * SR)), F = [[0, 0], [0, 0], [0, 0]], amp = [1, 0.65, 0.28]; let p = 0, C = [];
    for (let i = 0; i < n; i++) {
      const u = i / n; let j = 0; while (j < path.length - 2 && u > path[j + 1][0]) j++;
      const A = path[j], B = path[j + 1] || A, q = Math.min(1, (u - A[0]) / Math.max(0.01, B[0] - A[0])), pitch = A[1] + (B[1] - A[1]) * q;
      p += pitch * (1 + 0.012 * Math.sin(TAU * 5.5 * i / SR)) / SR; if (p > 1) p -= 1;
      const src = (p < 0.55 ? Math.sin(Math.PI * p / 0.55) ** 2 : -0.9 * Math.exp(-(p - 0.55) * 14)) + (this.rnd() * 2 - 1) * breath;
      if (!(i & 31)) C = V[A[2]].map((v, k) => { const f = (v + (V[B[2]][k] - v) * q) * size, r = Math.exp(-Math.PI * (70 + k * 45 + nasal) / SR); return [2 * r * Math.cos(TAU * f / SR), -r * r, (1 - r) * 5]; });
      let out = 0; for (let k = 0; k < 3; k++) { const s = F[k], y = C[k][2] * src + C[k][0] * s[0] + C[k][1] * s[1]; s[1] = s[0]; s[0] = y; out += y * amp[k]; }
      this.d[o + i] += out * vol * Math.min(1, u * 14, (1 - u) * 5);
    }
    return this;
  }
  drive(k) { const d = this.d; for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) / Math.tanh(k); return this; }
  // street reflections: a few early echoes and a short diffuse tail
  room(mix = 0.22) {
    const d = this.d, taps = [[0.019, 0.5], [0.031, 0.42], [0.047, 0.34], [0.071, 0.27], [0.103, 0.2], [0.149, 0.14]].map(([t, g]) => [Math.floor(t * SR), g * mix * 2]); let lp = 0;
    const src = d.slice(); for (let i = 0; i < d.length; i++) { let w = 0; for (const [n, g] of taps) if (i >= n) w += src[i - n] * g; lp += (w - lp) * 0.45; d[i] += lp; }
    return this;
  }
  // round off the sharp top end and the click at the start, so nothing stings through headphones
  mellow(cut) { const d = this.d, k = 1 - Math.exp(-TAU * cut / SR); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += (d[i] - a) * k; b += (a - b) * k; d[i] = b; } return this; }
  done(peak = 0.9, cut = 3000) {
    this.mellow(cut); const d = this.d, on = 160; for (let i = 0; i < on; i++) d[i] *= i / on;
    const fade = Math.min(d.length, 400); let m = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; }
    const g = peak / (m || 1); for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, (d.length - i) / fade); return d;
  }
  // make the end run into the beginning, for loops
  loop(x = 0.12) { const n = Math.floor(x * SR), d = this.d, L = d.length - n, out = d.slice(0, L); for (let i = 0; i < n; i++) { const k = i / n; out[i] = d[i] * Math.sqrt(k) + d[L + i] * Math.sqrt(1 - k); } this.d = out; return this; }
  norm(peak = 0.8, cut = 1800) { this.mellow(cut); let m = 0; for (const v of this.d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < this.d.length; i++) this.d[i] *= peak / (m || 1); return this.d; }
}
const C = (dur, seed) => new Clip(dur, seed);
const thump = (c, t, f = 90, vol = 1, dur = 0.28) => c.tone(t, dur, f * 1.5, { f1: f * 0.7, vol: vol * 0.8, atk: 0.008 }).noise(t, 0.05, 700, { vol: vol * 0.35, mode: 'lp', atk: 0.006 });
const glass = (c, t, n, vol) => { for (let i = 0; i < n; i++) c.tone(t + c.rnd() ** 1.6 * 0.5, 0.05 + c.rnd() * 0.16, 2600 + c.rnd() * 6500, { vol: vol * (0.3 + c.rnd() * 0.7), atk: 0.0006 }); return c.noise(t, 0.3, 7000, { vol: vol * 1.4, mode: 'hp', grain: 180 }); };
const bell = (c, t, f, vol = 1, dur = 0.9) => c.modes(t, [[f, 1, dur], [f * 2.76, 0.45, dur * 0.6], [f * 5.4, 0.22, dur * 0.35], [f * 1.005, 0.5, dur]], vol);
const mallet = (c, t, f, vol = 1, dur = 0.35) => c.modes(t, [[f, 1, dur], [f * 3.93, 0.28, dur * 0.35], [f * 9.2, 0.1, 0.05]], vol);

// name: number of takes, then the recipe (k = take)
const RECIPES = {
  // things to collect
  coffee: [1, () => { const c = C(0.95); [659, 831, 988, 1319].forEach((f, i) => mallet(c, i * 0.055, f, 0.6, 0.5)); c.noise(0.02, 0.16, 900, { f1: 2600, q: 3, vol: 0.5, atk: 0.05 }); c.tone(0.2, 0.55, 220, { f1: 1500, vol: 0.28, atk: 0.25, wave: 'tri' }); return c.noise(0.2, 0.6, 700, { f1: 6500, vol: 0.4, atk: 0.35, q: 1.5 }).room().done(); }],
  timbits: [2, (k) => { const c = C(0.6, k + 1); [784, 988, 1175 + k * 144].forEach((f, i) => { mallet(c, i * 0.075, f, 0.8); c.tone(i * 0.075, 0.07, f * 0.5, { f1: f * 0.8, vol: 0.3 }); }); return c.noise(0, 0.05, 2500, { vol: 0.5 }).room().done(); }],
  // a happy crowd: soft noise that swells, with a few voices in it
  cheer: [2, (k) => { const c = C(4.6, k * 7 + 3); c.noise(0, 4.5, 950, { f1: 1250, q: 0.9, vol: 0.5, atk: 0.7, hold: 1.6 }).noise(0.1, 4.2, 1900, { f1: 1500, q: 1.2, vol: 0.28, atk: 0.9, hold: 1.2 }); for (let i = 0; i < 15; i++) { const t = c.rnd() * 2.6, f = 170 + c.rnd() * 230; c.voice(t, 0.9 + c.rnd() * 0.7, [[0, f, 'u'], [0.35, f * 1.45, 'o'], [1, f * 1.2, 'e']], { vol: 0.09 + c.rnd() * 0.07, breath: 0.25 }); } return c.room(0.4).done(0.6, 1900); }],
  coin: [3, (k) => { const c = C(0.45, k + 1), f = [784, 880, 988][k]; mallet(c, 0, f, 0.5, 0.3); mallet(c, 0.05, f * 1.5, 0.4, 0.35); return c.room(0.2).done(0.55, 2600); }],
  bolt: [1, () => { const c = C(1.1); [523, 784, 1047].forEach((f, i) => mallet(c, i * 0.07, f, 0.55, 0.6)); c.tone(0, 0.8, 262, { f1: 523, vol: 0.2, atk: 0.2 }); return c.room(0.3).done(0.75, 2400); }],
  driveThru: [1, () => { const c = C(1.7); bell(c, 0, 988, 0.7, 0.8); bell(c, 0.28, 784, 0.8, 1.1); c.noise(0.72, 0.05, 3500, { vol: 0.9 }); bell(c, 0.76, 2093, 0.7, 0.7); return bell(c, 0.8, 2637, 0.5, 0.7).room().done(); }],
  // boost
  boostOn: [1, () => { const c = C(1.5); c.noise(0, 1.45, 260, { f1: 900, q: 0.7, vol: 0.9, atk: 0.35, hold: 0.2 }); [262, 392, 523, 659].forEach((f, i) => c.tone(0.04 + i * 0.09, 1.25 - i * 0.09, f, { vol: 0.2, atk: 0.16, hold: 0.1 })); return c.room(0.3).done(0.7, 2200); }],
  boostOff: [1, () => { const c = C(0.8); c.noise(0, 0.75, 900, { f1: 260, q: 0.7, vol: 0.8, atk: 0.06, hold: 0.05 }); return c.tone(0, 0.5, 523, { f1: 392, vol: 0.14, atk: 0.05 }).room(0.2).done(0.6, 1800); }],
  boostEmpty: [1, () => { const c = C(0.7); mallet(c, 0, 392, 0.6, 0.35); mallet(c, 0.13, 294, 0.6, 0.45); return c.room(0.2).done(0.6, 1800); }],
  // brakes
  skid: [2, (k) => C(0.6, k + 3).noise(0, 0.55, 900 + k * 90, { f1: 520, q: 1.6, vol: 1, atk: 0.05, hold: 0.1 }).tone(0, 0.5, 520 + k * 30, { f1: 430, vol: 0.22, atk: 0.05, hold: 0.08, vib: 0.02, vr: 21, wave: 'tri' }).done(0.75, 1900)],
  brakeHiss: [1, () => C(0.5).noise(0, 0.45, 900, { f1: 500, vol: 1, q: 0.7, atk: 0.05, hold: 0.05 }).done(0.6, 2200)],
  // what you hit, by what it is made of
  plastic: [3, (k) => { const c = C(0.4, k + 1), f = 300 + k * 60; thump(c, 0, 120, 0.5, 0.12); c.modes(0, [[f, 1, 0.16], [f * 1.72, 0.6, 0.11], [f * 2.9, 0.35, 0.07]], 1); return c.modes(0.15, [[f * 1.15, 0.35, 0.09], [f * 2, 0.2, 0.06]], 1).noise(0, 0.03, 2600, { vol: 0.8 }).room().done(); }],
  rubber: [2, (k) => C(0.45, k).tone(0, 0.4, 190 + k * 30, { f1: 330, vol: 1, vib: 0.22, vr: 19, wave: 'tri' }).noise(0, 0.03, 1500, { vol: 0.6 }).room().done()],
  wood: [3, (k) => { const c = C(0.6, k + 5); for (let i = 0; i < 4; i++) c.noise(i * 0.022 + c.rnd() * 0.01, 0.05, 1300 + c.rnd() * 1800, { q: 2, vol: 1 - i * 0.15 }); c.modes(0, [[210 + k * 25, 0.9, 0.14], [470, 0.7, 0.1], [890, 0.4, 0.07]], 1); return c.noise(0.08, 0.45, 2400, { vol: 0.6, grain: 60 }).room().done(); }],
  sheet: [2, (k) => { const c = C(0.95, k + 2); const f = 180 + k * 35; c.modes(0, [[f, 0.7, 0.7], [f * 2.3, 0.6, 0.6], [f * 3.9, 0.5, 0.5], [f * 6.1, 0.4, 0.35], [f * 9.7, 0.3, 0.25]], 1); c.tone(0.02, 0.7, f * 1.5, { vol: 0.4, vib: 0.12, vr: 13, fm: 2 }); return c.noise(0, 0.12, 3200, { vol: 0.9 }).room().done(); }],
  clatter: [3, (k) => { const c = C(0.8, k + 9); thump(c, 0, 110, 0.7, 0.16); for (let i = 0; i < 8; i++) { const t = (i / 8) ** 1.3 * 0.5, f = 700 + c.rnd() * 2600; c.modes(t, [[f, 0.6, 0.09], [f * 1.63, 0.35, 0.06], [f * 2.4, 0.2, 0.04]], 1 - i * 0.09); } bell(c, 0.05, 2350 + k * 160, 0.3, 0.4); return c.noise(0, 0.1, 2200, { vol: 0.8 }).room().done(); }],
  car: [3, (k) => { const c = C(1.05, k + 20); thump(c, 0, 62 + k * 6, 1.3, 0.35); c.noise(0, 0.26, 900, { f1: 420, vol: 1.6, q: 0.7, grain: 260 }); c.modes(0.01, [[160 + k * 20, 0.6, 0.3], [417, 0.5, 0.25], [733, 0.4, 0.2], [1210, 0.3, 0.15]], 1); return glass(c, 0.03, 12, 0.28).drive(1.2).room(0.25).done(); }],
  huge: [2, (k) => { const c = C(1.7, k + 30); thump(c, 0, 45, 1.6, 0.7); c.noise(0, 0.6, 600, { f1: 240, vol: 1.8, q: 0.7, grain: 200 }); c.modes(0, [[92, 0.8, 1.2], [213, 0.6, 1], [377, 0.5, 0.8], [641, 0.4, 0.6], [1033, 0.25, 0.5]], 1); c.tone(0.15, 0.9, 820, { f1: 430, vol: 0.12, fm: 3, ratio: 1.41, atk: 0.1 }); return glass(c, 0.06, 18, 0.22).drive(1.2).room(0.3).done(); }],
  soft: [2, (k) => C(0.45, k + 4).tone(0, 0.22, 150, { f1: 60, vol: 1 }).noise(0, 0.35, 650, { f1: 280, vol: 0.9, mode: 'lp', grain: 90 }).noise(0.02, 0.35, 4200, { vol: 0.25, grain: 70 }).done()],
  spring: [1, () => { const c = C(0.7); for (let i = 0; i < 3; i++) c.tone(i * 0.03, 0.6, 230 + i * 140, { f1: 260 + i * 160, vol: 0.5 / (i + 1), vib: 0.3, vr: 24 - i * 3 }); return c.room().done(); }],
  splash: [2, (k) => { const c = C(0.9, k + 6); c.noise(0, 0.75, 1500, { f1: 3800, vol: 1, atk: 0.02, hold: 0.06, q: 0.6 }); for (let i = 0; i < 9; i++) { const t = 0.1 + c.rnd() * 0.5, f = 500 + c.rnd() * 900; c.tone(t, 0.06, f, { f1: f * 1.8, vol: 0.16 }); } return c.tone(0, 0.18, 130, { f1: 55, vol: 0.7 }).done(); }],
  // people and animals
  yelp: [6, (k) => { const base = [165, 290, 190, 330, 140, 255][k], c = C(0.75, k + 40), z = base > 220 ? 1.17 : 1; const p = [
    [[0, base, 'w'], [0.22, base * 1.6, 'o'], [0.5, base * 1.9, 'a'], [1, base * 1.1, 'a']], // whoa!
    [[0, base * 1.2, 'a'], [0.25, base * 1.9, 'a'], [1, base * 0.9, 'a']],                   // aah!
    [[0, base, 'e'], [0.3, base * 1.7, 'e'], [0.6, base * 1.5, 'y'], [1, base * 1.2, 'i']],  // hey!
    [[0, base, 'o'], [0.35, base * 1.5, 'u'], [1, base * 0.7, 'u']],                         // ooh!
    [[0, base * 1.3, 'o'], [0.2, base * 1.4, 'u'], [1, base * 0.7, 'w']],                    // oof!
    [[0, base, 'a'], [0.4, base * 2, 'i'], [1, base * 2.2, 'i']]][k];                         // aiee!
    return c.voice(0, k === 4 ? 0.34 : 0.58, p, { size: z }).room(0.2).done(); }],
  goose: [2, (k) => { const c = C(0.6, k + 50); for (let i = 0; i < 2; i++) c.voice(i * 0.24, 0.2, [[0, 370 + k * 40, 'e'], [0.4, 560 + k * 40, 'a'], [1, 400, 'e']], { size: 1.15, nasal: 160, breath: 0.2 }); return c.noise(0, 0.4, 5000, { vol: 0.12, grain: 60 }).drive(1.2).room().done(); }],
  raccoon: [2, (k) => { const c = C(0.65, k + 60); for (let i = 0; i < 6; i++) c.voice(i * 0.085, 0.07, [[0, 620 + k * 60 + i * 25, 'i'], [1, 820 + k * 60, 'e']], { size: 1.35, breath: 0.35 }); return c.drive(1.1).done(); }],
  moose: [1, () => { const c = C(1.4); c.voice(0, 1.2, [[0, 85, 'u'], [0.3, 165, 'o'], [0.7, 150, 'a'], [1, 80, 'u']], { size: 0.62, breath: 0.2 }); return thump(c, 0, 50, 0.12, 0.4).drive(1.2).room(0.3).done(); }],
  // road
  pothole: [2, (k) => { const c = C(0.5, k + 70); thump(c, 0, 58, 1.2, 0.2); thump(c, 0.085, 74, 0.8, 0.16); c.modes(0.01, [[310, 0.4, 0.1], [742, 0.3, 0.07], [1490, 0.18, 0.05]], 1); return c.tone(0.13, 0.22, 640, { f1: 520, vol: 0.09, vib: 0.08, vr: 15 }).drive(1.1).done(); }],
  puddle: [2, (k) => C(0.7, k + 75).noise(0, 0.6, 1100, { f1: 1900, vol: 1, atk: 0.03, hold: 0.08, q: 0.6 }).noise(0, 0.3, 500, { vol: 0.8, mode: 'lp' }).done()],
  ice: [1, () => { const c = C(1); c.noise(0, 0.9, 1500, { f1: 2300, q: 2, vol: 0.9, atk: 0.12, hold: 0.2 }); for (let i = 0; i < 8; i++) c.tone(i * 0.07 + c.rnd() * 0.03, 0.25, 1400 + c.rnd() * 1300, { vol: 0.16 }); return c.room().done(); }],
  curb: [2, (k) => C(0.22, k + 80).noise(0, 0.2, 800, { q: 1.5, vol: 1, grain: 300 }).noise(0, 0.18, 1500, { q: 1.5, vol: 0.3, grain: 220 }).done()],
  pass: [2, (k) => { const c = C(0.55, k + 85); return c.noise(0, 0.5, 1500 + k * 250, { f1: 420, vol: 1, atk: 0.16, hold: 0.03, q: 1.1 }).tone(0, 0.5, 210, { f1: 120, vol: 0.25, atk: 0.16, wave: 'tri' }).done(); }],
  // jumps
  takeoff: [1, () => C(0.9).noise(0, 0.8, 500, { f1: 2400, q: 1, vol: 1, atk: 0.12, hold: 0.1 }).tone(0, 0.7, 240, { f1: 760, vol: 0.25, atk: 0.1, wave: 'tri' }).done()],
  land: [1, () => { const c = C(0.9); thump(c, 0, 48, 1.6, 0.4); thump(c, 0.16, 62, 0.7, 0.22); c.modes(0.01, [[268, 0.4, 0.14], [655, 0.3, 0.09]], 1); return c.noise(0, 0.35, 1800, { vol: 0.7, grain: 160 }).tone(0.2, 0.3, 700, { f1: 560, vol: 0.08, vib: 0.1, vr: 12 }).drive(1.1).room().done(); }],
  gapWarn: [1, () => { const c = C(0.95); for (let i = 0; i < 3; i++) { mallet(c, i * 0.22, 784, 0.7, 0.3); mallet(c, i * 0.22, 988, 0.4, 0.3); } return c.room(0.15).done(0.7, 2600); }],
  fall: [1, () => { const c = C(1.9); c.tone(0, 0.62, 1500, { f1: 320, vol: 0.5, hold: 0.4, atk: 0.03, vib: 0.015 }); thump(c, 0.66, 46, 1.6, 0.6); c.noise(0.66, 0.6, 700, { f1: 260, vol: 1.6, q: 0.7, grain: 220 }); return glass(c, 0.7, 16, 0.25).drive(1.2).room(0.3).done(); }],
  // police
  star: [1, () => { const c = C(0.9); mallet(c, 0, 587, 0.8, 0.4); mallet(c, 0.14, 880, 0.8, 0.5); return c.room(0.25).done(0.7, 2600); }],
  radio: [2, (k) => { const c = C(1, k + 90); c.noise(0, 0.05, 3000, { vol: 0.8 }); for (let i = 0; i < 5; i++) c.voice(0.07 + i * 0.14, 0.12, [[0, 130 + c.rnd() * 40, 'aoeui'[(c.rnd() * 5) | 0]], [1, 120 + c.rnd() * 30, 'aoeui'[(c.rnd() * 5) | 0]]], { vol: 0.9, breath: 0.25 }); return c.noise(0.05, 0.8, 1800, { vol: 0.12, hold: 0.6 }).tone(0.84, 0.1, 1050, { vol: 0.5 }).drive(3).done(); }],
  escaped: [1, () => { const c = C(1); [523, 659, 784, 1047].forEach((f, i) => mallet(c, i * 0.09, f, 0.7, 0.6)); return c.room().done(); }],
  sirenDie: [1, () => C(1.1).tone(0, 1, 1100, { f1: 180, vol: 0.7, hold: 0.5, wave: 'tri', vib: 0.06, vr: 7 }).room().done()],
  busted: [1, () => { const c = C(1.6); c.modes(0, [[1900, 0.6, 0.1], [3150, 0.4, 0.07]], 1).modes(0.13, [[2100, 0.6, 0.12], [3400, 0.4, 0.08]], 1); [311, 294, 277, 220].forEach((f, i) => c.tone(0.32 + i * 0.24, i === 3 ? 0.6 : 0.24, f, { vol: 0.6, wave: 'tri', hold: 0.1, vib: i === 3 ? 0.04 : 0 })); return c.room().done(); }],
  // game
  comboLost: [1, () => C(0.35).tone(0, 0.3, 420, { f1: 170, vol: 0.8, wave: 'tri' }).done()],
  count: [1, () => { const c = C(0.45); mallet(c, 0, 523, 1, 0.4); return c.room(0.15).done(0.75, 2600); }],
  go: [1, () => { const c = C(1.1); [523, 659, 784, 1047].forEach((f, i) => c.tone(i * 0.02, 1, f, { vol: 0.3, wave: 'tri', atk: 0.02, hold: 0.2 })); return c.room(0.25).done(0.75, 2600); }],
  city: [1, () => { const c = C(1.5); [392, 523, 659, 784].forEach((f, i) => { c.tone(i * 0.11, 0.9 - i * 0.05, f, { vol: 0.35, wave: 'tri', hold: 0.15 }); bell(c, i * 0.11, f * 2, 0.16, 0.7); }); return c.room(0.3).done(); }],
  rush: [1, () => { const c = C(1.3, 5); for (let i = 0; i < 9; i++) bell(c, i * 0.09, i % 2 ? 2350 : 2790, 0.35, 0.3); return c.tone(0.1, 0.35, 415, { vol: 0.4, wave: 'tri', hold: 0.2 }).tone(0.55, 0.5, 415, { vol: 0.4, wave: 'tri', hold: 0.3 }).room().done(); }],
  click: [1, () => C(0.09).modes(0, [[950, 1, 0.05], [1900, 0.5, 0.03]], 1).noise(0, 0.01, 3000, { vol: 0.5 }).done()],
  back: [1, () => C(0.12).modes(0, [[640, 1, 0.07], [1180, 0.4, 0.04]], 1).done()],
  score: [1, () => { const c = C(0.9); mallet(c, 0, 784, 0.6, 0.5); return mallet(c, 0.08, 1047, 0.6, 0.6).room().done(); }],
  // loops
  squealLoop: [1, () => { const c = C(1.32, 11); for (const [f, v] of [[470, 0.3], [620, 0.16]]) c.tone(0, 1.32, f, { vol: v, hold: 1.3, atk: 0.001, vib: 0.015, vr: 19, wave: 'tri' }); return c.noise(0, 1.32, 850, { vol: 0.9, hold: 1.3, atk: 0.001, q: 0.9 }).loop().norm(0.7, 1500); }],
  boostLoop: [1, () => C(1.32, 12).noise(0, 1.32, 340, { vol: 1.4, hold: 1.3, atk: 0.001, q: 0.7 }).loop(0.3).norm(0.6, 1100)],
};

// which layers play for each thing you can hit: [clip, level, delay]
const HIT = {
  cone: [['plastic', 0.55]], bollard: [['rubber', 0.6]], water: [['plastic', 0.4], ['splash', 0.7, 0.02]], jersey: [['plastic', 0.6], ['pothole', 0.6]],
  barricade: [['wood', 0.75]], chevron: [['sheet', 0.5]], arrowboard: [['sheet', 0.5], ['car', 0.5]],
  hay: [['soft', 0.8]], couch: [['soft', 0.8], ['spring', 0.45, 0.05]],
  goose: [['soft', 0.5], ['goose', 0.7, 0.03]], raccoon: [['soft', 0.5], ['raccoon', 0.6, 0.03]], pizzacoon: [['soft', 0.5], ['raccoon', 0.6, 0.03]], moose: [['soft', 0.9], ['pothole', 0.7], ['moose', 0.85, 0.08]],
  cyclist: [['clatter', 0.65], ['yelp', 0.6, 0.05]], courier: [['clatter', 0.65], ['yelp', 0.6, 0.05]], moped: [['clatter', 0.55], ['car', 0.4], ['yelp', 0.55, 0.06]],
  heist: [['huge', 0.8], ['wood', 0.6, 0.05]], barrel: [['wood', 0.7], ['splash', 0.45, 0.04]],
  dcar: [['car', 0.8]], bus: [['huge', 0.8]], plow: [['huge', 0.9]], streetcar: [['huge', 0.95]], ctrain: [['huge', 0.95]], police: [['car', 0.9], ['sirenDie', 0.35, 0.15]],
};

export class Sfx {
  constructor() { this.raw = new Map(); this.buf = new Map(); this.lastAt = {}; this.voices = 0; this.ctx = null; this.out = null; this.loops = {}; }
  // render the clips in slices (used as a job, so it never holds up a frame)
  * prepare() { for (const [name, [takes, fn]] of Object.entries(RECIPES)) for (let k = 0; k < takes; k++) { this.raw.set(name + k, fn(k)); yield; } this.ready = true; }
  attach(ctx, out) { this.ctx = ctx; this.out = out; }
  buffer(key) {
    let b = this.buf.get(key); if (b) return b;
    const d = this.raw.get(key); if (!d) return null;
    b = this.ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); this.buf.set(key, b); this.raw.set(key, d.subarray(0, 0)); return b;
  }
  play(name, { vol = 0.6, rate = 1, vary = 0.05, when = 0, pan = 0, gap = 0.045 } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.voices > 22) return;
    const now = c.currentTime; if (now - (this.lastAt[name] ?? -9) < gap) return; this.lastAt[name] = now;
    const b = this.buffer(name + ((Math.random() * RECIPES[name][0]) | 0)); if (!b) return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol; s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.out); } else g.connect(this.out);
    this.voices++; s.onended = () => { this.voices--; }; s.start(now + when);
  }
  hit(kind, combo = 1, pan = 0) {
    for (const [name, vol, when = 0] of HIT[kind] || HIT.cone) this.play(name, { vol, when, pan });
    if (combo > 1) this.note(combo); // a rising note per hit in a row
  }
  note(n) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const scale = [0, 2, 4, 7, 9], i = Math.min(n - 2, 14), f = 523 * 2 ** ((scale[i % 5] + 12 * ((i / 5) | 0)) / 12), t = c.currentTime + 0.03, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.27);
  }
  // sustained sounds follow a level instead of being triggered
  level(name, v, rate = 1) {
    const c = this.ctx; if (!c) return; let l = this.loops[name];
    if (!l) { if (v < 0.01) return; const b = this.buffer(name + 0); if (!b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.out); s.start(); l = this.loops[name] = { s, g, v: 0 }; }
    if (Math.abs(l.v - v) < 0.005 && l.rate === rate) return; l.v = v; l.rate = rate; l.g.gain.setTargetAtTime(v, c.currentTime, 0.05); l.s.playbackRate.setTargetAtTime(rate, c.currentTime, 0.08);
  }
  quiet() { for (const k in this.loops) this.level(k, 0); }
}
export const SFX_NAMES = Object.keys(RECIPES), SFX_HITS = HIT, SFX_RATE = SR;
