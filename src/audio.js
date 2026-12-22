// Engine, ambience and music, synthesised live. The one-shot effects are in sfx.js. No audio files needed.
import { store } from './store.js';
import { Sfx } from './sfx.js';

export class Audio {
  constructor() {
    this.ctx = null; this.fx = new Sfx();
    this.muted = store.getItem('ddd_muted') === '1';
    this.musicOn = store.getItem('ddd_music') !== '0';
    const level = (k, d) => { const v = store.getItem(k); return v === null || !(+v >= 0 && +v <= 1) ? d : +v; };
    this.fxLevel = level('ddd_vol_fx', 1); this.musicLevel = level('ddd_vol_music', 0.3); // music is meant to stay in the background
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; 
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.attack.value = 0.003; lim.release.value = 0.18; this.master.connect(lim); lim.connect(c.destination); // big pile-ups stay clean
    this.fxBus = c.createGain(); this.fxBus.gain.value = this.fxLevel; const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3200; air.gain.value = -9; this.fxBus.connect(air); air.connect(this.master); // everything except the music, with the sharp top end taken off
    this.fx.attach(c, this.fxBus);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.fxBus);
    this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicOn ? this.songGain : 0; this.musicGain.connect(this.master);
    // engine: three detuned oscillators through a waveshaper "growl", plus filtered exhaust noise
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'square';
    this.eng3 = c.createOscillator(); this.eng3.type = 'sawtooth'; this.eng3.detune.value = 9;
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 1.7); }
    shaper.curve = curve;
    this.engFilter = c.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500; this.engFilter.Q.value = 0.9;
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
    // looping noise beds: exhaust rumble, tyre screech, wind, ambience (city hum / waterfall / rain)
    const bed = (type, freq, q = 0.7) => {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const gg = c.createGain(); gg.gain.value = 0;
      src.connect(f); f.connect(gg); gg.connect(this.sfx); src.start();
      return { f, g: gg };
    };
    this.rumble = bed('lowpass', 180, 1);
    this.screech = bed('bandpass', 1300, 1.6);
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
    const f = 560 + 260 * (0.5 + 0.5 * Math.sin(this.sir.ph * 2.0));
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
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(am.gain); am.gain.value = 0.5;
      src.connect(f); f.connect(am); am.connect(g); g.connect(this.sfx); src.start(); lfo.start();
      this.chop = g;
    }
    this.chop.gain.setTargetAtTime(vol * 0.5, this.ctx.currentTime, 0.3);
  }
  // motorbikes nearby, vol 0..1: the club's slow, uneven V-twin thud, or the high whine of racing bikes
  bikes(vol, sport, speed) {
    if (!this.ctx || (!vol && !this.moto)) return;
    if (!this.moto) {
      const c = this.ctx, a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), am = c.createGain(), g = c.createGain(), l1 = c.createOscillator(), l2 = c.createOscillator(), d = c.createGain();
      a.type = 'sawtooth'; b.type = 'triangle'; b.detune.value = 14; f.type = 'lowpass'; f.Q.value = 1.1; am.gain.value = 0.55; g.gain.value = 0; d.gain.value = 0.3;
      a.connect(f); b.connect(f); f.connect(am); am.connect(g); g.connect(this.sfx); l1.connect(d); l2.connect(d); d.connect(am.gain); for (const o of [a, b, l1, l2]) o.start();
      this.moto = { a, b, f, g, l1, l2 };
    }
    const t = this.ctx.currentTime, m = this.moto, w = 0.8 + 0.3 * Math.min(1.2, speed), set = (p, v) => p.setTargetAtTime(v, t, 0.12);
    set(m.a.frequency, (sport ? 150 : 46) * w); set(m.b.frequency, (sport ? 226 : 69) * w); set(m.f.frequency, sport ? 760 : 300); set(m.l1.frequency, (sport ? 31 : 11) * w); set(m.l2.frequency, (sport ? 47 : 16.5) * w);
    set(m.g.gain, vol * vol * (sport ? 0.05 : 0.13));
  }
  setMuted(m) { this.muted = m; store.setItem('ddd_muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.6; }
  get songGain() { return this.musicLevel * 2.2 * (this.ownSong ? 0.5 : 1); /* bought songs are mixed much louder */ }
  setFxLevel(v) { this.fxLevel = v; store.setItem('ddd_vol_fx', v); if (this.fxBus) this.fxBus.gain.value = v; }
  setMusicLevel(v) { this.musicLevel = v; store.setItem('ddd_vol_music', v); this.levelMusic(); }
  setMusic(on) { this.musicOn = on; store.setItem('ddd_music', on ? '1' : '0'); this.levelMusic(); }
  levelMusic() { if (this.musicGain) this.musicGain.gain.setTargetAtTime(this.musicOn ? this.songGain : 0, this.ctx.currentTime, 0.08); }

  // speed01 0..1, steer -1..1, slip 0..1 (ice / hard cornering)
  engine(speed01, boosting, running, slip = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // fake 5-speed gearbox so revs climb, drop on a shift, climb again
    const gears = [0, 0.14, 0.3, 0.48, 0.68, 1.2];
    let gear = 1; while (gear < 5 && speed01 > gears[gear]) gear++;
    this.gear = gear;
    const lo = gears[gear - 1], hi = gears[gear];
    const rpm = 0.25 + 0.75 * Math.min(1, (speed01 - lo) / (hi - lo + 1e-6));
    const f = running ? 38 + rpm * 85 + (boosting ? 18 : 0) : 30;
    this.eng.frequency.setTargetAtTime(f, t, 0.06);
    this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.eng3.frequency.setTargetAtTime(f * 1.01, t, 0.06);
    this.trem.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.engFilter.frequency.setTargetAtTime(240 + rpm * 620 + (boosting ? 260 : 0), t, 0.06);
    this.engGain.gain.setTargetAtTime(running ? 0.045 + rpm * 0.04 : 0, t, 0.1);
    this.tremGain.gain.setTargetAtTime(running ? 0.02 : 0, t, 0.1);
    this.rumble.g.gain.setTargetAtTime(running ? 0.08 + speed01 * 0.12 : 0, t, 0.1);
    this.rumble.f.frequency.setTargetAtTime(120 + rpm * 160, t, 0.1);
    this.wind.g.gain.setTargetAtTime(running ? speed01 * speed01 * 0.12 + (boosting ? 0.06 : 0) : 0, t, 0.15);
    this.wind.f.frequency.setTargetAtTime(400 + speed01 * 1400, t, 0.15);
    this.screech.g.gain.setTargetAtTime(running ? Math.min(0.14, slip * 0.1) : 0, t, 0.05);
    this.screech.f.frequency.setTargetAtTime(1150 + Math.random() * 250, t, 0.05);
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
  seagull() { for (let i = 0; i < 3; i++) this.tone(1150 + Math.random() * 150, 0.24, 'triangle', 0.03, 0.7, i * 0.28); }
  carHorn(v = 0.06) { this.tone(330, 0.34, 'triangle', v, 0, 0.0); this.tone(415, 0.34, 'triangle', v * 0.8, 0, 0.0); }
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
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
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

  horn() { for (const [f, v] of [[330, 0.2], [415, 0.17], [660, 0.04]]) this.tone(f, 0.5, 'triangle', v); }
  oCanada() {
    // "O Canada" (public-domain melody, 1880), first phrase
    const N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3 };
    const seq = [['E4', 0.6], ['G4', 0.45], ['G4', 0.15], ['C4', 0.9], ['D4', 0.3], ['E4', 0.3], ['F4', 0.3], ['G4', 0.3], ['A4', 0.3], ['D4', 1.0]];
    let t = 0;
    for (const [n, d] of seq) { this.tone(N[n], d * 0.95, 'triangle', 0.25, 0, t); this.tone(N[n] / 2, d * 0.95, 'sine', 0.1, 0, t); t += d; }
  }
}
