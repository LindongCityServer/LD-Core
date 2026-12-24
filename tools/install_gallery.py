"""Install a generated gallery into a clean local build, outside the public ZIP."""
import json
import re
import hashlib
import os
import tempfile
import sys
from pathlib import Path

def publish(path, data):
    if path.exists() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        f.write(data)
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def install(source, build, *, update=False):
    scripts = build / 'behavior_packs/LDMapArtUI/scripts/assets.js'
    textures = build / 'resource_packs/SmartLindong/textures/smart'
    mod = build / 'mods/LDCore-MapArt'
    catalog = source / 'images16.json'
    records = json.loads(catalog.read_text('utf-8-sig'))
    assets = scripts.read_text('utf-8')
    prefix, tail = assets.split('],version=', 1)
    head, values = prefix.split('assets=', 1)
    base = [s for s in json.loads(values + ']') if not re.fullmatch(r'map_s[0-9a-f]{16}', s)]
    names = []
    files = []
    if not records or (not update and ((mod / 'images16.json').exists() or 'map_s' in prefix)):
        raise ValueError('Use a nonempty gallery and a clean local build')
    ids = set()
    for key, _, _, _, _, _, complete, image, missing in records:
        if not re.fullmatch(r's[0-9a-f]{16}', key) or key in ids:
            raise ValueError('Invalid gallery ID')
        ids.add(key)
        if image:
            names.append('map_' + key)
            png = names[-1] + '.png'
            files.append((source / 'thumbnails' / png, textures / png))
        if complete:
            pal = key + '.pal'
            files.append((source / 'previews' / pal, mod / 'previews' / pal))
    for src, dst in files:
        if not src.is_file() or not src.stat().st_size or (dst.exists() and not update):
            raise ValueError(f'Check {src} and {dst}')
    for src, dst in files:
        publish(dst, src.read_bytes())
    publish(scripts, (head + 'assets=' + json.dumps(base + names) + ',version=' + tail).encode())
    raw = catalog.read_bytes()
    publish(mod / 'images16.json', raw)
    publish(mod / 'images16.json.version', hashlib.sha256(raw).hexdigest().encode())
    print(len(records), 'works,', len(names), 'thumbnails')

if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('install_gallery.py GALLERY CLEAN_BUILD')
    install(*map(Path, sys.argv[1:]))
