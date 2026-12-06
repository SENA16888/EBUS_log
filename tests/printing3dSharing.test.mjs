import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({ entryPoints: ['services/printing3dSharing.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const sharing = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const token = 'a'.repeat(64);
const card = { barcode: '0012345678901', memberName: 'An', parentPhone: 'private-phone', publicShareToken: token, membershipId: 'private-membership', balanceGrams: 650, usedGrams: 350, printCount: 2, renewalCount: 1, version: 3, assignedAt: '2026-12-06T00:00:00Z', purchasedAt: '2026-12-06T00:00:00Z', expiresAt: '2027-01-05T03:00:00Z', updatedAt: '2026-12-06T03:00:00Z' };

test('link preserves deployment base path, clears unrelated queries and uses an unguessable fragment', () => {
  const url = sharing.printing3dShareUrl('https://example.org/ebus/?ehLive=private#old', token);
  assert.equal(url, `https://example.org/ebus/#printing3d=${token}`);
  assert.equal(sharing.printing3dShareTokenFromHash(new URL(url).hash), token);
  assert.equal(sharing.printing3dShareTokenFromHash('#printing3d='), '');
  assert.equal(sharing.printing3dShareTokenFromHash('#other=1'), null);
  assert.throws(() => sharing.printing3dShareUrl('javascript:alert(1)', token));
  assert.throws(() => sharing.printing3dShareUrl('https://user:secret@example.com', token));
  assert.throws(() => sharing.printing3dShareUrl('https://example.org', card.barcode));
  const tokens = new Set(Array.from({ length: 100 }, () => sharing.generatePrinting3dShareToken()));
  assert.equal(tokens.size, 100);
  assert.ok([...tokens].every(sharing.isPrinting3dShareToken));
});

test('personalized editable message contains current balance, expiry, barcode and parent link', () => {
  const url = sharing.printing3dShareUrl('https://example.org', token);
  const message = sharing.printing3dMessage(card, url);
  for (const text of ['An', '650g', card.barcode, url, 'barcode']) assert.ok(message.includes(text));
  assert.match(message, /10:00.*5\/1\/27/);
  assert.ok(!message.includes('private-phone'));
  assert.match(sharing.printing3dMessage(card, url, 'RENEW'), /sau gia hạn/);
  assert.match(sharing.printing3dMessage({ ...card, expiresAt: null }, url), /Chưa kích hoạt/);
});

test('public projections exclude internal fields and previous memberships even in maliciously expanded objects', () => {
  assert.deepEqual(Object.keys(sharing.printing3dPublicCard(card)).sort(), ['active', 'barcode', 'memberName', 'assignedAt', 'purchasedAt', 'expiresAt', 'balanceGrams', 'usedGrams', 'printCount', 'renewalCount', 'version', 'updatedAt'].sort());
  const entry = { id: 'entry', membershipId: card.membershipId, kind: 'PRINT', occurredAt: card.updatedAt, balanceAfterGrams: 650, grams: 350, printCount: 2, note: 'Robot', actor: { name: 'Staff' }, previousMembership: card };
  assert.equal(sharing.printing3dPublicEntry(entry, 'other-member'), null);
  assert.equal(sharing.printing3dPublicEntry({ ...entry, kind: 'RESET' }, card.membershipId), null);
  const safe = sharing.printing3dPublicEntry(entry, card.membershipId);
  assert.equal(safe.note, 'Robot');
  assert.equal(safe.actor, undefined);
  assert.equal(safe.previousMembership, undefined);
  const renewal = sharing.printing3dPublicEntry({ ...entry, kind: 'RENEW', period: '30_DAYS', startsAt: card.purchasedAt, expiresAt: card.expiresAt, amountVnd: 300000, note: 'Internal payment note' }, card.membershipId);
  assert.equal(renewal.note, ''); assert.equal(renewal.amountVnd, undefined);
});
