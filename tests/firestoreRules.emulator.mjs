// Firestore rules acceptance tests (Phase 1B). Run with `npm run test:rules`, which starts a
// loopback emulator loaded with firestore.rules. Never points at a real Firebase project.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectFirestoreEmulator, deleteDoc, setLogLevel, doc, getDoc, getDocs, collection, initializeFirestore, query, setDoc, terminate, where
} from 'firebase/firestore';

setLogLevel('silent');
const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = 'demo-ebus';
assert.match(HOST || '', /^127\.0\.0\.1:\d+$/, 'Only run against the loopback emulator (npm run test:rules)');
const [host, port] = HOST.split(':');
const BASE = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;

// ── Seeding through the emulator's admin bypass ──
const encode = value => {
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)])) } };
  return { stringValue: String(value) };
};
async function seed(path, data) {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: encode(data).mapValue.fields })
  });
  assert.ok(res.ok, `seed ${path}: ${res.status} ${await res.text()}`);
}

// ── One client per identity ──
const apps = [];
function client(name, token) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo' }, name);
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, host, Number(port), token ? { mockUserToken: token } : undefined);
  apps.push({ app, db });
  return db;
}
const google = (email, verified = true) => ({ sub: email, user_id: email, email, email_verified: verified, firebase: { sign_in_provider: 'google.com', identities: {} } });

let guest, anon, staff, staffUpper, manager, admin, stranger, inactive, unverified;
before(async () => {
  await seed('staffAccess/staff@ebus.vn', { accountId: 'u-staff', name: 'Staff', role: 'STAFF', permissions: ['EVENTS_VIEW'], active: true, managedBy: 'elog' });
  await seed('staffAccess/manager@ebus.vn', { accountId: 'u-man', name: 'Manager', role: 'MANAGER', permissions: ['ACCESS_MANAGE', 'EVENTS_EDIT', 'PRICING_VIEW'], active: true, managedBy: 'elog' });
  await seed('staffAccess/admin@ebus.vn', { accountId: 'u-admin', name: 'Admin', role: 'ADMIN', permissions: [], active: true, managedBy: 'elog' });
  await seed('staffAccess/inactive@ebus.vn', { accountId: 'u-off', name: 'Off', role: 'STAFF', permissions: ['EVENTS_VIEW'], active: false, managedBy: 'elog' });
  await seed('employees/e1', { name: 'Nguyễn A', salary: 9_000_000 });
  await seed('quotations/q1', { total: 10_000_000 });
  await seed('userAccounts/u-staff', { name: 'Staff', phone: '0900000000', role: 'STAFF' });
  await seed('pricingVersions/V1.1', { status: 'APPROVED_INTERNAL', params: { target_margin_bps: 3000 } });
  await seed('publicPricing/active', { versionCode: 'V1.1', modules: [] });
  await seed('publicLive/ev1', { events: [{ id: 'ev1', name: 'Ngày hội' }] });
  await seed('printing3dPublicCards/tok123', { name: 'Thẻ' });
  await seed('printing3dPublicCards/tok123/entries/x1', { minutes: 30 });
  await seed('workshopPublic/catalog', { items: [] });
  await seed('webJourneys/j1', { title: 'Đã đăng', published: true });
  await seed('webJourneys/j2', { title: 'Nháp', published: false });
  await seed('quotes/qt1', { total: 9_900_000 });

  guest = client('guest');
  anon = client('anon', { sub: 'anon-1', user_id: 'anon-1', firebase: { sign_in_provider: 'anonymous', identities: {} } });
  staff = client('staff', google('staff@ebus.vn'));
  staffUpper = client('staffUpper', google('Staff@EBUS.vn'));
  manager = client('manager', google('manager@ebus.vn'));
  admin = client('admin', google('admin@ebus.vn'));
  stranger = client('stranger', google('someone@gmail.com'));
  inactive = client('inactive', google('inactive@ebus.vn'));
  unverified = client('unverified', google('staff@ebus.vn', false));
});
after(async () => {
  for (const { app, db } of apps) { await terminate(db); await deleteApp(app); }
});

const allowed = (promise, label) => assert.doesNotReject(promise, label);
const denied = (promise, label) => assert.rejects(promise, err => err?.code === 'permission-denied', label);
const read = (db, path) => getDoc(doc(db, path));
const list = (db, path) => getDocs(collection(db, path));

test('guests and anonymous users cannot read or write internal data', async () => {
  for (const db of [guest, anon]) {
    await denied(read(db, 'employees/e1'), 'employees');
    await denied(list(db, 'employees'), 'list employees');
    await denied(read(db, 'quotations/q1'), 'quotations');
    await denied(read(db, 'userAccounts/u-staff'), 'userAccounts');
    await denied(read(db, 'pricingVersions/V1.1'), 'pricingVersions');
    await denied(read(db, 'staffAccess/staff@ebus.vn'), 'staffAccess');
    await denied(setDoc(doc(db, 'events/x'), { name: 'hack' }), 'write events');
    await denied(setDoc(doc(db, 'staffAccess/anon@x.vn'), { role: 'ADMIN' }), 'self-grant');
  }
});

test('Google accounts that are not staff, inactive or unverified get nothing internal', async () => {
  for (const db of [stranger, inactive, unverified]) {
    await denied(read(db, 'employees/e1'));
    await denied(setDoc(doc(db, 'events/x'), { name: 'x' }));
  }
  await denied(setDoc(doc(stranger, 'staffAccess/someone@gmail.com'), { accountId: 'x', role: 'STAFF', permissions: [], active: true }), 'self-register');
});

test('public pages still work without signing in', async () => {
  for (const db of [guest, anon]) {
    await allowed(read(db, 'publicPricing/active'));
    await allowed(read(db, 'publicLive/ev1'));
    await allowed(read(db, 'printing3dPublicCards/tok123'));
    await allowed(list(db, 'printing3dPublicCards/tok123/entries'));
    await allowed(read(db, 'workshopPublic/catalog'));
    await allowed(getDocs(query(collection(db, 'webJourneys'), where('published', '==', true))));
    await denied(read(db, 'webJourneys/j2'), 'draft journey');
    await denied(list(db, 'publicLive'), 'enumerate live links');
    await denied(list(db, 'printing3dPublicCards'), 'enumerate share tokens');
    await denied(setDoc(doc(db, 'publicLive/ev1'), { events: [] }), 'overwrite live');
  }
});

test('staff can work with internal data and read their own access entry', async () => {
  await allowed(read(staff, 'employees/e1'));
  await allowed(list(staff, 'events'));
  await allowed(setDoc(doc(staff, 'events/ev-staff'), { name: 'Sự kiện' }));
  await allowed(deleteDoc(doc(staff, 'events/ev-staff')));
  await allowed(read(staff, 'userAccounts/u-staff'));
  await allowed(read(staff, 'staffAccess/staff@ebus.vn'));
  await allowed(read(staffUpper, 'staffAccess/staff@ebus.vn'), 'email case does not matter');
  await allowed(read(staffUpper, 'employees/e1'), 'email case does not matter');
  await denied(read(staff, 'staffAccess/manager@ebus.vn'), 'other people access');
  await allowed(getDocs(query(collection(staff, 'webJourneys'))));
});

test('staff cannot read internal pricing cost, change accounts, or write server-only quotes', async () => {
  await denied(read(staff, 'pricingVersions/V1.1'));
  await denied(setDoc(doc(staff, 'publicPricing/active'), { versionCode: 'X' }));
  await denied(setDoc(doc(staff, 'userAccounts/u-staff'), { role: 'ADMIN' }));
  await denied(setDoc(doc(staff, 'staffAccess/staff@ebus.vn'), { accountId: 'u-staff', name: 'S', role: 'ADMIN', permissions: [], active: true, managedBy: 'elog' }));
  await denied(read(staff, 'quotes/qt1'));
  await denied(setDoc(doc(admin, 'quotes/qt2'), { total: 1 }), 'even admin: server only');
  await denied(setDoc(doc(staff, 'publicLive/ev1'), { events: [] }), 'needs EVENTS_EDIT');
  await allowed(setDoc(doc(manager, 'publicLive/ev1'), { events: [{ id: 'ev1', name: 'Ngày hội' }] }));
  await allowed(read(manager, 'pricingVersions/V1.1'), 'PRICING_VIEW');
  await denied(setDoc(doc(manager, 'pricingVersions/V1.1'), { status: 'PUBLISHED' }), 'no PRICING_EDIT');
});

test('ACCESS_MANAGE can grant staff access but cannot create or touch admins', async () => {
  const entry = (role, extra = {}) => ({ accountId: 'u-new', name: 'Mới', role, permissions: ['EVENTS_VIEW'], active: true, managedBy: 'elog', ...extra });
  await allowed(list(manager, 'staffAccess'));
  await allowed(setDoc(doc(manager, 'staffAccess/new@ebus.vn'), entry('STAFF')));
  await allowed(setDoc(doc(manager, 'userAccounts/u-new'), { name: 'Mới', role: 'STAFF' }));
  await denied(setDoc(doc(manager, 'staffAccess/new2@ebus.vn'), entry('ADMIN')), 'create admin');
  await denied(setDoc(doc(manager, 'staffAccess/admin@ebus.vn'), entry('STAFF', { accountId: 'u-admin' })), 'demote admin');
  await denied(deleteDoc(doc(manager, 'staffAccess/admin@ebus.vn')), 'delete admin');
  await denied(setDoc(doc(manager, 'staffAccess/New@ebus.vn'), entry('STAFF')), 'ids are lower-case');
  await denied(setDoc(doc(manager, 'staffAccess/x@ebus.vn'), entry('STAFF', { salary: 1 })), 'unknown fields');
  await denied(setDoc(doc(manager, 'staffAccess/y@ebus.vn'), entry('OWNER')), 'unknown role');
  await allowed(setDoc(doc(admin, 'staffAccess/boss@ebus.vn'), entry('ADMIN')));
  await allowed(deleteDoc(doc(manager, 'staffAccess/new@ebus.vn')));
  await allowed(read(admin, 'pricingVersions/V1.1'));
});

test('switching an account off removes access immediately', async () => {
  const temp = client('temp', google('temp@ebus.vn'));
  await seed('staffAccess/temp@ebus.vn', { accountId: 'u-temp', name: 'T', role: 'STAFF', permissions: [], active: true, managedBy: 'elog' });
  await allowed(read(temp, 'employees/e1'));
  await allowed(setDoc(doc(manager, 'staffAccess/temp@ebus.vn'), { accountId: 'u-temp', name: 'T', role: 'STAFF', permissions: [], active: false, managedBy: 'elog' }));
  await denied(read(temp, 'employees/e1'));
});
