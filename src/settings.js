// The settings screen: graphics, sound, camera and touch buttons. Every choice works at once and is remembered.
import { store } from './store.js';

const $ = (id) => document.getElementById(id);
const NOTES = {
  auto: 'Picks the best look your device can run smoothly.', performance: 'Fastest. Simpler light and shadows.',
  balanced: 'Good looks and good speed.', ultra: 'Best looks. Needs a strong graphics chip.',
};

export function setupSettings({ night, quality, audio, radio, chase, isTouch }) {
  // a row of buttons where exactly one is chosen
  const pick = (name, now, set) => {
    const row = $('settings').querySelector(`[data-pick="${name}"]`), all = [...row.querySelectorAll('button')];
    const show = (v) => { for (const b of all) b.setAttribute('aria-pressed', b.value === v); };
    for (const b of all) b.onclick = () => { set(b.value); show(b.value); };
    show(now());
    return () => show(now());
  };
  const note = () => { $('gfxNote').textContent = NOTES[quality.mode] + (quality.mode === 'auto' ? ` Now: ${quality.tier}.` : ''); };
  const size = () => store.getItem('ddd_btn') === 'large' ? 'large' : 'normal';
  const applySize = () => document.body.classList.toggle('bigbtn', size() === 'large');
  applySize();
  $('touchRow').classList.toggle('hidden', !isTouch);

  const refresh = [
    pick('graphics', () => quality.mode, (v) => { quality.setMode(v); note(); }), note,
    pick('time', () => (night.on ? 'night' : 'day'), (v) => night.set(v === 'night')),
    pick('distance', () => chase.distance, (v) => chase.setDistance(v)),
    pick('effects', () => (chase.reduced ? 'calm' : 'full'), (v) => chase.setReduced(v === 'calm')),
    pick('buttons', size, (v) => { store.setItem('ddd_btn', v); applySize(); }),
  ];
  const slider = (id, get, set) => { const i = $(id), out = $(id + 'Val'), show = () => { i.value = Math.round(get() * 100); out.textContent = i.value; }; i.oninput = () => { audio.init(); set(i.value / 100); out.textContent = i.value; }; refresh.push(show); show(); };
  slider('volFx', () => audio.fxLevel, (v) => audio.setFxLevel(v));
  slider('volMusic', () => audio.musicLevel, (v) => { audio.setMusicLevel(v); });
  $('volFx').onchange = () => audio.fx.play('coffee', { vol: 0.65 }); // hear the new level
  return () => { for (const f of refresh) f(); };
}
