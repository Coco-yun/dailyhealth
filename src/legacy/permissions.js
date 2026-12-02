// Client-side role helpers for the classroom demo.
// These checks improve UI/action consistency but are NOT server-side authorization.
export function isAdminUser(user) {
  return Boolean(user && user.role === 'admin');
}

export function isStudentUser(user) {
  return Boolean(user && user.role !== 'admin');
}

export function canReadRecord(record, user) {
  if (!record || !user) return false;
  return isAdminUser(user) || String(record.userId) === String(user.id);
}

export function canManageStudent(target, actor) {
  return Boolean(
    isAdminUser(actor) &&
    target &&
    target.role !== 'admin' &&
    String(target.id) !== String(actor.id)
  );
}

export function canManageAdminData(user) {
  return isAdminUser(user);
}

export function canManageOwnData(record, user) {
  return Boolean(user && record && String(record.userId) === String(user.id));
}
