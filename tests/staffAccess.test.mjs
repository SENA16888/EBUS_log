import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['services/staffAccess.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const S = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

const NOW = '2026-12-11T00:00:00.000Z';
const acc = (id, email, role = 'STAFF', extra = {}) => ({ id, name: id, phone: '', email, role, permissions: ['EVENTS_VIEW'], isActive: true, ...extra });
const existing = (email, data) => ({ email, data: { managedBy: 'elog', ...data } });
const asManager = { actorIsAdmin: false, now: NOW };
const asAdmin = { actorIsAdmin: true, now: NOW };

test('emails are trimmed, lower-cased and validated', () => {
  assert.equal(S.normalizeEmail('  An.Nguyen@Gmail.COM '), 'an.nguyen@gmail.com');
  assert.ok(S.isValidEmail('a@b.vn'));
  for (const bad of ['', 'abc', 'a@b', 'a b@c.vn', undefined]) assert.equal(S.isValidEmail(bad), false, String(bad));
});

test('new accounts with email are granted; accounts without email are ignored', () => {
  const plan = S.planStaffAccessSync([acc('u1', 'A@ebus.vn'), acc('u2', ''), acc('u3', 'not-an-email')], [], asManager);
  assert.deepEqual(plan.upserts.map(u => u.email), ['a@ebus.vn']);
  assert.deepEqual(plan.upserts[0].entry, { accountId: 'u1', name: 'u1', role: 'STAFF', permissions: ['EVENTS_VIEW'], active: true, managedBy: 'elog', updatedAt: NOW });
});

test('unchanged entries are not rewritten; changed permissions, role or active flag are', () => {
  const entry = S.staffAccessEntry(acc('u1', 'a@ebus.vn'), 'earlier');
  assert.deepEqual(S.planStaffAccessSync([acc('u1', 'a@ebus.vn')], [existing('a@ebus.vn', entry)], asManager).upserts, []);
  const changed = S.planStaffAccessSync([acc('u1', 'a@ebus.vn', 'STAFF', { isActive: false })], [existing('a@ebus.vn', entry)], asManager);
  assert.equal(changed.upserts[0].entry.active, false);
  const perms = S.planStaffAccessSync([acc('u1', 'a@ebus.vn', 'STAFF', { permissions: ['EVENTS_EDIT', 'EVENTS_VIEW'] })], [existing('a@ebus.vn', entry)], asManager);
  assert.deepEqual(perms.upserts[0].entry.permissions, ['EVENTS_EDIT', 'EVENTS_VIEW']);
});

test('changing or removing an email revokes the old address', () => {
  const old = existing('old@ebus.vn', S.staffAccessEntry(acc('u1', 'old@ebus.vn'), 'x'));
  const plan = S.planStaffAccessSync([acc('u1', 'new@ebus.vn')], [old], asManager);
  assert.deepEqual(plan.upserts.map(u => u.email), ['new@ebus.vn']);
  assert.deepEqual(plan.deletes, ['old@ebus.vn']);
  assert.deepEqual(S.planStaffAccessSync([], [old], asManager).deletes, ['old@ebus.vn']);
});

test('one email on two accounts grants neither and is reported', () => {
  const plan = S.planStaffAccessSync([acc('u1', 'x@ebus.vn'), acc('u2', 'X@ebus.vn')], [], asManager);
  assert.deepEqual(plan.upserts, []);
  assert.deepEqual(plan.duplicates, ['x@ebus.vn']);
});

test('entries added by hand in the console are never changed or deleted', () => {
  const manual = { email: 'boss@ebus.vn', data: { accountId: 'u-boss', role: 'ADMIN', active: true, permissions: [] } };
  const plan = S.planStaffAccessSync([acc('u-boss', 'boss@ebus.vn', 'STAFF')], [manual], asAdmin);
  assert.deepEqual(plan.upserts, []);
  assert.deepEqual(plan.deletes, []);
});

test('only an admin writes admin entries; managers skip them instead of failing', () => {
  const accounts = [acc('u-admin', 'admin@ebus.vn', 'ADMIN'), acc('u1', 'a@ebus.vn')];
  const manager = S.planStaffAccessSync(accounts, [], asManager);
  assert.deepEqual(manager.upserts.map(u => u.email), ['a@ebus.vn']);
  assert.deepEqual(manager.skippedAdmin, ['admin@ebus.vn']);
  const demote = S.planStaffAccessSync([acc('u-admin', 'admin@ebus.vn', 'STAFF')], [existing('admin@ebus.vn', { accountId: 'u-admin', role: 'ADMIN', active: true, permissions: [] })], asManager);
  assert.deepEqual(demote.upserts, []);
  assert.deepEqual(demote.skippedAdmin, ['admin@ebus.vn']);
  assert.deepEqual(S.planStaffAccessSync(accounts, [], asAdmin).upserts.map(u => u.email), ['a@ebus.vn', 'admin@ebus.vn']);
});

test('excluded accounts (the dev-only admin) are never synced', () => {
  const plan = S.planStaffAccessSync([acc('user-dev-admin', 'dev@ebus.vn', 'ADMIN')], [], { ...asAdmin, excludeAccountIds: ['user-dev-admin'] });
  assert.deepEqual(plan.upserts, []);
});

test('session: only verified, active staff emails get in', () => {
  const user = (email, emailVerified = true, isAnonymous = false) => ({ email, emailVerified, isAnonymous });
  assert.deepEqual(S.resolveStaffSession(null, null), { status: 'signedOut' });
  assert.deepEqual(S.resolveStaffSession(user(null, false, true), null), { status: 'signedOut' });
  assert.equal(S.resolveStaffSession(user('A@x.vn', false), { accountId: 'u1', active: true }).reason, 'NOT_VERIFIED');
  assert.equal(S.resolveStaffSession(user('a@x.vn'), null).reason, 'NOT_STAFF');
  assert.equal(S.resolveStaffSession(user('a@x.vn'), { accountId: 'u1', active: false }).reason, 'INACTIVE');
  assert.deepEqual(S.resolveStaffSession(user('A@x.vn'), { accountId: 'u1', active: true, role: 'MANAGER' }),
    { status: 'ready', email: 'a@x.vn', accountId: 'u1', role: 'MANAGER' });
});
