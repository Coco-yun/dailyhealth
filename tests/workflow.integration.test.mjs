import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { clone, readCore, writeCore, migrateLegacyExtensions } from '../src/legacy/dataBridge.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const tables = ['users','punches','notices','meals','workouts','leaves','bookmarks','contacts','resetRequests','pets','courses'];

function makeApi(seed = {}) {
  const db = Object.fromEntries(tables.map(key => [key, clone(seed[key] || [])]));
  const calls = [];
  let serial = 0;
  const api = {
    async get(path, options = {}) {
      calls.push(['GET', path, options]);
      const [table, rawId] = path.replace(/^\//, '').split('/');
      const rows = db[table];
      if (!Array.isArray(rows)) throw new Error(`接口 ${path} 不存在`);
      if (rawId) {
        const id = decodeURIComponent(rawId);
        const row = rows.find(item => String(item.id) === id);
        if (!row) throw new Error(`记录 ${id} 不存在`);
        return clone(row);
      }
      return clone(rows.filter(row => Object.entries(options.params || {}).every(([key, value]) => String(row[key]) === String(value))));
    },
    async post(path, body) {
      calls.push(['POST', path, body]);
      const table = path.replace(/^\//, '');
      if (!Array.isArray(db[table])) throw new Error(`接口 ${path} 不存在`);
      const row = clone({ ...body, id: body.id || `generated-${++serial}` });
      if (db[table].some(item => String(item.id) === String(row.id))) throw new Error('记录已存在');
      db[table].push(row);
      return clone(row);
    },
    async put(path, body) {
      calls.push(['PUT', path, body]);
      const [table, rawId] = path.replace(/^\//, '').split('/');
      const id = decodeURIComponent(rawId);
      const index = db[table]?.findIndex(item => String(item.id) === id) ?? -1;
      if (index < 0) throw new Error(`记录 ${id} 不存在`);
      db[table][index] = clone({ ...body, id: db[table][index].id });
      return clone(db[table][index]);
    },
    async delete(path) {
      calls.push(['DELETE', path]);
      const [table, rawId] = path.replace(/^\//, '').split('/');
      const id = decodeURIComponent(rawId);
      const index = db[table]?.findIndex(item => String(item.id) === id) ?? -1;
      if (index < 0) throw new Error(`记录 ${id} 不存在`);
      db[table].splice(index, 1);
      return {};
    }
  };
  return { api, db, calls };
}

function baseSeed() {
  return {
    users: [{ id: 'u1', username: '20230001', password: '123456', role: 'user', name: '测试学生' }],
    punches: [{ id: 'p1', userId: 'u1', date: '2026-12-01', temp: 36.5, status: '健康', note: '' }],
    notices: [{ id: 'n1', title: '旧公告', body: '旧内容', pinned: true, time: '2026-12-01' }]
  };
}

test('full data read requests all core and extension endpoints and normalizes legacy fields', async () => {
  const { api, db, calls } = makeApi(baseSeed());
  db.meals.push({ id: 'm1', userId: 'u1', breakfast: '豆浆' });
  db.pets.push({ id: 'u1', userId: 'u1', type: 'cat', name: '团子' });
  db.bookmarks.push({ id: 'article-1', articleId: 'article-1' });
  db.notices.push({ id: 'n2', title: '新公告', body: '新内容', pinned: true, time: '2026-12-02' });
  const result = await readCore(api);
  assert.deepEqual(new Set(calls.filter(call => call[0] === 'GET').map(call => call[1])), new Set(tables.map(table => `/${table}`)));
  assert.equal(result.records[0].temperature, 36.5);
  assert.equal(result.records[0].health, '健康');
  assert.equal(result.notice.id, 'n2');
  assert.equal(result.meals[0].breakfast, '豆浆');
  assert.equal(result.pets.u1.name, '团子');
  assert.deepEqual(result.bookmarks, ['article-1']);
});

test('all extension collections complete create-update-delete lifecycle', async () => {
  const { api, db } = makeApi(baseSeed());
  const before = await readCore(api);
  const created = clone(before);
  created.meals.push({ id: 'm1', userId: 'u1', date: '2026-12-02', breakfast: '燕麦' });
  created.workouts.push({ id: 'w1', userId: 'u1', date: '2026-12-02', minutes: 25 });
  created.leaves.push({ id: 'l1', userId: 'u1', status: 'pending', reason: '身体不适' });
  created.bookmarks.push('article-1');
  created.contacts.push({ id: 'c1', studentId: 'u1', result: '已联系' });
  created.resetRequests.push({ id: 'rr1', studentId: 'u1', status: 'pending' });
  created.pets.u1 = { type: 'cat', name: '团子', fed: 1 };
  created.courses.push({ id: 'course-1', name: '数据结构', day: 2 });
  await writeCore(api, before, created);
  assert.equal(db.meals.length, 1);
  assert.equal(db.workouts.length, 1);
  assert.equal(db.leaves.length, 1);
  assert.equal(db.bookmarks[0].articleId, 'article-1');
  assert.equal(db.contacts.length, 1);
  assert.equal(db.resetRequests.length, 1);
  assert.equal(db.pets[0].name, '团子');
  assert.equal(db.courses.length, 1);

  const latest = await readCore(api);
  const updated = clone(latest);
  updated.meals[0].breakfast = '全麦面包';
  updated.workouts[0].minutes = 40;
  updated.leaves[0].status = 'approved';
  updated.bookmarks = [];
  updated.contacts[0].result = '已回访';
  updated.resetRequests[0].status = 'rejected';
  updated.pets.u1.name = '雪球';
  updated.courses[0].name = '操作系统';
  await writeCore(api, latest, updated);
  assert.equal(db.meals[0].breakfast, '全麦面包');
  assert.equal(db.workouts[0].minutes, 40);
  assert.equal(db.leaves[0].status, 'approved');
  assert.equal(db.bookmarks.length, 0);
  assert.equal(db.contacts[0].result, '已回访');
  assert.equal(db.resetRequests[0].status, 'rejected');
  assert.equal(db.pets[0].name, '雪球');
  assert.equal(db.courses[0].name, '操作系统');

  const afterUpdate = await readCore(api);
  const deleted = clone(afterUpdate);
  for (const key of ['meals','workouts','leaves','bookmarks','contacts','resetRequests','courses']) deleted[key] = [];
  deleted.pets = {};
  await writeCore(api, afterUpdate, deleted);
  for (const key of ['meals','workouts','leaves','bookmarks','contacts','resetRequests','pets','courses']) assert.equal(db[key].length, 0, `${key} should be empty after delete`);
});

test('duplicate username and duplicate same-day punch are rejected before POST', async () => {
  const { api, db, calls } = makeApi(baseSeed());
  const before = await readCore(api);
  const duplicateUser = clone(before);
  duplicateUser.users.push({ id: 'u2', username: '20230001', password: '123456', role: 'user' });
  await assert.rejects(writeCore(api, before, duplicateUser), /账号已存在/);
  assert.equal(db.users.length, 1);

  const duplicatePunch = clone(before);
  duplicatePunch.records.push({ id: 'p2', userId: 'u1', date: '2026-12-01', temperature: 36.8, health: '健康' });
  await assert.rejects(writeCore(api, before, duplicatePunch), /当天已打卡/);
  assert.equal(db.punches.length, 1);
  assert.equal(calls.filter(call => call[0] === 'POST').length, 0);
});

test('concurrent unrelated server fields survive a client update', async () => {
  const { api, db } = makeApi(baseSeed());
  const before = await readCore(api);
  db.users[0].phone = '13800000000';
  const after = clone(before);
  after.users[0].name = '修改后的姓名';
  await writeCore(api, before, after);
  assert.equal(db.users[0].name, '修改后的姓名');
  assert.equal(db.users[0].phone, '13800000000');
});

test('legacy extension migration skips non-empty server tables and does not duplicate on rerun', async () => {
  const { api, db } = makeApi({ ...baseSeed(), meals: [{ id: 'server-meal', userId: 'u1' }] });
  const local = {
    meals: [{ id: 'local-meal', userId: 'u1' }],
    workouts: [{ id: 'local-workout', userId: 'u1' }],
    leaves: [], bookmarks: ['article-local'], contacts: [], resetRequests: [],
    pets: { u1: { type: 'cat', name: '旧宠物' } }, courses: [{ id: 'local-course', name: '旧课程' }]
  };
  const firstServer = await readCore(api);
  const migrated = await migrateLegacyExtensions(api, local, firstServer);
  assert.equal(migrated, 4);
  assert.deepEqual(db.meals.map(row => row.id), ['server-meal']);
  const secondServer = await readCore(api);
  assert.equal(await migrateLegacyExtensions(api, local, secondServer), 0);
});

test('schema initializer adds missing extension arrays without replacing existing core data and is idempotent', () => {
  const temp = mkdtempSync(join(tmpdir(), 'dailyhealth-schema-'));
  try {
    const mockDir = join(temp, 'mock');
    mkdirSync(mockDir, { recursive: true });
    cpSync(join(root, 'mock', 'ensure-schema.mjs'), join(mockDir, 'ensure-schema.mjs'));
    const initial = {
      users: [{ id: 'u-existing', username: 'keep-me' }],
      punches: [{ id: 'p-existing', userId: 'u-existing', temp: 36.6 }],
      notices: [{ id: 'n-existing', title: '保留公告' }],
      pets: { 'u-existing': { type: 'cat', name: '原宠物' } }
    };
    const dbFile = join(mockDir, 'db.json');
    writeFileSync(dbFile, JSON.stringify(initial, null, 2));
    execFileSync(process.execPath, [join(mockDir, 'ensure-schema.mjs')]);
    const once = JSON.parse(readFileSync(dbFile, 'utf8'));
    assert.deepEqual(once.users, initial.users);
    assert.deepEqual(once.punches, initial.punches);
    assert.deepEqual(once.notices, initial.notices);
    for (const key of ['meals','workouts','leaves','bookmarks','contacts','resetRequests','courses']) assert.deepEqual(once[key], []);
    assert.deepEqual(once.pets, [{ id: 'u-existing', userId: 'u-existing', type: 'cat', name: '原宠物' }]);
    const snapshot = JSON.stringify(once);
    execFileSync(process.execPath, [join(mockDir, 'ensure-schema.mjs')]);
    assert.equal(readFileSync(dbFile, 'utf8').trim(), JSON.stringify(JSON.parse(snapshot), null, 2));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('legacy application uses the API bridge for every business collection', () => {
  const app = readFileSync(join(root, 'src/legacy/app.js'), 'utf8');
  for (const token of [
    "import { clone, readCore, writeCore, migrateLegacyExtensions }",
    'await readCore(request)',
    'await writeCore(request,before,after)',
    "'meals','workouts','leaves','bookmarks','contacts','resetRequests','pets','courses'",
    'EXTENSION_MIGRATION_KEY'
  ]) assert.ok(app.includes(token), `missing integration token: ${token}`);
});
