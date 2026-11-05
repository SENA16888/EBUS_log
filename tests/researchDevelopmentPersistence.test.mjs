import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise the exported persistence API without Firebase credentials, network
// requests or writes to production. Transactions commit buffered changes only
// after the callback succeeds, matching the conflict contract used by the UI.
const store = new Map();
const reads = [];
let failWrite;
let failReadCollection;
const clone = value => structuredClone(value);
const snapshot = ref => ({
  id: ref.id,
  exists: () => store.has(ref.path),
  data: () => clone(store.get(ref.path))
});
const collectionSnapshot = ref => ({ docs: [...store.entries()]
  .filter(([path]) => path.startsWith(`${ref.path}/`))
  .map(([path]) => snapshot({ path, id: path.split('/').at(-1) })) });

globalThis.__rdFirebaseMock = {
  initializeApp: () => ({}),
  getFirestore: () => ({}), getAuth: () => ({}), getStorage: () => ({}),
  onAuthStateChanged: (_auth, callback) => {
    queueMicrotask(() => callback({ uid: 'test-only', isAnonymous: true }));
    return () => {};
  },
  signInAnonymously: async () => { throw new Error('Unexpected sign in'); },
  doc: (_db, ...path) => ({ path: path.join('/'), id: path.at(-1) }),
  collection: (_db, path) => ({ path }),
  getDocs: async ref => {
    reads.push({ path: ref.path, source: 'default' });
    return collectionSnapshot(ref);
  },
  getDocsFromServer: async ref => {
    reads.push({ path: ref.path, source: 'server' });
    if (ref.path === failReadCollection) throw new Error('permission-denied');
    return collectionSnapshot(ref);
  },
  runTransaction: async (_db, operation) => {
    const pending = [];
    const value = await operation({
      get: async ref => snapshot(ref),
      set: (ref, data) => pending.push(() => store.set(ref.path, clone(data))),
      delete: ref => pending.push(() => store.delete(ref.path))
    });
    if (failWrite) throw failWrite;
    pending.forEach(commit => commit());
    return value;
  },
  getDoc: async ref => snapshot(ref),
  setDoc: async () => { throw new Error('Unexpected setDoc'); },
  deleteDoc: async () => { throw new Error('Unexpected deleteDoc'); },
  onSnapshot: () => { throw new Error('Unexpected subscription'); },
  writeBatch: () => {
    const pending = [];
    return {
      set: (ref, data) => pending.push(() => store.set(ref.path, clone(data))),
      commit: async () => pending.forEach(commit => commit())
    };
  },
  ref: () => { throw new Error('Unexpected storage'); },
  uploadBytes: async () => { throw new Error('Unexpected upload'); },
  getDownloadURL: async () => { throw new Error('Unexpected download'); }
};

const bundle = await build({
  entryPoints: ['services/firebaseService.ts'], bundle: true, write: false,
  format: 'esm', platform: 'node', logLevel: 'silent',
  plugins: [{ name: 'firebase-test-only', setup(builder) {
    builder.onResolve({ filter: /^firebase\// }, args => ({ path: args.path, namespace: 'test-firebase' }));
    builder.onLoad({ filter: /.*/, namespace: 'test-firebase' }, () => ({
      contents: Object.keys(globalThis.__rdFirebaseMock)
        .map(name => `export const ${name} = (...args) => globalThis.__rdFirebaseMock.${name}(...args);`).join('\n')
    }));
  } }]
});
const persistence = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const { RD_STATE_KEYS, saveResearchDevelopmentRecord: save, loadResearchDevelopmentState: load } = persistence;
const goal = (id, title = 'Mục tiêu tháng') => ({
  id, title, periodType: 'MONTH', periodKey: '2026-11', expectedResult: 'Hoàn thiện mẫu',
  status: 'ACTIVE', createdAt: '2026-11-01T00:00:00.000Z'
});

test.beforeEach(() => {
  store.clear(); reads.length = 0; failWrite = undefined; failReadCollection = undefined;
});

test('create persists stable ID/version and all four collections load from server', async () => {
  const created = await save('rdGoals', goal('goal-a'), { id: 'user-a', name: 'Người quản lý', role: 'MANAGER', phone: 'excluded' });
  assert.equal(created.version, 1);
  assert.equal(created.createdAt, '2026-11-01T00:00:00.000Z');
  assert.deepEqual(created.updatedBy, { id: 'user-a', name: 'Người quản lý', role: 'MANAGER' });
  const loaded = await load();
  assert.deepEqual(loaded.rdGoals, [created]);
  assert.deepEqual(loaded.rdProjects, []);
  assert.deepEqual(loaded.rdTasks, []);
  assert.deepEqual(loaded.rdUpdates, []);
  assert.deepEqual(reads.map(read => read.path).sort(), [...RD_STATE_KEYS].sort());
  assert.ok(reads.every(read => read.source === 'server'));
});

test('two loaded sessions cannot silently overwrite the same goal', async () => {
  await save('rdGoals', goal('shared'));
  const sessionA = await load();
  const sessionB = await load();
  const first = await save('rdGoals', { ...sessionA.rdGoals[0], title: 'Phiên A', createdAt: 'rewritten' });
  assert.equal(first.version, 2);
  assert.equal(first.createdAt, '2026-11-01T00:00:00.000Z');
  const draftB = { ...sessionB.rdGoals[0], title: 'Phiên B' };
  await assert.rejects(save('rdGoals', draftB), error => {
    assert.equal(error.code, 'RND_VERSION_CONFLICT');
    assert.equal(error.remoteDoc.title, 'Phiên A');
    return true;
  });
  assert.equal(draftB.title, 'Phiên B');
  assert.equal(draftB.version, 1);
  assert.equal((await load()).rdGoals[0].title, 'Phiên A');
});

test('an edit of a deleted record rejects without recreating it', async () => {
  const existing = await save('rdGoals', goal('removed'));
  store.delete('rdGoals/removed');
  await assert.rejects(save('rdGoals', { ...existing, title: 'Stale edit' }), { code: 'RND_RECORD_MISSING' });
  assert.equal(store.has('rdGoals/removed'), false);
});

test('a new ID collision rejects even if the remote record has no version', async () => {
  store.set('rdGoals/collision', goal('collision', 'Remote legacy record'));
  await assert.rejects(save('rdGoals', goal('collision', 'New draft')), { code: 'RND_VERSION_CONFLICT' });
  assert.equal(store.get('rdGoals/collision').title, 'Remote legacy record');
});

test('network failure rejects and leaves persisted content and caller draft unchanged', async () => {
  const created = await save('rdGoals', goal('offline'));
  const draft = { ...created, title: 'Unsaved draft' };
  failWrite = new Error('unavailable');
  await assert.rejects(save('rdGoals', draft), /unavailable/);
  assert.equal(store.get('rdGoals/offline').title, created.title);
  assert.equal(draft.title, 'Unsaved draft');
  assert.equal(draft.version, 1);
});

test('server reload rejects the entire result if any R&D collection is inaccessible', async () => {
  await save('rdGoals', goal('existing'));
  failReadCollection = 'rdTasks';
  await assert.rejects(load(), /permission-denied/);
  assert.equal(store.get('rdGoals/existing').version, 1);
});

test('global initial load and autosave can explicitly exclude all R&D records', async () => {
  const created = await save('rdGoals', goal('direct-only'));
  const initial = await persistence.loadCollectionState({ excludeKeys: RD_STATE_KEYS });
  assert.equal('rdGoals' in initial, false);
  assert.ok(reads.every(read => !RD_STATE_KEYS.includes(read.path)));
  const result = await persistence.syncCollectionStateDiff(
    { rdGoals: [created] }, { rdGoals: [{ ...created, title: 'Queued stale snapshot' }] }, null,
    { excludeKeys: RD_STATE_KEYS }
  );
  assert.equal(store.get('rdGoals/direct-only').title, created.title);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.remoteOverrides, {});
});

test('invalid versions and document IDs fail before a transaction writes', async () => {
  for (const version of [-1, 1.5, '1', NaN]) {
    await assert.rejects(save('rdGoals', { ...goal('bad-version'), version }), /Phiên bản/);
  }
  await assert.rejects(save('rdGoals', goal('bad/id')), /ID hợp lệ/);
  assert.equal(store.size, 0);
});

test('legacy initialization excludes R&D reads and seeding even if a seed contains records', async () => {
  const status = await persistence.ensureCollectionModelInitialized(
    { rdGoals: [goal('must-not-seed')] }, undefined, { excludeKeys: RD_STATE_KEYS }
  );
  assert.equal(status, 'seeded-defaults');
  assert.ok(reads.every(read => !RD_STATE_KEYS.includes(read.path)));
  assert.equal(store.has('rdGoals/must-not-seed'), false);
  assert.equal(store.get('systemMeta/collectionModel').initialized, true);
});
