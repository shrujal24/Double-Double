// Tiny synthesizer: engine, sound effects and a looping chiptune. No audio files needed.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('ddd_muted') === '1';
    this.musicOn = localStorage.getItem('ddd_music') !== '0';
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);
    this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicOn ? 0.16 : 0; this.musicGain.connect(this.master);
    // engine: three detuned oscillators through a waveshaper "growl", plus filtered exhaust noise
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'square';
    this.eng3 = c.createOscillator(); this.eng3.type = 'sawtooth'; this.eng3.detune.value = 9;
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.4); }
    shaper.curve = curve;
    this.engFilter = c.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500; this.engFilter.Q.value = 2.5;
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    const g2 = c.createGain(); g2.gain.value = 0.5; const g3 = c.createGain(); g3.gain.value = 0.35;
    this.eng.connect(shaper); this.eng2.connect(g2); g2.connect(shaper); this.eng3.connect(g3); g3.connect(shaper);
    shaper.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.sfx);
    // tremolo at the firing rate gives the "brrrm" pulse
    this.trem = c.createOscillator(); this.trem.frequency.value = 20; const tg = c.createGain(); tg.gain.value = 0; this.tremGain = tg;
    this.trem.connect(tg); tg.connect(this.engGain.gain);
    this.eng.start(); this.eng2.start(); this.eng3.start(); this.trem.start();
    // noise buffer
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextNote = 0; this.step = 0;
    // looping noise beds: exhaust rumble, tyre screech, wind, ambience (city hum / waterfall / rain)
    const bed = (type, freq, q = 0.7) => {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const gg = c.createGain(); gg.gain.value = 0;
      src.connect(f); f.connect(gg); gg.connect(this.sfx); src.start();
      return { f, g: gg };
    };
    this.rumble = bed('lowpass', 180, 1);
    this.screech = bed('bandpass', 2600, 6);
    this.wind = bed('lowpass', 600, 0.5);
    this.amb = bed('lowpass', 400, 0.5);
    this.amb2 = bed('highpass', 5000, 0.5);
    this.gear = 1; this.evtT = 0;
  }
  // continuous police siren (wail), vol 0..1 by how close the cruisers are
  sirenLoop(vol, dt) {
    if (!this.ctx) return;
    if (!this.sir) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; g.gain.value = 0; o.connect(g); g.connect(this.sfx); o.start();
      this.sir = { o, g, ph: 0 };
    }
    this.sir.ph += dt;
    const f = 760 + 380 * (0.5 + 0.5 * Math.sin(this.sir.ph * 2.6));
    const t = this.ctx.currentTime;
    this.sir.o.frequency.setTargetAtTime(f, t, 0.03);
    this.sir.g.gain.setTargetAtTime(vol * 0.05, t, 0.15);
  }
  // helicopter rotor thump, vol 0..1
  chopper(vol) {
    if (!this.ctx) return;
    if (!this.chop) {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
      const am = c.createGain(); am.gain.value = 0; const g = c.createGain(); g.gain.value = 0;
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(am.gain); am.gain.value = 0.5;
      src.connect(f); f.connect(am); am.connect(g); g.connect(this.sfx); src.start(); lfo.start();
      this.chop = g;
    }
    this.chop.gain.setTargetAtTime(vol * 0.5, this.ctx.currentTime, 0.3);
  }
  busted() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 'square', 0.15, 0, i * 0.18)); }
  whoosh() { this.burst(0.5, 700, 0.3, 'bandpass'); }
  land() { this.tone(60, 0.3, 'sine', 0.6, 0.4); this.burst(0.2, 400, 0.4); }
  setMuted(m) { this.muted = m; localStorage.setItem('ddd_muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.6; }
  setMusic(on) { this.musicOn = on; localStorage.setItem('ddd_music', on ? '1' : '0'); if (this.musicGain) this.musicGain.gain.value = on ? 0.16 : 0; }

  // speed01 0..1, steer -1..1, slip 0..1 (ice / hard cornering)
  engine(speed01, boosting, running, slip = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // fake 5-speed gearbox so revs climb, drop on a shift, climb again
    const gears = [0, 0.14, 0.3, 0.48, 0.68, 1.2];
    let gear = 1; while (gear < 5 && speed01 > gears[gear]) gear++;
    if (gear !== this.gear && running) { if (gear > this.gear) this.tone(90, 0.08, 'square', 0.05, 0.6); this.gear = gear; }
    const lo = gears[gear - 1], hi = gears[gear];
    const rpm = 0.25 + 0.75 * Math.min(1, (speed01 - lo) / (hi - lo + 1e-6));
    const f = running ? 38 + rpm * 85 + (boosting ? 18 : 0) : 30;
    this.eng.frequency.setTargetAtTime(f, t, 0.06);
    this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.eng3.frequency.setTargetAtTime(f * 1.01, t, 0.06);
    this.trem.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.engFilter.frequency.setTargetAtTime(260 + rpm * 900 + (boosting ? 700 : 0), t, 0.06);
    this.engGain.gain.setTargetAtTime(running ? 0.045 + rpm * 0.04 : 0, t, 0.1);
    this.tremGain.gain.setTargetAtTime(running ? 0.02 : 0, t, 0.1);
    this.rumble.g.gain.setTargetAtTime(running ? 0.08 + speed01 * 0.12 : 0, t, 0.1);
    this.rumble.f.frequency.setTargetAtTime(120 + rpm * 160, t, 0.1);
    this.wind.g.gain.setTargetAtTime(running ? speed01 * speed01 * 0.12 + (boosting ? 0.06 : 0) : 0, t, 0.15);
    this.wind.f.frequency.setTargetAtTime(400 + speed01 * 1400, t, 0.15);
    this.screech.g.gain.setTargetAtTime(running ? Math.min(0.14, slip * 0.14) : 0, t, 0.05);
    this.screech.f.frequency.setTargetAtTime(2200 + Math.random() * 800, t, 0.05);
  }

  // Ambient soundscape per place: city hum, birds, horns, waterfall roar, rain, church bells, streetcar bells...
  ambience(zoneId, dt, near = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const beds = {
      niagara: [0.05 + (near.falls || 0) * 0.35, 300 + (near.falls || 0) * 500, 0.0],
      qew: [0.06, 250, 0], toronto: [0.09, 320, 0], hwy401: [0.05, 250, 0],
      montreal: [0.08, 300, 0], prairies: [0.04, 500, 0], calgary: [0.07, 700, 0], rockies: [0.06, 800, 0], vancouver: [0.06, 350, 0.08],
    }[zoneId] || [0.05, 300, 0];
    this.amb.g.gain.setTargetAtTime(beds[0], t, 0.5);
    this.amb.f.frequency.setTargetAtTime(beds[1], t, 0.5);
    this.amb2.g.gain.setTargetAtTime(beds[2], t, 0.5);
    this.evtT -= dt;
    if (this.evtT > 0) return;
    this.evtT = 0.8 + Math.random() * 2.2;
    const r = Math.random();
    const city = ['toronto', 'montreal', 'calgary', 'vancouver'].includes(zoneId);
    if (zoneId === 'niagara' || zoneId === 'prairies' || zoneId === 'rockies' || (city && r < 0.3)) this.bird();
    else if (city && r < 0.5) this.carHorn(0.04 + Math.random() * 0.04);
    else if (zoneId === 'toronto' && r < 0.62) this.streetcarBell();
    else if (zoneId === 'montreal' && r < 0.6) this.churchBell();
    else if ((zoneId === 'vancouver' || zoneId === 'niagara') && r < 0.75) this.seagull();
    else if ((zoneId === 'calgary' || zoneId === 'rockies') && r < 0.7) this.windGust();
    else if (city && r < 0.7) this.siren();
  }
  bird() { const b = 2400 + Math.random() * 1600; for (let i = 0; i < 3 + Math.random() * 4; i++) this.tone(b + Math.random() * 600, 0.07, 'sine', 0.035, 1.3, i * 0.11); }
  seagull() { for (let i = 0; i < 3; i++) this.tone(1300 + Math.random() * 200, 0.22, 'sawtooth', 0.025, 0.6, i * 0.28); }
  carHorn(v = 0.06) { this.tone(392, 0.32, 'square', v, 0, 0.0); this.tone(494, 0.32, 'square', v * 0.8, 0, 0.0); }
  streetcarBell() { for (let i = 0; i < 2; i++) { this.tone(1568, 0.6, 'sine', 0.06, 0, i * 0.25); this.tone(3922, 0.4, 'sine', 0.02, 0, i * 0.25); } }
  churchBell() { for (const [f, v] of [[220, 0.07], [440, 0.04], [523, 0.03], [660, 0.02]]) this.tone(f, 3.0, 'sine', v); }
  siren() { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(700, t); for (let i = 0; i < 4; i++) { o.frequency.linearRampToValueAtTime(1100, t + i * 0.8 + 0.4); o.frequency.linearRampToValueAtTime(700, t + i * 0.8 + 0.8); } g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 1); g.gain.linearRampToValueAtTime(0.0001, t + 3.2); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 3.3); }
  windGust() { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + 1); f.frequency.linearRampToValueAtTime(400, t + 2); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.8); g.gain.linearRampToValueAtTime(0.0001, t + 2); s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + 2); }

  tone(freq, dur, type = 'square', vol = 0.2, slide = 0, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(dur, freq = 800, vol = 0.4, type = 'lowpass') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + dur);
  }

  knock(combo) { this.tone(140, 0.12, 'sine', 0.35, 0.5); this.burst(0.1, 1500, 0.25); this.tone(320 + Math.min(combo, 20) * 50, 0.2, 'triangle', 0.12, 2.0, 0.03); }
  crash() { this.burst(0.6, 900, 0.7); this.tone(70, 0.5, 'sine', 0.5, 0.4); for (const f of [523, 811, 1187, 1730]) this.tone(f, 0.7, 'sine', 0.05, 0.98, 0.02); for (let i = 0; i < 8; i++) this.tone(3000 + Math.random() * 4000, 0.08, 'sine', 0.03, 1, 0.08 + Math.random() * 0.4); }
  pickup() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.18, 0, i * 0.06)); }
  thud() { this.tone(70, 0.2, 'sine', 0.5, 0.5); this.burst(0.12, 300, 0.3); }
  splash() { this.burst(0.35, 2500, 0.3, 'highpass'); }
  honkGoose() { for (let i = 0; i < 2; i++) { this.tone(480, 0.16, 'sawtooth', 0.1, 0.75, i * 0.2); this.tone(960, 0.16, 'square', 0.03, 0.75, i * 0.2); } }
  horn() { this.tone(330, 0.45, 'square', 0.12); this.tone(415, 0.45, 'square', 0.1); this.burst(0.05, 800, 0.05); }
  boost() { this.burst(0.6, 1200, 0.25, 'bandpass'); }
  beep(hi) { this.tone(hi ? 1046 : 523, hi ? 0.5 : 0.2, 'square', 0.2); }
  scrape() { this.burst(0.15, 3000, 0.12, 'highpass'); }
  oCanada() {
    // "O Canada" (public-domain melody, 1880), first phrase
    const N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3 };
    const seq = [['E4', 0.6], ['G4', 0.45], ['G4', 0.15], ['C4', 0.9], ['D4', 0.3], ['E4', 0.3], ['F4', 0.3], ['G4', 0.3], ['A4', 0.3], ['D4', 1.0]];
    let t = 0;
    for (const [n, d] of seq) { this.tone(N[n], d * 0.95, 'triangle', 0.25, 0, t); this.tone(N[n] / 2, d * 0.95, 'square', 0.06, 0, t); t += d; }
  }

  // Simple per-city chiptune loop, scheduled ahead of time
  music(zoneId, playing) {
    if (!this.ctx || !playing) return;
    const c = this.ctx;
    const songs = {
      niagara: { bpm: 128, root: 0, scale: [0, 4, 7, 12, 11, 7, 4, 2] },
      qew: { bpm: 130, root: 2, scale: [0, 4, 7, 9, 12, 9, 7, 4] },
      toronto: { bpm: 132, root: 0, scale: [0, 4, 7, 9, 12, 9, 7, 4] },
      hwy401: { bpm: 126, root: 2, scale: [0, 4, 7, 12, 7, 4, 2, 4] },
      montreal: { bpm: 124, root: 5, scale: [0, 3, 7, 10, 12, 10, 7, 3] },
      prairies: { bpm: 112, root: 7, scale: [0, 4, 7, 4, 9, 7, 4, 2] },
      calgary: { bpm: 140, root: -3, scale: [0, 3, 7, 12, 7, 3, 5, 7] },
      rockies: { bpm: 120, root: 0, scale: [0, 5, 7, 12, 7, 5, 2, 0] },
      vancouver: { bpm: 118, root: 2, scale: [0, 4, 7, 11, 12, 11, 7, 4] },
    };
    const song = songs[zoneId] || songs.toronto;
    const spb = 60 / song.bpm / 2;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + 0.05;
    while (this.nextNote < c.currentTime + 0.3) {
      const i = this.step % 16;
      const base = 220 * Math.pow(2, song.root / 12);
      const note = base * Math.pow(2, song.scale[i % 8] / 12) * (i >= 8 ? 1.5 : 1);
      this.mnote(note, spb * 0.8, 'square', 0.25, this.nextNote);
      if (i % 4 === 0) this.mnote(base / 2 * (i >= 8 ? 4 / 3 : 1), spb * 3.5, 'triangle', 0.6, this.nextNote);
      if (i % 2 === 0) this.mhat(this.nextNote);
      this.nextNote += spb; this.step++;
    }
  }
  mnote(f, d, type, v, t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + d + 0.02);
  }
  mhat(t) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = c.createGain(); g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f); f.connect(g); g.connect(this.musicGain); s.start(t); s.stop(t + 0.05);
  }
}
