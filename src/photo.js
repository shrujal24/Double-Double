// Photo mode: the race stands still, the camera turns around the truck, and the picture can be saved or shared.
export class PhotoMode {
  // draw: draws one frame now · canvas: the picture · redraw: asks for a new frame
  constructor({ canvas, draw, redraw, done }) {
    this.on = false; this.a = 0.6; this.up = 0.22; this.far = 8; this.touch = new Map(); this.draw = draw; this.canvas = canvas; this.done = done;
    const $ = (id) => document.getElementById(id), bar = $('photoBar'), pad = $('photoPad'); this.bar = bar; this.pad = pad;
    const move = (dx, dy) => { this.a -= dx * 0.008; this.up = Math.max(0.03, Math.min(1.25, this.up + dy * 0.006)); redraw(); }, zoom = (k) => { this.far = Math.max(4.2, Math.min(26, this.far * k)); redraw(); };
    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); this.touch.set(e.pointerId, [e.clientX, e.clientY]); });
    pad.addEventListener('pointermove', (e) => {
      const p = this.touch.get(e.pointerId); if (!p) return; const other = [...this.touch].find(([id]) => id !== e.pointerId)?.[1], gap = (q) => Math.hypot(q[0] - other[0], q[1] - other[1]), n = [e.clientX, e.clientY];
      if (other) zoom(gap(p) / Math.max(1, gap(n))); else move(n[0] - p[0], n[1] - p[1]); this.touch.set(e.pointerId, n);
    });
    for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, (e) => this.touch.delete(e.pointerId));
    pad.addEventListener('wheel', (e) => { e.preventDefault(); zoom(1 + Math.sign(e.deltaY) * 0.08); }, { passive: false });
    addEventListener('keydown', (e) => { if (!this.on) return; const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.code]; if (k) move(...k); else if (e.code === 'Escape') this.close(); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
    $('photoSave').onclick = () => this.save().catch((e) => console.warn('photo', e)); $('photoDone').onclick = () => this.close();
  }
  open() { this.on = true; this.far = innerHeight > innerWidth ? 11.5 : 8; document.body.classList.add('photo'); this.bar.classList.remove('hidden'); this.pad.classList.remove('hidden'); this.draw(); }
  close() { this.on = false; this.touch.clear(); document.body.classList.remove('photo'); this.bar.classList.add('hidden'); this.pad.classList.add('hidden'); this.done(); }
  // o: the truck's place, h: its heading, floor: the height of the road there
  aim(camera, o, h) {
    const a = h + Math.PI + this.a, c = Math.cos(this.up) * this.far; camera.position.set(o.x + Math.sin(a) * c, o.y + 0.9 + Math.sin(this.up) * this.far, o.z + Math.cos(a) * c); camera.lookAt(o.x, o.y + 1.15, o.z); camera.fov = 48; camera.updateProjectionMatrix();
  }
  async save() {
    this.draw(); // the picture is only there right after drawing
    const c = document.createElement('canvas'), w = c.width = this.canvas.width, h = c.height = this.canvas.height, g = c.getContext('2d'); g.drawImage(this.canvas, 0, 0);
    const f = Math.round(Math.min(w, h) * 0.042); g.font = `${f}px ${getComputedStyle(document.querySelector('.btn')).fontFamily}`; g.textAlign = 'right'; g.lineWidth = f * 0.22; g.strokeStyle = '#7a0a1c'; g.lineJoin = 'round'; g.fillStyle = '#fff4dc'; g.strokeText('DOUBLE DOUBLE', w - f, h - f * 0.9); g.fillText('DOUBLE DOUBLE', w - f, h - f * 0.9);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), file = new File([blob], 'double-double.jpg', { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* closed again */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}
