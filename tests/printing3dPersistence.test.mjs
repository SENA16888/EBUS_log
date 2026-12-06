import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const store = new Map();
let sequence = 0;
let failWrite = false;
let failRead = false;
const snapshot = ref => ({ id: ref.id, exists: () => store.has(ref.path), data: () => structuredClone(store.get(ref.path)) });
globalThis.__printingMock = {
  doc: (parent, ...parts) => {
    const path = parent.path ? `${parent.path}/${parts[0] || `entry-${++sequence}`}` : parts.join('/');
    return { path, id: path.split('/').at(-1) };
  },
  collection: (_db, path) => ({ path }),
  query: (ref, condition) => ({ ...ref, condition }),
  where: (field, operator, value) => ({ field, operator, value }),
  getDocFromServer: async ref => { if (failRead) throw Error('unavailable'); return snapshot(ref); },
  getDocsFromServer: async ref => {
    if (failRead) throw Error('unavailable');
    return { docs: [...store].filter(([path, value]) => path.startsWith(`${ref.path}/`) && (!ref.condition || value[ref.condition.field] === ref.condition.value))
      .map(([path]) => snapshot({ path, id: path.split('/').at(-1) })) };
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
const bundle = await build({
  entryPoints: ['services/printing3dPersistence.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'offline-printing', setup(builder) {
    builder.onResolve({ filter: /firebaseService$/ }, () => ({ path: 'session', namespace: 'mock' }));
    builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'firestore', namespace: 'mock' }));
    builder.onLoad({ filter: /.*/, namespace: 'mock' }, args => ({ contents: args.path === 'session'
      ? 'export const db = {}; export const initializeAuth = async () => {};'
      : Object.keys(globalThis.__printingMock).map(name => `export const ${name} = (...args) => globalThis.__printingMock.${name}(...args);`).join('\n') }));
  } }]
});
const persistence = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const user = { id: 'admin', name: 'Quản lý', role: 'ADMIN', permissions: [] };
const barcode = '0012345678901';
const save = action => persistence.savePrinting3dAction({ barcode, ...action }, user);
const issue = () => save({ kind: 'ISSUE', memberName: 'An', parentPhone: '' });
const renewal = version => ({ kind: 'RENEW', expectedVersion: version, amountVnd: 300000, period: '30_DAYS', note: '' });
test.beforeEach(() => { store.clear(); failWrite = false; failRead = false; });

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
