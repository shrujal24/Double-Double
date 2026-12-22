// Simplifying the models for far away is the longest piece of work before the first race. A copy for another site brings the
// answers along (tools/portal/lods.mjs): for each part, which corners are left. A part that is not in the file, because its
// model has changed since, is simply worked out as always.
import { PACKED } from './edition.js';
import { from, forget } from './unpack.js';
let known = null;
export async function loadLods() {
  if (!PACKED) return;
  try {
    const u = await from('assets/models/lods.bin'), r = await fetch(u); forget(u); if (!r.ok) return;
    const b = await r.arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), lo = new Uint8Array(b, 4 + n); known = new Map(); let at = 0;
    for (const [key, len] of list) { known.set(key, [lo, at, len]); at += len * 3; }
  } catch (e) { console.warn('lods', e); }
}
// the corners' order says which part it is
export function lodKey(index, corners, ratio, error) { let h = 0; for (let i = 0; i < index.length; i++) h = (Math.imul(h, 31) + index[i]) | 0; return `${h},${index.length},${corners},${ratio},${error}`; }
// three bytes a corner, each kind of byte together, as steps from the corner before: that packs well
export function knownLod(key) {
  const k = known?.get(key); if (!k) return null; const [b, at, len] = k, out = new Uint32Array(len); let v = 0;
  for (let i = 0; i < len; i++) { const z = b[at + i] | b[at + len + i] << 8 | b[at + len * 2 + i] << 16; v += (z >>> 1) ^ -(z & 1); out[i] = v; }
  return out;
}
