// In the copies made for other sites the big files lie next to a gzipped twin (name.glb.z), about half the size, because
// those sites may send them as they are. from(url) gives the address to load from: the twin, unpacked, or the file itself.
import { PACKED } from './edition.js';
export async function from(url) {
  if (!PACKED || typeof DecompressionStream === 'undefined') return url;
  try {
    const r = await fetch(`${url}.z`); if (!r.ok) return url;
    const b = await r.arrayBuffer(), a = new Uint8Array(b, 0, 2), zipped = a[0] === 31 && a[1] === 139; // a server can have unpacked it already
    return URL.createObjectURL(zipped ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).blob() : new Blob([b]));
  } catch { return url; }
}
export const forget = (url) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); };
// load(url) with whatever loader it takes
export async function via(url, load) { const u = await from(url); try { return await load(u); } finally { forget(u); } }
