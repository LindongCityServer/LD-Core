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
    subprocess.run(['node', root / 'tests/offline-gallery.cjs', build], check=True)
    sys.path.insert(0, str(root / 'tools'))
    from install_gallery import install
    install(source, build, update=True)
    assert (build / 'behavior_packs/LDMapArtUI/scripts/assets.js').read_text('utf-8') == assets
    old = (mod / 'images16.json').read_bytes()
    (source / 'images16.json').write_text(json.dumps(records[1:]))
    png = source / 'thumbnails' / ('map_' + records[1][0] + '.png')
    png.rename(source / 'held.png')
    try:
        install(source, build, update=True)
    except ValueError:
        pass
    else:
        raise AssertionError('Missing thumbnail accepted')
    assert (mod / 'images16.json').read_bytes() == old
    (source / 'held.png').rename(png)
    install(source, build, update=True)
    assert records[0][0] not in (build / 'behavior_packs/LDMapArtUI/scripts/assets.js').read_text('utf-8')
    subprocess.run(['node', root / 'tests/offline-gallery.cjs', build], check=True)
    from unittest.mock import patch
    import prestart_gallery
    db = build / 'worlds' / '示例' / 'db'
    db.mkdir(parents=True)
    (build / 'server.properties').write_text('level-name=示例\n', encoding='utf8')
    args = [str(build), '--start', 'local-server', '--test']

    def generate(cmd, check):
        assert check and Path(cmd[-3]) == db
        shutil.copytree(source, cmd[-1])

    with patch.object(subprocess, 'call', return_value=0) as launch:
        with patch.object(subprocess, 'run', side_effect=generate):
            assert prestart_gallery.main(args) == 0
        launch.assert_called_once_with([str((build / 'local-server').resolve()), '--test'], cwd=build.resolve())
        launch.reset_mock()
        def changed(cmd, check):
            generate(cmd, check)
            (db / 'CURRENT').write_text('changed')
        with patch.object(subprocess, 'run', side_effect=changed):
            try:
                prestart_gallery.main(args)
            except RuntimeError as error:
                assert 'World changed' in str(error)
            else:
                raise AssertionError('World changed during the offline scan')
        launch.assert_not_called()
    print('PASS launcher gate and changed database detection')
