import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function source(path) {
  const result = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}
const service = await source('services/printing3dService.ts');
const access = await source('services/accessControl.ts');
const admin = { id: 'admin', name: 'Quản lý', role: 'ADMIN', permissions: [], isActive: true };
const barcode = '0012345678901';
const date = new Date('2026-01-31T16:00:00.000Z'); // 23:00 in Vietnam
let sequence = 0;
const apply = (card, action, at = date, user = admin) => service.applyPrinting3dAction(card, {
  barcode, expectedVersion: card?.version, ...action
}, user, `entry-${++sequence}`, at);
const issue = () => apply(null, { kind: 'ISSUE', memberName: 'An', parentPhone: '0901234567' });
const renew = (card, at = date, period = '30_DAYS') => apply(card, { kind: 'RENEW', period, amountVnd: 300000, note: 'Đã chuyển khoản' }, at);
const print = (card, grams, printCount = 1, at = date) => apply(card, { kind: 'PRINT', grams, printCount, note: 'Mô hình robot' }, at);

test('issue preserves leading zeroes, records issuer and starts without paid time or resin', () => {
  const { card, entry } = issue();
  assert.equal(card.id, barcode);
  assert.equal(card.version, 1);
  assert.equal(card.issuedAt, date.toISOString());
  assert.equal(card.balanceGrams, 0);
  assert.equal(card.expiresAt, null);
  assert.equal(service.printing3dStatus(card, date), 'UNACTIVATED');
  assert.deepEqual(entry.actor, { id: 'admin', name: 'Quản lý' });
  assert.throws(() => print(card, 1), /gia hạn/);
  assert.throws(() => apply(card, { kind: 'ISSUE', memberName: '', parentPhone: '' }), /đã được phát hành/);
});

test('30 days and calendar months are distinct, including leap day and Vietnam midnight', () => {
  assert.equal(service.printing3dExpiry(date.toISOString(), '30_DAYS'), '2026-03-02T16:00:00.000Z');
  assert.equal(service.printing3dExpiry(date.toISOString(), 'MONTH'), '2026-02-28T16:00:00.000Z');
  assert.equal(service.printing3dExpiry('2024-01-31T16:00:00Z', 'MONTH'), '2024-02-29T16:00:00.000Z');
  assert.equal(service.printing3dExpiry('2026-01-31T17:00:00Z', 'MONTH'), '2026-02-28T17:00:00.000Z');
  assert.equal(service.printing3dExpiry('2026-12-31T16:00:00Z', 'MONTH'), '2027-01-31T16:00:00.000Z');
});

test('paid activation adds 1000g, tracks purchase/payment and early renewal extends existing expiry', () => {
  const first = renew(issue().card);
  assert.equal(first.card.balanceGrams, 1000);
  assert.equal(first.card.purchasedAt, date.toISOString());
  assert.equal(first.entry.amountVnd, 300000);
  assert.equal(first.entry.startsAt, date.toISOString());
  const used = print(first.card, 350, 2);
  assert.equal(used.card.balanceGrams, 650);
  assert.equal(used.card.usedGrams, 350);
  assert.equal(used.card.printCount, 2);
  assert.equal(used.entry.occurredAt, date.toISOString());
  assert.equal(used.entry.note, 'Mô hình robot');
  const next = renew(used.card, new Date('2026-02-10T03:00:00Z'));
  assert.equal(next.card.balanceGrams, 1650);
  assert.equal(next.entry.startsAt, first.card.expiresAt);
  assert.equal(next.card.expiresAt, '2026-04-01T16:00:00.000Z');
  assert.equal(next.card.purchasedAt, first.card.purchasedAt);
  assert.equal(next.card.renewalCount, 2);
  assert.equal(first.card.balanceGrams, 1000, 'input is immutable');
});

test('expiry blocks printing at the exact boundary, preserves resin, late renewal starts now', () => {
  const card = print(renew(issue().card).card, 222.25).card;
  assert.equal(service.printing3dStatus(card, new Date('2026-03-02T15:59:59.999Z')), 'ACTIVE');
  assert.equal(service.printing3dStatus(card, new Date(card.expiresAt)), 'EXPIRED');
  assert.throws(() => print(card, 1, 1, new Date(card.expiresAt)), /hết hạn/);
  const later = new Date('2026-05-01T03:00:00Z');
  const next = renew(card, later);
  assert.equal(next.card.balanceGrams, 1777.75);
  assert.equal(next.entry.startsAt, later.toISOString());
  assert.equal(next.card.expiresAt, '2026-05-31T03:00:00.000Z');
});

test('print totals use total grams once, reject overspending and avoid floating-point residue', () => {
  const card = renew(issue().card).card;
  const first = print(card, 999.7, 5).card;
  const second = print(first, 0.1).card;
  const exhausted = print(second, 0.2).card;
  assert.equal(exhausted.balanceGrams, 0);
  assert.equal(exhausted.usedGrams, 1000);
  assert.equal(exhausted.printCount, 7);
  assert.throws(() => print(exhausted, 0.01), /vượt quá/);
  for (const grams of [0, -1, NaN, Infinity, 0.001]) assert.throws(() => print(card, grams), /Số gam/);
  for (const count of [0, -1, 1.5, NaN]) assert.throws(() => print(card, 1, count), /Số lần/);
});

test('reset keeps physical card and prior history, separates owner, clears balance and expiry', () => {
  const before = print(renew(issue().card).card, 80, 2);
  assert.throws(() => apply(before.card, { kind: 'RESET', memberName: 'Bình', parentPhone: '', confirmBarcode: 'wrong', note: '' }), /xác nhận/);
  const reset = apply(before.card, { kind: 'RESET', memberName: 'Bình', parentPhone: '', confirmBarcode: barcode, note: 'Cấp lại thẻ' });
  assert.equal(reset.card.barcode, barcode);
  assert.equal(reset.card.issuedAt, before.card.issuedAt);
  assert.equal(reset.card.memberName, 'Bình');
  assert.notEqual(reset.card.membershipId, before.card.membershipId);
  assert.equal(reset.card.membershipId, reset.entry.id);
  assert.equal(reset.card.balanceGrams, 0);
  assert.equal(reset.card.printCount, 0);
  assert.equal(reset.card.usedGrams, 0);
  assert.equal(reset.card.renewalCount, 0);
  assert.equal(reset.card.expiresAt, null);
  assert.equal(reset.card.purchasedAt, null);
  assert.deepEqual(reset.entry.previousMembership, before.card);
  assert.equal(before.entry.memberName, 'An');
  assert.equal(renew(reset.card).card.balanceGrams, 1000);
});

test('profile corrections preserve membership, retain old profile and allow optional details', () => {
  const card = renew(issue().card).card;
  const changed = apply(card, { kind: 'PROFILE', memberName: ' An Nguyễn ', parentPhone: '' });
  assert.equal(changed.card.memberName, 'An Nguyễn');
  assert.equal(changed.card.membershipId, card.membershipId);
  assert.equal(changed.card.balanceGrams, 1000);
  assert.equal(changed.entry.previousProfile.parentPhone, '0901234567');
  assert.equal(apply(null, { kind: 'ISSUE', memberName: '', parentPhone: '' }).card.memberName, '');
});

test('stale edits, unpaid renewals, invalid identifiers and unauthorized writes are refused', () => {
  const card = issue().card;
  assert.throws(() => apply(card, { kind: 'RENEW', expectedVersion: 0, period: 'MONTH', amountVnd: 1, note: '' }), /phiên khác/);
  for (const amountVnd of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => apply(card, { kind: 'RENEW', period: 'MONTH', amountVnd, note: '' }), /số tiền/);
  for (const value of ['abc123', '12345', '123456/7', '1'.repeat(25)]) assert.throws(() => apply(null, { kind: 'ISSUE', barcode: value, memberName: '', parentPhone: '' }), /Barcode/);
  for (const user of [null, { ...admin, isActive: false }, { ...admin, role: 'STAFF', permissions: ['PRINTING3D_VIEW'] }]) {
    assert.throws(() => apply(null, { kind: 'ISSUE', memberName: '', parentPhone: '' }, date, user), /quyền/);
  }
  const editor = { ...admin, role: 'STAFF', permissions: ['PRINTING3D_VIEW', 'PRINTING3D_EDIT'] };
  assert.throws(() => apply(card, { kind: 'RESET', memberName: '', parentPhone: '', confirmBarcode: barcode, note: '' }, date, editor), /quyền/);
});

test('permissions migrate managers once, preserve deliberate removals and leave staff restricted', () => {
  const version = access.ACCESS_PERMISSION_VERSION;
  for (const key of ['PRINTING3D_VIEW', 'PRINTING3D_EDIT', 'PRINTING3D_RESET']) {
    assert.ok(access.getDefaultPermissionsForRole('ADMIN').includes(key));
    assert.ok(access.getDefaultPermissionsForRole('MANAGER').includes(key));
    assert.ok(access.normalizePermissionsForRole('MANAGER', ['EVENTS_VIEW'], 6).includes(key));
    assert.ok(!access.normalizePermissionsForRole('MANAGER', ['EVENTS_VIEW'], version).includes(key));
    assert.ok(!access.normalizePermissionsForRole('STAFF', [], 0).includes(key));
  }
  assert.ok(!access.normalizePermissionsForRole('MANAGER', ['EVENTS_VIEW'], 6).includes('COURSES_EDIT'));
  assert.ok(access.normalizePermissionsForRole('STAFF', ['PRINTING3D_EDIT'], version).includes('PRINTING3D_VIEW'));
});
