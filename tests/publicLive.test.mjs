import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['services/publicLive.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const L = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

const event = (id, over = {}) => ({
  id, name: `Sự kiện ${id}`, client: 'Trường A', location: 'Hà Nội', startDate: '2026-12-20', endDate: '2026-12-20', status: 'UPCOMING',
  organizationVenue: 'EH', items: [{ itemId: 'inv-1', quantity: 2, returnedQuantity: 1, done: true }],
  expenses: [{ id: 'x', amount: 5_000_000 }], otherRevenues: [{ amount: 1 }], advanceRequests: [{ amount: 2 }], advancePaidAmount: 3_000_000,
  staff: [{ employeeId: 'emp-1', salary: 500_000 }], quotationId: 'q1', saleOrderIds: ['s1'],
  eventProfile: { code: 'EV1', eventType: 'WORKSHOP', generalGoal: 'Khám phá', schoolContact: { name: 'Cô B', phone: '0901234567' }, saleRevenueTarget: 9_000_000, einsteinPic: 'Anh C' },
  houseOperation: { stations: [{ id: 'st1', packageId: 'pkg-edu', leadEmployeeId: 'emp-1' }], live: { actualArrivalTime: '08:00' } },
  ...over
});
const state = {
  events: [event('ev1'), event('ev2'), event('ev3', { startDate: '2026-12-21', endDate: '2026-12-21' }), event('bus', { organizationVenue: 'EBUS' })],
  inventory: [
    { id: 'inv-1', name: 'Kính hiển vi', category: 'Thiết bị', availableQuantity: 4, totalQuantity: 5, rentalPrice: 200_000, purchaseLink: 'https://shop', location: 'Kho' },
    { id: 'inv-2', name: 'Robot', category: 'Thiết bị', availableQuantity: 1, totalQuantity: 1, rentalPrice: 300_000 },
    { id: 'inv-9', name: 'Không dùng', availableQuantity: 1, rentalPrice: 1 }
  ],
  employees: [{ id: 'emp-1', name: 'Anh D', role: 'Leader', phone: '0987654321', baseRate: 300_000 }, { id: 'emp-2', name: 'Chị E', role: 'CTV', phone: '0911' }],
  packages: [
    { id: 'pkg-edu', name: 'Khoa học', description: 'Trạm', packageType: 'EDUCATION', items: [{ itemId: 'inv-2', quantity: 1 }], packagePrice: 1_500_000 },
    { id: 'pkg-sale', name: 'Bán hàng', description: '', packageType: 'SALE', items: [{ itemId: 'inv-9', quantity: 1 }], packagePrice: 50_000 }
  ],
  ehRooms: ['Phòng 1']
};
const activities = [{ id: 'act-1', name: 'Hoạt động', themes: [] }, { id: 'act-2', name: 'Khác', themes: [] }];

test('the LIVE copy carries no money, contacts, phones or internal links', () => {
  const snap = L.buildPublicLiveSnapshot(state, 'ev1', activities);
  const json = JSON.stringify(snap);
  for (const secret of ['5000000', '3000000', '9000000', '500000', '200000', '300000', '1500000', '0901234567', '0987654321', 'Cô B', 'https://shop',
    'quotationId', 'saleOrderIds', 'expenses', 'advance', 'salary', 'rentalPrice', 'packagePrice":1', 'schoolContact', 'einsteinPic', 'baseRate', 'phone']) {
    assert.equal(json.includes(secret), false, secret);
  }
  assert.deepEqual(snap.events[0].items, [{ itemId: 'inv-1', quantity: 2, returnedQuantity: 0 }]);
  assert.equal(snap.events[0].eventProfile.generalGoal, 'Khám phá');
  assert.equal(snap.events[0].houseOperation.live.actualArrivalTime, '08:00');
});

test('EH events on the same day travel together; other days and EBUS trips do not', () => {
  assert.deepEqual(L.buildPublicLiveSnapshot(state, 'ev1', activities).events.map(e => e.id), ['ev1', 'ev2']);
  assert.deepEqual(L.buildPublicLiveSnapshot(state, 'bus', activities).events.map(e => e.id), ['bus']);
  assert.equal(L.buildPublicLiveSnapshot(state, 'missing', activities), null);
});

test('only referenced inventory, staff and content are included', () => {
  const snap = L.buildPublicLiveSnapshot({ ...state, events: state.events.map(e => e.id === 'ev1' ? event('ev1', { houseOperation: { stations: [{ activityId: 'act-1', leadEmployeeId: 'emp-1' }] } }) : e) }, 'ev1', activities);
  assert.deepEqual(snap.inventory.map(i => i.id).sort(), ['inv-1', 'inv-2']);
  assert.deepEqual(snap.employees, [{ id: 'emp-1', name: 'Anh D', role: 'Leader' }]);
  assert.deepEqual(snap.packages.map(p => p.id), ['pkg-edu']);
  assert.deepEqual(snap.educationActivities.map(a => a.id), ['act-1']);
});

test('encode/decode round-trips and rejects foreign payloads', () => {
  const snap = L.buildPublicLiveSnapshot(state, 'ev1', activities);
  assert.deepEqual(L.decodePublicLive(L.encodePublicLive(snap)), JSON.parse(JSON.stringify(snap)));
  assert.equal(L.decodePublicLive('{"schemaVersion":99,"events":[]}'), null);
  assert.equal(L.decodePublicLive('not json'), null);
  assert.equal(L.decodePublicLive(undefined), null);
});

test('publishing window: from 2 days ago to 30 days ahead, cancelled events skipped', () => {
  const evs = [
    event('past', { startDate: '2026-12-08', endDate: '2026-12-08' }),
    event('recent', { startDate: '2026-12-09', endDate: '2026-12-09' }),
    event('soon', { startDate: '2027-01-10', endDate: '2027-01-10' }),
    event('far', { startDate: '2027-01-11', endDate: '2027-01-11' }),
    event('prog', { startDate: '2027-02-01', endDate: '2027-02-01', contentPrograms: [{ id: 'p', date: '2026-12-15' }] }),
    event('off', { status: 'CANCELLED' })
  ];
  assert.deepEqual(L.eventsToPublish(evs, '2026-12-11').map(e => e.id), ['recent', 'soon', 'prog']);
});
