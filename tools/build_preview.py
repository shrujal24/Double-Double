#!/usr/bin/env python3
"""Copies the game into a folder for a private preview page: models and the sky travel in one file.
    python3 tools/build_preview.py /tmp/pub"""
import base64, json, pathlib, re, shutil, sys
root, out = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(sys.argv[1])
shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
for d in ('src', 'vendor', 'assets/music'): shutil.copytree(root / d, out / d)
for f in ('style.css', 'privacy.html', 'terms.html', 'credits.html', 'assets/title-art.webp', 'assets/title-art-mobile.webp', 'assets/title-logo-mobile.webp'): shutil.copy(root / f, out / f)
code = ' '.join(f.read_text() for f in (root / 'src').glob('*.js')); (out / 'assets/textures').mkdir()
for f in (root / 'assets/textures').iterdir():
    if f.stem in code or f.stem.startswith('traffic'): shutil.copy(f, out / 'assets/textures' / f.name)
pack = {str(f.relative_to(root)): base64.b64encode(f.read_bytes()).decode() for d in ('models', 'hdri') for f in sorted((root / 'assets' / d).iterdir())}
(out / 'assets/pack.js').write_text('window.__pack=' + json.dumps(pack) + ';')
shim = '''<script defer src="assets/pack.js"></script>
  <script>
    { const real = window.fetch, blobs = new Map(), make = URL.createObjectURL, base = new URL('.', location.href).href;
      URL.createObjectURL = (b) => { const u = make.call(URL, b); blobs.set(u, b); return u; };
      window.fetch = (r, o) => { const u = typeof r === 'string' ? r : r.url, k = u.slice(u.indexOf('assets/')), p = window.__pack[k];
        if (blobs.has(u)) { const b = blobs.get(u); blobs.delete(u); return Promise.resolve(new Response(b)); }
        if (p) { delete window.__pack[k]; return Promise.resolve(new Response(Uint8Array.from(atob(p), (c) => c.charCodeAt(0)))); }
        return real(r, o); }; }
  </script>
  <script type="importmap">'''
h = re.sub(r'\?v=\w+', '', re.sub(r'(<script id="versions">).*?(</script>)', r'\1\2', (root / 'index.html').read_text(), flags=re.S)).replace('<script type="importmap">', shim, 1)
h = h.replace('<title>Double Double · Niagara Falls → Vancouver</title>', '<title>Double Double preview</title>\n  <meta name="claude:search" content="A 3D browser racing game preview: drive a red pickup with moose antlers across Canada, from Toronto to Vancouver, with police chases, broken flyovers, boost and combos. Retro travel-poster look, playable with keyboard or touch.">', 1)
(out / 'index.html').write_text(h)
