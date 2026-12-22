#!/usr/bin/env python3
"""Gives every file the game loads its own version in the address, so a visitor never mixes old and new files after an
update (the domain's cache keeps scripts, styles and models for hours). Run before every commit:
    python3 tools/stamp.py          rewrite index.html
    python3 tools/stamp.py --check  fail if index.html is out of date"""
import hashlib, json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
v = lambda f: hashlib.sha1((root / f).read_bytes()).hexdigest()[:8]
page = root / 'index.html'; old = h = page.read_text()
code = [str(f.relative_to(root)) for d in ('src', 'vendor') for f in sorted((root / d).rglob('*.js'))]
imports = {'three': f"./vendor/three.module.js?v={v('vendor/three.module.js')}", **{f'./{f}': f'./{f}?v={v(f)}' for f in code}}
files = {str(f.relative_to(root)): v(f.relative_to(root)) for f in sorted((root / 'assets').rglob('*')) if f.is_file()}
h = re.sub(r'(<script type="importmap">).*?(</script>)', lambda m: f"{m[1]}{json.dumps({'imports': imports}, separators=(',', ':'))}{m[2]}", h, count=1, flags=re.S)
h = re.sub(r'(<script id="versions">).*?(</script>)', lambda m: f"{m[1]}window.__versions = {json.dumps(files, separators=(',', ':'))};{m[2]}", h, count=1, flags=re.S)
h = re.sub(r'(?<=")(style\.css|src/[\w./-]+\.js|assets/[\w./-]+\.(?:webp|png|jpg))(?:\?v=\w+)?(?=")(?!":)', lambda m: f'{m[1]}?v={v(m[1])}', h)
if '--check' in sys.argv: sys.exit(0 if h == old else 'index.html is out of date: run python3 tools/stamp.py')
page.write_text(h)
