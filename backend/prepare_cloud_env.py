"""Run on the cloud host only. Never overwrite an existing .env."""
from pathlib import Path
import secrets
import os
import argparse

p = argparse.ArgumentParser()
p.add_argument('--cloud', action='store_true', required=True)
p.parse_args()
if os.name == 'nt':
    raise SystemExit('Run this script on the cloud Linux host, not your Windows development PC.')
path = Path(__file__).resolve().parent / '.env'
try:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    raise SystemExit('.env already exists; preserved. Review privately.')
with os.fdopen(fd, 'w') as f:
    f.write('APP_ENV=production\nJWT_SECRET_KEY='+secrets.token_urlsafe(48)+'\nCORS_ORIGINS=https://coco-yun.github.io\n')
print('Production .env created; secret not printed.')
