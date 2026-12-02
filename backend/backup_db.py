from pathlib import Path
from datetime import datetime
import sqlite3
from contextlib import closing

root = Path(__file__).resolve().parent
source = root / 'instance' / 'dailyhealth.db'
if not source.is_file():
    raise SystemExit('Database not found: ' + str(source))
folder = root / 'instance' / 'backups'
folder.mkdir(exist_ok=True)
target = folder / ('dailyhealth-' + datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '.db')
with closing(sqlite3.connect(source.as_uri()+'?mode=ro', uri=True)) as src, closing(sqlite3.connect(target)) as dst:
    src.backup(dst)
    if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
        raise SystemExit('Backup integrity check failed')
print('Backup OK:', target)
