from pathlib import Path
from datetime import datetime
import sqlite3

path = Path(__file__).resolve().parent / "instance" / "dailyhealth.db"
if not path.is_file():
    raise SystemExit("Database not found; run manage.py init-db first.")
backup = path.with_name("dailyhealth-before-07c2-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".db")
with sqlite3.connect(path) as conn:
    with sqlite3.connect(backup) as target:
        conn.backup(target)
    conn.execute("BEGIN IMMEDIATE")
    for table, column, definition in [("users", "phone", "TEXT NOT NULL DEFAULT ''"), ("users", "dormitory", "TEXT NOT NULL DEFAULT ''"), ("punches", "details", "JSON NOT NULL DEFAULT '{}'" )]:
        names = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        if not names:
            raise RuntimeError(f"Missing table: {table}")
        if column not in names:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
    conn.commit()
print("Migration complete. Backup:", backup)
