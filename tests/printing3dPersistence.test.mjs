import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const store = new Map();
let sequence = 0;
let failWrite = false;
let failRead = false;
let failBatch = false;
let afterBatch;
const reads = [];
const batches = [];
const snapshot = ref => ({ id: ref.id, exists: () => store.has(ref.path), data: () => structuredClone(store.get(ref.path)) });
globalThis.__printingMock = {
  doc: (parent, ...parts) => {
    const path = parent.path ? `${parent.path}/${parts[0] || `entry-${++sequence}`}` : parts.join('/');
    return { path, id: path.split('/').at(-1) };
  },
  collection: (_db, ...parts) => ({ path: parts.join('/') }),
  query: (ref, condition) => ({ ...ref, condition }),
  where: (field, operator, value) => ({ field, operator, value }),
  getDocFromServer: async ref => { reads.push(ref.path); if (failRead) throw Error('unavailable'); return snapshot(ref); },
  getDocsFromServer: async ref => {
    reads.push(ref.path);
    if (failRead) throw Error('unavailable');
    return { docs: [...store].filter(([path, value]) => path.startsWith(`${ref.path}/`) && (!ref.condition || value[ref.condition.field] === ref.condition.value))
      .map(([path]) => snapshot({ path, id: path.split('/').at(-1) })) };
  },
  writeBatch: () => {
    const pending = [];
    return {
      set: (ref, value) => pending.push(() => store.set(ref.path, structuredClone(value))),
      commit: async () => { if (failBatch) throw Error('batch-unavailable'); batches.push(pending.length); pending.forEach(write => write()); if (afterBatch) { const callback = afterBatch; afterBatch = undefined; await callback(); } }
    };
  },
  runTransaction: async (_db, callback) => {
    const pending = [];
    const result = await callback({
      get: async ref => snapshot(ref),
      set: (ref, value) => pending.push(() => store.set(ref.path, structuredClone(value)))
    });
    if (failWrite) throw Error('unavailable');
    pending.forEach(write => write());
    return result;
  }
};
const bundleOptions = {
  bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'offline-printing', setup(builder) {
    builder.onResolve({ filter: /firebaseService$/ }, () => ({ path: 'session', namespace: 'mock' }));
    builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'firestore', namespace: 'mock' }));
    builder.onLoad({ filter: /.*/, namespace: 'mock' }, args => ({ contents: args.path === 'session'
      ? 'export const db = {}; export const initializeAuth = async () => {};'
      : Object.keys(globalThis.__printingMock).map(name => `export const ${name} = (...args) => globalThis.__printingMock.${name}(...args);`).join('\n') }));
  } }]
};
const bundle = await build({ ...bundleOptions, entryPoints: ['services/printing3dPersistence.ts'] });
const persistence = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const publicBundle = await build({ ...bundleOptions, entryPoints: ['services/printing3dPublicPersistence.ts'] });
const publicReader = await import(`data:text/javascript;base64,${Buffer.from(publicBundle.outputFiles[0].text).toString('base64')}`);
const user = { id: 'admin', name: 'Quản lý', role: 'ADMIN', permissions: [] };
const barcode = '0012345678901';
const save = action => persistence.savePrinting3dAction({ barcode, ...action }, user);
const issue = () => save({ kind: 'ISSUE', memberName: 'An', parentPhone: '' });
const renewal = version => ({ kind: 'RENEW', expectedVersion: version, amountVnd: 300000, period: '30_DAYS', note: '' });
test.beforeEach(() => { store.clear(); failWrite = false; failRead = false; failBatch = false; afterBatch = undefined; reads.length = 0; batches.length = 0; });

test('unique barcode issue, card and ledger commit atomically, server reads are scoped to card', async () => {
  const first = await issue();
  assert.equal(first.card.version, 1);
  await assert.rejects(issue(), /đã được phát hành/);
  assert.equal(store.size, 2);
  await persistence.savePrinting3dAction({ kind: 'ISSUE', barcode: '999999', memberName: '', parentPhone: '' }, user);
  const renewed = await save(renewal(1));
  assert.equal(renewed.card.balanceGrams, 1000);
  assert.equal((await persistence.loadPrinting3dCards(user)).length, 2);
  const history = await persistence.loadPrinting3dHistory(barcode, user);
  assert.equal(history.length, 2);
  assert.ok(history.every(entry => entry.cardId === barcode));
  assert.ok(history.some(entry => entry.kind === 'RENEW' && entry.balanceAfterGrams === 1000));
  assert.equal((await persistence.findPrinting3dCard(barcode, user)).balanceGrams, 1000);
  assert.equal(await persistence.findPrinting3dCard('111111', user), null);
});

test('two sessions cannot double-spend or overwrite a renewal with a stale version', async () => {
  await issue();
  await save(renewal(1));
  await assert.rejects(save(renewal(1)), /phiên khác/);
  await save({ kind: 'PRINT', expectedVersion: 2, grams: 800, printCount: 1, note: 'Robot' });
  await assert.rejects(save({ kind: 'PRINT', expectedVersion: 2, grams: 800, printCount: 1, note: 'Stale' }), /phiên khác/);
  assert.equal(store.get(`printing3dCards/${barcode}`).balanceGrams, 200);
  assert.equal((await persistence.loadPrinting3dHistory(barcode, user)).length, 3);
});

test('failed commit leaves both balance and history untouched, retry succeeds once', async () => {
  await issue();
  failWrite = true;
  await assert.rejects(save(renewal(1)), /unavailable/);
  assert.equal(store.get(`printing3dCards/${barcode}`).balanceGrams, 0);
  assert.equal(store.size, 2);
  failWrite = false;
  await save(renewal(1));
  assert.equal(store.get(`printing3dCards/${barcode}`).balanceGrams, 1000);
  assert.equal(store.size, 3);
});

test('reset preserves all immutable history and does not count as a newly issued physical card', async () => {
  await issue();
  await save(renewal(1));
  const old = await persistence.loadPrinting3dHistory(barcode, user);
  const reset = await save({ kind: 'RESET', expectedVersion: 2, memberName: 'Bình', parentPhone: '', confirmBarcode: barcode, note: '' });
  assert.equal((await persistence.loadPrinting3dCards(user)).length, 1);
  const history = await persistence.loadPrinting3dHistory(barcode, user);
  assert.equal(history.length, 3);
  for (const entry of old) assert.deepEqual(history.find(item => item.id === entry.id), entry);
  assert.equal(reset.card.balanceGrams, 0);
  assert.equal(history.filter(entry => entry.membershipId === reset.card.membershipId).length, 1);
});

test('read errors reject instead of reporting an empty successful load and readers cannot write', async () => {
  failRead = true;
  await assert.rejects(persistence.loadPrinting3dCards(user), /unavailable/);
  await assert.rejects(persistence.loadPrinting3dHistory(barcode, user), /unavailable/);
  const reader = { ...user, role: 'STAFF', permissions: ['PRINTING3D_VIEW'] };
  await assert.rejects(persistence.savePrinting3dAction({ kind: 'ISSUE', barcode, memberName: '', parentPhone: '' }, reader), /quyền/);
  assert.equal(store.size, 0);
});

test('public share backfills current history, stays stable and never reads private collections for parents', async () => {
  await issue(); await save(renewal(1));
  await save({ kind: 'PRINT', expectedVersion: 2, grams: 350, printCount: 2, note: 'Robot' });
  const card = await persistence.preparePrinting3dShare(barcode, user);
  assert.match(card.publicShareToken, /^[a-f0-9]{64}$/);
  assert.equal(card.version, 4);
  assert.equal((await persistence.preparePrinting3dShare(barcode, user)).publicShareToken, card.publicShareToken);
  reads.length = 0;
  const publicData = await publicReader.loadPrinting3dPublicCard(card.publicShareToken);
  assert.equal(publicData.card.balanceGrams, 650);
  assert.equal(publicData.entries.length, 2);
  assert.ok(publicData.entries.some(entry => entry.kind === 'PRINT' && entry.note === 'Robot'));
  assert.ok(reads.every(path => path.startsWith(`printing3dPublicCards/${card.publicShareToken}`)));
  for (const forbidden of ['parentPhone', 'actor', 'previousMembership', 'membershipId', 'publicShareToken', 'amountVnd']) assert.ok(!JSON.stringify(publicData).includes(forbidden));
});

test('print, renewal and profile changes update the parent view atomically; failed writes leave both unchanged', async () => {
  await issue(); await save(renewal(1));
  const shared = await persistence.preparePrinting3dShare(barcode, user);
  failWrite = true;
  await assert.rejects(save({ kind: 'PRINT', expectedVersion: shared.version, grams: 80, printCount: 1, note: 'Xe' }), /unavailable/);
  assert.equal((await publicReader.loadPrinting3dPublicCard(shared.publicShareToken)).card.balanceGrams, 1000);
  failWrite = false;
  const printed = await save({ kind: 'PRINT', expectedVersion: shared.version, grams: 80, printCount: 1, note: 'Xe' });
  const renewed = await save(renewal(printed.card.version));
  await save({ kind: 'PROFILE', expectedVersion: renewed.card.version, memberName: 'An mới', parentPhone: '0912345678' });
  const data = await publicReader.loadPrinting3dPublicCard(shared.publicShareToken);
  assert.equal(data.card.balanceGrams, 1920);
  assert.equal(data.card.memberName, 'An mới');
  assert.equal(data.entries.length, 3);
  assert.equal(data.card.parentPhone, undefined);
});

test('reset revokes old capability and a new link includes only the new owner history', async () => {
  await issue(); await save(renewal(1));
  const first = await persistence.preparePrinting3dShare(barcode, user);
  const reset = await save({ kind: 'RESET', expectedVersion: first.version, memberName: 'Bình', parentPhone: '', confirmBarcode: barcode, note: 'Private handover' });
  assert.equal(reset.card.publicShareToken, null);
  assert.equal(await publicReader.loadPrinting3dPublicCard(first.publicShareToken), null);
  assert.deepEqual(Object.keys(store.get(`printing3dPublicCards/${first.publicShareToken}`)).sort(), ['active', 'updatedAt']);
  const second = await persistence.preparePrinting3dShare(barcode, user);
  assert.notEqual(first.publicShareToken, second.publicShareToken);
  const data = await publicReader.loadPrinting3dPublicCard(second.publicShareToken);
  assert.equal(data.card.memberName, 'Bình');
  assert.deepEqual(data.entries, []);
  assert.equal(data.card.balanceGrams, 0);
});

test('invalid, missing and unpublished links reveal no data, with no query for invalid tokens', async () => {
  for (const token of ['', barcode, '../cards', 'a'.repeat(63)]) assert.equal(await publicReader.loadPrinting3dPublicCard(token), null);
  assert.deepEqual(reads, []);
  assert.equal(await publicReader.loadPrinting3dPublicCard('a'.repeat(64)), null);
  store.set(`printing3dPublicCards/${'b'.repeat(64)}`, { active: false });
  assert.equal(await publicReader.loadPrinting3dPublicCard('b'.repeat(64)), null);
  assert.ok(reads.every(path => !path.endsWith('/entries')));
});

test('failed or conflicting backfill never activates a partial share', async () => {
  await issue(); await save(renewal(1));
  failBatch = true;
  await assert.rejects(persistence.preparePrinting3dShare(barcode, user), /batch-unavailable/);
  assert.equal(store.get(`printing3dCards/${barcode}`).publicShareToken, undefined);
  assert.ok([...store].filter(([path]) => path.startsWith('printing3dPublicCards/')).every(([, doc]) => !doc.active));
  failBatch = false;
  afterBatch = async () => { await save({ kind: 'PRINT', expectedVersion: 2, grams: 10, printCount: 1, note: 'Concurrent print' }); };
  await assert.rejects(persistence.preparePrinting3dShare(barcode, user), /vừa được cập nhật/);
  assert.equal(store.get(`printing3dCards/${barcode}`).publicShareToken, undefined);
  const saved = await persistence.preparePrinting3dShare(barcode, user);
  assert.equal((await publicReader.loadPrinting3dPublicCard(saved.publicShareToken)).card.balanceGrams, 990);
});

test('large history backfill uses bounded batches and readers cannot publish', async () => {
  const issued = await issue();
  for (let i = 0; i < 805; i++) store.set(`printing3dEntries/large-${i}`, {
    id: `large-${i}`, cardId: barcode, membershipId: issued.card.membershipId, kind: 'PRINT',
    occurredAt: '2026-12-06T00:00:00.000Z', grams: 1, printCount: 1, note: 'Test', balanceAfterGrams: 0
  });
  const shared = await persistence.preparePrinting3dShare(barcode, user);
  assert.deepEqual(batches, [400, 400, 5]);
  assert.equal((await publicReader.loadPrinting3dPublicCard(shared.publicShareToken)).entries.length, 805);
  await assert.rejects(persistence.preparePrinting3dShare(barcode, { ...user, role: 'STAFF', permissions: ['PRINTING3D_VIEW'] }), /quyền/);
});
