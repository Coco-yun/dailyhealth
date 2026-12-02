import { clone, writeCore } from './dataBridge.js';
export const bookmarkKey = (userId, articleId) => `${userId}:${articleId}`;
export async function writeAuthorizedCore(api, before, after, actor) {
  if (!actor?.id) throw new Error('请先登录');
  const oldUsers = new Map(before.users.map(u => [u.id, u]));
  for (const u of after.users) {
    const old = oldUsers.get(u.id);
    if (old && (u.password !== old.password || u.mustChangePassword !== old.mustChangePassword)) throw new Error('密码修改暂未开放，请联系管理员');
    if (!old && (actor.role !== 'admin' || typeof u.password !== 'string' || u.password.length < 8)) throw new Error('新增学生需要至少8位初始密码');
  }
  if (JSON.stringify(before.resetRequests) !== JSON.stringify(after.resetRequests)) throw new Error('密码重置暂未开放');
  const a = clone(before), b = clone(after);
  for (const snapshot of [a,b]) snapshot.bookmarks = snapshot.bookmarks.map(articleId => ({id:bookmarkKey(actor.id,articleId),articleId,userId:actor.id}));
  // The legacy admin UI deletes a student while retaining cached child rows.
  // The backend cascades deletion, so no client-side deletes of those children are needed.
  return writeCore(api,a,b);
}
