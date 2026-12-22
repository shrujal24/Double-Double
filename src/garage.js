// The garage: other paint for the truck. Every maple coin picked up counts towards the next colour; nothing is spent, so
// points for a university stay whole. The truck stands on the street behind the panel and turns slowly.
const PAINTS = [
  ['red', 'Maple red', [0.66, 0.004, 0.003], 0], ['cream', 'Double cream', '#efe2c4', 0], ['blue', 'Lake blue', '#1c4f8f', 30], ['pine', 'Pine green', '#1f5a3a', 70],
  ['orange', 'Canoe orange', '#d9581c', 120], ['ice', 'Ice blue', '#8fc7dd', 200], ['gold', 'Syrup gold', '#d99a1c', 300], ['pink', 'Sunset pink', '#e0668c', 450],
  ['purple', 'Northern lights', '#5b34a3', 650], ['black', 'Midnight', '#14161b', 1000],
];
const KEY = 'ddd_paint', SUM = 'ddd_coins_total';
export class Garage {
  constructor({ store, truck, purse, schools }) {
    Object.assign(this, { store, truck, purse, schools }); this.open = false; this.apply();
    schools.onChange(() => { if (this.choice === 'school') this.apply(); });
  }
  get choice() { return this.store.getItem(KEY) || 'red'; }
  get total() { return Math.max(+this.store.getItem(SUM) || 0, this.purse.profile?.points || 0); }
  // coins of a race that has just ended; gives back the paint they unlocked, if any
  add(coins) { const was = this.total; this.store.setItem(SUM, String((+this.store.getItem(SUM) || 0) + coins)); const now = this.total; return PAINTS.find(([, , , need]) => need > was && need <= now)?.[1]; }
  list() { const s = this.schools.mine; return [...PAINTS.map(([id, name, color, need]) => ({ id, name, color, need, css: Array.isArray(color) ? '#c8102e' : color, on: this.total >= need })), ...(s ? [{ id: 'school', name: `${s.short} colours`, color: s.bg, css: s.bg, need: 0, on: true }] : [])]; }
  apply() { const p = this.list().find((q) => q.id === this.choice && q.on) || PAINTS[0]; this.truck.setPaint(p.color || p[2]); }
  render(el) {
    const now = this.choice, all = this.list(), next = all.find((p) => !p.on);
    el.querySelector('.swatches').replaceChildren(...all.map((p) => {
      const b = document.createElement('button'); b.className = 'swatch'; b.style.setProperty('--c', p.css); b.disabled = !p.on; b.setAttribute('aria-pressed', p.id === now); b.setAttribute('aria-label', p.on ? p.name : `${p.name}, needs ${p.need} coins`);
      const i = document.createElement('i'), t = document.createElement('span'); i.textContent = p.on ? '' : '🔒'; t.textContent = p.on ? p.name : `${p.need} 🍁`; b.append(i, t);
      b.onclick = () => { this.store.setItem(KEY, p.id); this.apply(); this.render(el); }; return b;
    }));
    el.querySelector('.next').textContent = next ? `You have collected ${this.total.toLocaleString()} 🍁. ${next.name} opens at ${next.need}.` : `You have collected ${this.total.toLocaleString()} 🍁. Every colour is yours!`;
  }
}
