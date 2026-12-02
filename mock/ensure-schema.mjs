import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, 'db.json');
const db = JSON.parse(readFileSync(file, 'utf8'));
const arrays = ['users', 'punches', 'notices', 'meals', 'workouts', 'leaves', 'bookmarks', 'contacts', 'resetRequests', 'courses'];
let changed = false;
for (const key of arrays) {
  if (!Array.isArray(db[key])) { db[key] = []; changed = true; }
}
if (!Array.isArray(db.pets)) {
  if (db.pets && typeof db.pets === 'object') {
    db.pets = Object.entries(db.pets).map(([userId, pet]) => ({ id: userId, userId, ...pet }));
  } else db.pets = [];
  changed = true;
}
if (changed) {
  writeFileSync(file, JSON.stringify(db, null, 2) + '\n');
  process.stdout.write('已补齐扩展业务数据表，原有 users/punches/notices 数据保持不变。\n');
} else {
  process.stdout.write('数据表结构已完整，无需修改。\n');
}
