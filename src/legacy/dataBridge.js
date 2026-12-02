// API-backed data bridge for the legacy DailyHealth UI.
// Local-only preferences (course timetable, search history, drag positions) stay in the browser.
export const clone = value => JSON.parse(JSON.stringify(value ?? null));

export function fromPunch(row) {
  return {
    ...row,
    temperature: Number(row.temperature ?? row.temp),
    health: row.health ?? row.status ?? '健康',
    remark: row.remark ?? row.note ?? '',
    sleep: row.sleep ?? '',
    exercise: row.exercise ?? 0,
    water: row.water ?? 0,
    mood: row.mood ?? '一般',
    symptoms: row.symptoms ?? []
  };
}

export function toPunch(row) {
  return { ...clone(row), temp: Number(row.temperature), status: row.health, note: row.remark ?? '' };
}

export const emptyNotice = () => ({ title: '暂无公告', body: '', time: '', pinned: false });

const collectionSpecs = [
  ['meals', '/meals', rows => clone(rows || [])],
  ['workouts', '/workouts', rows => clone(rows || [])],
  ['leaves', '/leaves', rows => clone(rows || [])],
  ['contacts', '/contacts', rows => clone(rows || [])],
  ['resetRequests', '/resetRequests', rows => clone(rows || [])],
  ['bookmarks', '/bookmarks', rows => (rows || []).map(item => typeof item === 'string' ? ({ id: item, articleId: item }) : clone(item))],
  ['pets', '/pets', pets => Object.entries(pets || {}).map(([userId, pet]) => ({ id: userId, userId, ...clone(pet) }))],
  ['courses', '/courses', rows => clone(rows || [])]
];

function petsFromRows(rows) {
  return Object.fromEntries((rows || []).map(row => {
    const { id, userId, ...pet } = row;
    return [userId || id, pet];
  }));
}

function bookmarksFromRows(rows) {
  return (rows || []).map(row => typeof row === 'string' ? row : (row.articleId ?? row.id)).filter(Boolean);
}

async function getArray(api, path) {
  const rows = await api.get(path);
  if (!Array.isArray(rows)) throw new Error(`接口 ${path} 返回格式不正确`);
  return rows;
}

export async function readCore(api) {
  const paths = ['/users', '/punches', '/notices', ...collectionSpecs.map(([, path]) => path)];
  const values = await Promise.all(paths.map(path => getArray(api, path)));
  const [users, punches, notices, ...extensions] = values;
  const result = {
    users: users.map(user => ({ ...user, studentId: user.studentId || user.username, phone: user.phone || '', dormitory: user.dormitory || '' })),
    records: punches.map(fromPunch),
    notice: notices.filter(item => item.pinned).sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))[0] || emptyNotice()
  };
  collectionSpecs.forEach(([key], index) => {
    const rows = extensions[index];
    result[key] = key === 'pets' ? petsFromRows(rows) : key === 'bookmarks' ? bookmarksFromRows(rows) : rows;
  });
  return result;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function syncRows(api, path, beforeRows, afterRows, encode = clone, key = 'id') {
  const oldRows = encode(beforeRows || []);
  const newRows = encode(afterRows || []);
  const oldMap = new Map(oldRows.map(row => [String(row[key]), row]));
  const newMap = new Map(newRows.map(row => [String(row[key]), row]));

  for (const [id, row] of newMap) {
    if (!id || id === 'undefined') throw new Error(`${path} 存在缺少 id 的记录`);
    const previous = oldMap.get(id);
    const url = `${path}/${encodeURIComponent(id)}`;
    if (!previous) {
      if (path === '/punches' && (await api.get(path, { params: { userId: row.userId, date: row.date } })).length) {
        throw new Error('当天已打卡，不能重复提交');
      }
      if (path === '/users' && (await api.get(path, { params: { username: row.username } })).length) {
        throw new Error('该账号已存在');
      }
      await api.post(path, row);
    } else if (!same(previous, row)) {
      // Merge changed fields into the newest server row to avoid overwriting unrelated updates.
      const latest = await api.get(url);
      for (const field of new Set([...Object.keys(previous), ...Object.keys(row)])) {
        if (!same(previous[field], row[field])) {
          if (field in row) latest[field] = row[field];
          else delete latest[field];
        }
      }
      await api.put(url, latest);
    }
  }

  for (const id of oldMap.keys()) {
    if (!newMap.has(id)) await api.delete(`${path}/${encodeURIComponent(id)}`);
  }
}

export async function writeCore(api, before, after) {
  await syncRows(api, '/users', before.users, after.users, rows => clone(rows));
  await syncRows(api, '/punches', before.records, after.records, rows => rows.map(toPunch));

  for (const [key, path, encode] of collectionSpecs) {
    await syncRows(api, path, before[key], after[key], encode);
  }

  if (!same(before.notice, after.notice)) {
    const notice = after.notice || emptyNotice();
    if (notice.id && notice.pinned === false) await api.delete(`/notices/${encodeURIComponent(notice.id)}`);
    else if (notice.id) {
      const latest = await api.get(`/notices/${encodeURIComponent(notice.id)}`);
      await api.put(`/notices/${encodeURIComponent(notice.id)}`, { ...latest, ...notice, pinned: true });
    } else if (notice.pinned) {
      await api.post('/notices', { ...notice, pinned: true });
    }
  }
}

// One-time, non-destructive migration of browser-only extension data.
// A table is migrated only when its server-side collection is empty; existing server data wins.
export async function migrateLegacyExtensions(api, localData, serverData) {
  let migrated = 0;
  for (const [key, path, encode] of collectionSpecs) {
    const serverRows = key === 'pets'
      ? Object.entries(serverData[key] || {}).map(([userId, pet]) => ({ id: userId, userId, ...clone(pet) }))
      : key === 'bookmarks'
        ? (serverData[key] || []).map(item => typeof item === 'string' ? ({ id: item, articleId: item }) : clone(item))
        : (serverData[key] || []);
    if (serverRows.length) continue;
    const localRows = encode(localData[key] || (key === 'pets' ? {} : []));
    for (const row of localRows) {
      if (!row?.id) continue;
      await api.post(path, row);
      migrated++;
    }
  }
  return migrated;
}
