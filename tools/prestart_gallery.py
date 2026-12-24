"""Build the gallery offline, then optionally start the local server."""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from install_gallery import install


def snapshot(db):
    files = {}
    for path in db.iterdir():
        if path.name == 'CURRENT' or path.name.startswith('MANIFEST-') or path.suffix in ('.ldb', '.log'):
            stat = path.stat()
            files[path.name] = (stat.st_size, stat.st_mtime_ns)
    return files


def world_db(server):
    settings = (server / 'server.properties').read_text('utf-8-sig')
    levels = [s.partition('=')[2].strip() for s in settings.splitlines()
              if s.partition('=')[0].strip() == 'level-name']
    if len(levels) != 1 or not levels[0] or levels[0] in ('.', '..') or Path(levels[0]).name != levels[0]:
        raise ValueError('Expected one valid level-name in server.properties')
    return server / 'worlds' / levels[0] / 'db'


def prepare(server, db):
    config = server / 'config/LDCore/MapArt.json'
    if config.exists():
        custom = json.loads(config.read_text('utf-8-sig')).get('catalog')
        if custom and (server / custom).resolve() != (server / 'mods/LDCore-MapArt/images16.json').resolve():
            raise ValueError('Use the default LDCore-MapArt catalogue path for offline installation')
    if not (server / 'mods/LDCore-MapArt/index.js').is_file():
        raise FileNotFoundError('Install LDCore-MapArt before indexing')
    before = snapshot(db)
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / 'gallery'
        subprocess.run([sys.executable, '-X', 'utf8', str(Path(__file__).with_name('index_structures.py')),
                        str(db), '-', str(output)], check=True)
        if before != snapshot(db):
            raise RuntimeError('World changed while indexing. Stop BDS before updating the gallery.')
        install(output, server, update=True)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('server', type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--db', type=Path, help='Offline database for a separate staging build')
    mode.add_argument('--start', nargs=argparse.REMAINDER, help='Local executable and optional arguments')
    args = parser.parse_args(argv)
    server = args.server.resolve()
    if args.start == []:
        parser.error('--start requires a server executable')
    prepare(server, args.db or world_db(server))
    if args.start:
        exe, *params = args.start
        return subprocess.call([str((server / exe).resolve()), *params], cwd=server)


if __name__ == '__main__':
    raise SystemExit(main())
