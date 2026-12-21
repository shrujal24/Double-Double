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
    // engine
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'square';
    this.engFilter = c.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500;
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    this.eng.connect(this.engFilter); this.eng2.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.sfx);
    this.eng.start(); this.eng2.start();
    // noise buffer
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextNote = 0; this.step = 0;
  }
  setMuted(m) { this.muted = m; localStorage.setItem('ddd_muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.6; }
  setMusic(on) { this.musicOn = on; localStorage.setItem('ddd_music', on ? '1' : '0'); if (this.musicGain) this.musicGain.gain.value = on ? 0.16 : 0; }

  engine(speed01, boosting, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 45 + speed01 * 110 + (boosting ? 30 : 0);
    this.eng.frequency.setTargetAtTime(f, t, 0.05);
    this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(300 + speed01 * 900 + (boosting ? 600 : 0), t, 0.05);
    this.engGain.gain.setTargetAtTime(running ? 0.06 + speed01 * 0.06 : 0, t, 0.1);
  }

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

  knock(combo) { this.tone(300 + Math.min(combo, 20) * 60, 0.18, 'square', 0.18, 2.2); this.burst(0.08, 2000, 0.15); }
  crash() { this.burst(0.5, 600, 0.6); this.tone(90, 0.4, 'sawtooth', 0.3, 0.4); }
  pickup() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.18, 0, i * 0.06)); }
  thud() { this.tone(70, 0.2, 'sine', 0.5, 0.5); this.burst(0.12, 300, 0.3); }
  splash() { this.burst(0.35, 2500, 0.3, 'highpass'); }
  honkGoose() { this.tone(420, 0.12, 'sawtooth', 0.12, 0.7); this.tone(400, 0.14, 'sawtooth', 0.12, 0.7, 0.14); }
  horn() { this.tone(349, 0.35, 'sawtooth', 0.14); this.tone(440, 0.35, 'sawtooth', 0.12); }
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
