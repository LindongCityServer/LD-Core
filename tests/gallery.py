import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    build = Path(tmp) / 'build'
    source = Path(tmp) / 'gallery'
    for folder in ['thumbnails', 'previews']:
        (source / folder).mkdir(parents=True)
    for folder in ['behavior_packs', 'resource_packs', 'mods/LDCore-MapArt']:
        shutil.copytree(root / 'dist' / folder, build / folder)
    records = []
    for i in range(3):
        key = 's' + str(i) * 16
        records.append([key, 'demo:art' + str(i), 2, 1, 2, 2, i == 0, i < 2, int(i == 1)])
        if i < 2:
            shutil.copyfile(root / 'textures/art.png', source / 'thumbnails' / ('map_' + key + '.png'))
        if i == 0:
            (source / 'previews' / (key + '.pal')).write_text('fixture')
    (source / 'images16.json').write_text(json.dumps(records))
    subprocess.run([sys.executable, root / 'tools/install_gallery.py', source, build], check=True)
    assets = (build / 'behavior_packs/LDMapArtUI/scripts/assets.js').read_text('utf-8')
    mod = build / 'mods/LDCore-MapArt'
    assert json.loads((mod / 'images16.json').read_text()) == records
    for key, *_, complete, image, missing in records:
        assert ('map_' + key in assets) == image
        assert (build / 'resource_packs/SmartLindong/textures/smart' / ('map_' + key + '.png')).exists() == image
        assert (mod / 'previews' / (key + '.pal')).exists() == complete
    print('PASS gallery installation with complete, partial and missing pixels')
