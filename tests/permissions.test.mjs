import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAdminUser, isStudentUser, canReadRecord, canManageStudent } from '../src/legacy/permissions.js';

const admin = { id: 'admin-1', role: 'admin' };
const student = { id: 'student-1', role: 'user' };

test('role helpers distinguish administrator, student and anonymous users', () => {
  assert.equal(isAdminUser(admin), true);
  assert.equal(isAdminUser(student), false);
  assert.equal(isStudentUser(student), true);
  assert.equal(isStudentUser(admin), false);
  assert.equal(isStudentUser(null), false);
});

test('record access is limited to its owner or an administrator', () => {
  const own = { id: 'r1', userId: 'student-1' };
  const other = { id: 'r2', userId: 'student-2' };
  assert.equal(canReadRecord(own, student), true);
  assert.equal(canReadRecord(other, student), false);
  assert.equal(canReadRecord(other, admin), true);
  assert.equal(canReadRecord(own, null), false);
});

test('administrator can manage student accounts but cannot delete admin or self', () => {
  assert.equal(canManageStudent(student, admin), true);
  assert.equal(canManageStudent(admin, admin), false);
  assert.equal(canManageStudent({ id: 'admin-2', role: 'admin' }, admin), false);
  assert.equal(canManageStudent(student, student), false);
  assert.equal(canManageStudent(null, admin), false);
});

test('sensitive legacy actions have explicit role guards', () => {
  const source = readFileSync(new URL('../src/legacy/app.js', import.meta.url), 'utf8');
  const adminActions = [
    'showUserDetail', 'contactFirstAbnormal', 'showContactStudent', 'submitContact',
    'showEmployeeForm', 'saveEmployee', 'deleteEmployee', 'confirmDeleteEmployee',
    'approveResetRequest', 'rejectResetRequest', 'exportCSV', 'exportHTML'
  ];
  for (const name of adminActions) {
    const match = source.match(new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{([\\s\\S]*?)(?=\\nfunction |\\nasync function |\\n\\/\\*|$)`));
    assert.ok(match, `missing function ${name}`);
    assert.match(match[1], /requireAdmin\(/, `${name} must call requireAdmin()`);
  }
  for (const name of ['toggleBookmark', 'saveMeal', 'saveWorkout', 'submitLeave']) {
    const match = source.match(new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([^)]*\\)\\s*\\{([\\s\\S]*?)(?=\\nfunction |\\nasync function |\\n\\/\\*|$)`));
    assert.ok(match, `missing function ${name}`);
    assert.match(match[1], /requireStudent\(/, `${name} must call requireStudent()`);
  }
});
