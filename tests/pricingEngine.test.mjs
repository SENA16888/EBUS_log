// Pricing Master V1.1 acceptance tests (spec sections 10 and 10.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function source(path) {
  const result = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const E = await source('services/pricingEngine/index.ts');
const V = E.VERSION_V11;
const TODAY = '2026-12-11';
const run = (request, version = V) => E.quote(request, version, { today: TODAY });
const withParams = patch => ({ ...V, params: { ...V.params, ...patch } });

const FIVE = ['KS-001', 'KS-003', 'KS-004', 'KS-028', 'KS-009'];
const mods = codes => codes.map(ksCode => ({ ksCode, instances: 1 }));
const base = over => ({
  students: 60, ageMin: 7, ageMax: 10, eventDate: '2027-01-15', activityMinutes: 180,
  participationMode: 'ROTATION', travel: { mode: 'LOCAL' }, modules: mods(['KS-001', 'KS-003', 'KS-004', 'KS-028']),
  venueConfirmed: true, ...over
});
const line = (r, type) => r.lines.filter(l => l.lineType === type);
const sum = (r, type) => line(r, type).reduce((s, l) => s + l.total, 0);
const keys = r => r.issues.map(i => i.key);

// ── Scenario fixtures G01–G08 (spec 10) ──

test('G01 / P02: 60 HS, 4 trạm → 9.900.000 with 200k minimum adjustment, module prices untouched', () => {
  const r = run(base({ activityMinutes: 90, externals: [{ code: 'STAFF_TRANSPORT', label: 'Di chuyển nhân sự', price: 300_000, cost: 200_000 }] }));
  assert.equal(r.subtotal, 9_700_000);
  assert.equal(r.total, 9_900_000);
  assert.equal(sum(r, 'MIN_ADJUSTMENT'), 200_000);
  assert.deepEqual(line(r, 'STATION').map(l => l.unitPrice), [1_000_000, 900_000, 800_000, 1_200_000]);
  assert.equal(r.internal.fullCost, 6_350_521);
  assert.equal(Math.round(r.internal.marginBps / 10), 359);
  assert.equal(r.schedule.groupSize, 15);
  assert.equal(r.schedule.rotationMinutesPerWave, 86);
  assert.equal(r.status, 'ESTIMATE_READY');
});

test('G02 / P04 / C01: 100 HS, 5 trạm + show → 14.000.000 but BLOCKED (20/nhóm > 15)', () => {
  const r = run(base({ students: 100, modules: mods(FIVE), show: { performances: 1 },
    externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 500_000, cost: 350_000 }] }));
  assert.equal(r.total, 14_000_000);
  assert.equal(r.internal.fullCost, 7_866_146);
  assert.equal(r.status, 'BLOCKED');
  assert.ok(keys(r).includes('CAPACITY_GROUP_SIZE'));
  assert.equal(r.schedule.groupSize, 20);
});

test('G03 / P03: 75 HS → 14.000.000, 5 nhóm × 15, 108 phút xoay + 30 phút show', () => {
  const r = run(base({ students: 75, modules: mods(FIVE), show: { performances: 1 },
    externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 500_000, cost: 350_000 }] }));
  assert.equal(r.total, 14_000_000);
  assert.equal(r.internal.fullCost, 7_866_146);
  assert.equal(r.schedule.groupsPerWave, 5);
  assert.equal(r.schedule.groupSize, 15);
  assert.equal(r.schedule.rotationMinutesPerWave, 108);
  assert.equal(r.schedule.totalProgramMinutes, 138);
  assert.equal(r.status, 'ESTIMATE_READY');
  assert.equal(r.deposit, 7_000_000);
  assert.equal(r.pricePerStudent, 186_667);
});

test('G04 / P05: 300 HS, 2 đợt, 6 trạm, 2 show → 21.400.000, BLOCKED 25/nhóm, cost without double counting', () => {
  const r = run(base({ students: 300, waves: 2, activityMinutes: 360, paidStaffHours: 8, ctvSource: 'EH',
    modules: mods([...FIVE, 'KS-008']), show: { performances: 2 },
    externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 800_000, cost: 550_000 }] }));
  assert.equal(r.subtotal, 21_340_000);
  assert.equal(r.total, 21_400_000);
  assert.equal(sum(r, 'EXTRA_WAVE'), 2_640_000);
  assert.equal(sum(r, 'SHOW'), 5_800_000);
  assert.equal(r.internal.fullCost, 10_434_896);
  assert.equal(r.schedule.groupSize, 25);
  assert.equal(r.status, 'BLOCKED');
});

test('G05: custom 5 trạm (+1.020.000) and R&D cost → 15.100.000 with 80k rounding, REVIEW', () => {
  const r = run(base({ students: 75, modules: FIVE.map(ksCode => ({ ksCode, instances: 1, custom: true })), show: { performances: 1 },
    customRdCost: 600_000, externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 500_000, cost: 350_000 }] }));
  assert.equal(sum(r, 'CUSTOM'), 1_020_000);
  assert.equal(r.subtotal, 15_020_000);
  assert.equal(sum(r, 'ROUNDING'), 80_000);
  assert.equal(r.total, 15_100_000);
  assert.equal(r.internal.fullCost, 8_466_146);
  assert.equal(r.status, 'REVIEW_REQUIRED');
  assert.ok(keys(r).includes('CUSTOM_REVIEW'));
});

const provinceTravel = { mode: 'PROVINCE', vehicleDays: 2, driverDays: 2, roundTripKm: 400, tollsAndParking: 400_000,
  rooms: [{ count: 2, nights: 1 }], mealPersonDays: 8, staffTransport: 800_000 };

test('G06 / P06: tỉnh 2 ngày → phí khởi hành 20.400.000, tổng 29.900.000, không có LAUNCH_LOCAL', () => {
  const r = run(base({ students: 90, modules: mods([...FIVE, 'KS-008']), show: { performances: 1 }, travel: provinceTravel }));
  assert.equal(line(r, 'LAUNCH_LOCAL').length, 0);
  assert.equal(sum(r, 'LAUNCH_PROVINCE'), 20_400_000);
  assert.equal(r.total, 29_900_000);
  assert.equal(r.internal.fullCost, 17_585_729);
  const trip = r.internal.costItems.find(c => c.key === 'TRIP');
  assert.equal(Math.round(trip.milli / 1000), 14_221_667);
  assert.equal(r.status, 'REVIEW_REQUIRED');
});

test('G07 / C11: FAIR 150 lượt, 5 trạm → 11.100.000, no full-coverage promise', () => {
  const r = run(base({ students: 150, participationMode: 'FREE_FLOW', modules: mods(FIVE),
    externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 500_000, cost: 350_000 }] }));
  assert.equal(r.total, 11_100_000);
  assert.equal(r.internal.fullCost, 6_896_771);
  assert.ok(!keys(r).includes('CAPACITY_GROUP_SIZE'));
  assert.ok(keys(r).includes('FAIR_NO_FULL_COVERAGE'));
  assert.equal(r.status, 'ESTIMATE_READY');
});

test('G08: 60 HS with 3D Lab and 60 quà 3D → 10.700.000, REVIEW for gift', () => {
  const r = run(base({ modules: mods(['KS-001', 'KS-003', 'KS-004', 'KS-011']), addons: { gift3dStudents: 60 },
    externals: [{ code: 'STAFF_TRANSPORT', label: 'Phụ phí', price: 300_000, cost: 200_000 }] }));
  assert.equal(sum(r, 'GIFT_3D'), 600_000);
  assert.equal(r.total, 10_700_000);
  assert.equal(r.internal.fullCost, 6_923_646);
  assert.ok(keys(r).includes('GIFT_3D_REVIEW'));
  assert.equal(r.status, 'REVIEW_REQUIRED');
});

// ── Acceptance tests P01–P14 (spec 10.1) ──

test('P01: LAUNCH_LOCAL is 5.500.000 and does not move when KPI days change', () => {
  const a = run(base());
  const b = run(base(), withParams({ target_revenue_vehicle_days: 12 }));
  assert.equal(sum(a, 'LAUNCH_LOCAL'), 5_500_000);
  assert.equal(sum(b, 'LAUNCH_LOCAL'), 5_500_000);
  assert.ok(b.internal.fullCost < a.internal.fullCost);
});

test('P07 / P08: floor uses margin on revenue, rejects margin + commission ≥ 100%', () => {
  assert.equal(E.orderFloor(7_000_000_000, V.params, 0), 10_000_000);
  assert.equal(E.orderFloor(7_000_000_000, V.params, 1000), 11_700_000);
  assert.throws(() => E.orderFloor(7_000_000_000, V.params, 7000), /biên/);
});

test('P09: external without supplier quote → REVIEW, no zero-priced line', () => {
  const r = run(base({ externals: [{ code: 'TRUCK', label: 'Xe tải' }] }));
  assert.equal(line(r, 'EXTERNAL').length, 0);
  assert.ok(keys(r).includes('EXTERNAL_UNPRICED'));
  assert.equal(r.status, 'REVIEW_REQUIRED');
});

test('P10: subtotal 9,7m, min 9,9m, floor 10,5m → 10.500.000 (200k + 600k, not 10,7m), REVIEW until floor fee is approved', () => {
  const t = E.applyMinimumAndFloor(9_700_000, 10_500_000, V.params);
  assert.equal(t.total, 10_500_000);
  assert.equal(t.minAdjustment, 200_000);
  assert.equal(t.floorAdjustment, 600_000);
  const r = run(base({ externals: [{ code: 'X', label: 'Chi phí lớn', price: 300_000, cost: 1_000_000 }],
    customRdCost: 600_000 }));
  // cost ≈ 4.680.833 + 1.469.688 + 1.000.000 + 600.000 = 7.750.521 → floor 11.100.000 > 9.900.000
  assert.equal(r.internal.floor, 11_100_000);
  assert.equal(r.total, 11_100_000);
  assert.equal(sum(r, 'MIN_ADJUSTMENT'), 9_900_000 - r.subtotal);
  assert.equal(sum(r, 'FLOOR_ADJUSTMENT'), 1_200_000);
  assert.ok(keys(r).includes('FLOOR_ADJUSTMENT_REVIEW'));
});

test('P11: 1 trạm chạy 5 vòng is billed as one station day', () => {
  const r = run(base({ students: 15, modules: mods(['KS-001']) }));
  assert.equal(line(r, 'STATION').length, 1);
  assert.equal(line(r, 'STATION')[0].quantity, 1);
  assert.equal(sum(r, 'STATION'), 1_000_000);
});

test('P12: CTV cost 4h/5h/8h EH/8h local = 130k/160k/310k/260k', () => {
  assert.equal(E.ctvCost(4, 'EH', V.params), 130_000);
  assert.equal(E.ctvCost(5, 'EH', V.params), 160_000);
  assert.equal(E.ctvCost(8, 'EH', V.params), 310_000);
  assert.equal(E.ctvCost(8, 'LOCAL', V.params), 260_000);
  assert.equal(E.ctvCost(3, 'EH', V.params), 90_000);
});

test('P13: shared trip allocation sums to the trip cost; later-school discount capped at 30% of launch', () => {
  const parts = E.allocateSharedCost(14_221_667, [3, 2, 2]);
  assert.equal(parts.reduce((a, b) => a + b, 0), 14_221_667);
  const r = run(base({ students: 90, modules: mods([...FIVE, 'KS-008']), show: { performances: 1 },
    travel: { ...provinceTravel, sharedTripDiscountBps: 5000 } }));
  assert.equal(sum(r, 'DISCOUNT'), -6_120_000);
  assert.ok(keys(r).includes('SHARED_TRIP_REVIEW'));
});

test('P14: 2 show cùng ngày → 5.800.000; materials ×2, staff and asset once', () => {
  const one = run(base({ students: 60, show: { performances: 1 } }));
  const two = run(base({ students: 60, show: { performances: 2 } }));
  assert.equal(sum(two, 'SHOW'), 5_800_000);
  assert.equal(two.internal.fullCost - one.internal.fullCost, 500_000);
});

// ── Capacity, safety and catalog rules available in 1A ──

test('C02: AR + Alpha + Jimu + UKit need 11 tablets > 10 → BLOCK', () => {
  const r = run(base({ students: 32, ageMin: 7, modules: mods(['KS-018', 'KS-022', 'KS-023', 'KS-024']) }));
  assert.ok(keys(r).includes('TABLET_POOL_EXCEEDED'));
  assert.equal(r.status, 'BLOCKED');
});

test('C04: VR for 8-year-olds is BLOCKED; 10–12 needs review', () => {
  assert.ok(keys(run(base({ ageMin: 8, modules: mods(['KS-014']), students: 10 }))).includes('AGE_BELOW_MINIMUM'));
  assert.equal(run(base({ ageMin: 8, modules: mods(['KS-014']), students: 10 })).status, 'BLOCKED');
  assert.ok(keys(run(base({ ageMin: 10, ageMax: 12, modules: mods(['KS-014']), students: 10 }))).includes('VR_SUPERVISION_REVIEW'));
});

test('C05: rented VR above 4 pairs total → BLOCK; within limit → REVIEW with surcharge', () => {
  const ok = run(base({ ageMin: 13, ageMax: 15, students: 10, modules: mods(['KS-014']), addons: { rentedVrPairs: 2 } }));
  assert.equal(sum(ok, 'RENTED_VR'), 2_200_000);
  assert.ok(keys(ok).includes('VR_RENTAL_REVIEW'));
  const tooMany = run(base({ ageMin: 13, ageMax: 15, students: 10, modules: mods(['KS-014']), addons: { rentedVrPairs: 4 } }));
  assert.ok(keys(tooMany).includes('VR_PAIRS_EXCEEDED'));
});

test('C06: second Wood City copy is not auto-confirmed', () => {
  const r = run(base({ students: 30, modules: [{ ksCode: 'KS-009', instances: 2 }] }));
  assert.ok(keys(r).includes('INSTANCES_UNVERIFIED'));
  assert.notEqual(r.status, 'ESTIMATE_READY');
});

test('C07: workshop 31 HS, 45-minute SKU → 4 CTV, 16 tables, 31 chairs, 1,8tr, kit 31 charged, 35 prepared, REVIEW', () => {
  const r = run(base({ students: 31, modules: [], workshop: { skuCode: 'DV-SP-006', students: 31 } }));
  assert.equal(sum(r, 'WORKSHOP_SERVICE'), 1_800_000);
  assert.equal(sum(r, 'WORKSHOP_KIT'), 31 * 20_000);
  assert.deepEqual(r.workshop, { clusters: 1, ctv: 4, tables: 16, chairs: 31, kitsCharged: 31, kitsPrepared: 35 });
  assert.equal(r.status, 'REVIEW_REQUIRED');
});

test('C08: workshop 41 HS splits into clusters of ≤ 40 and goes to review', () => {
  const r = run(base({ students: 41, modules: [], workshop: { skuCode: 'DV-SP-001', students: 41 } }));
  assert.equal(r.workshop.clusters, 2);
  assert.ok(r.workshop.ctv <= 8);
  assert.ok(keys(r).includes('WORKSHOP_MULTI_CLUSTER'));
});

test('C09: bus cabin is included in launch, never a priced station', () => {
  const r = run(base({ modules: mods(['KS-001', 'KS-007']) }));
  assert.equal(r.lines.some(l => l.code === 'KS-007'), false);
  assert.ok(keys(r).includes('VEHICLE_CONFIG_INCLUDED'));
});

test('C10: show for 350 → REVIEW; above 500 → BLOCK', () => {
  assert.ok(keys(run(base({ students: 350, participationMode: 'FREE_FLOW', show: { performances: 1 } }))).includes('SHOW_AUDIENCE_REVIEW'));
  assert.ok(keys(run(base({ students: 600, participationMode: 'FREE_FLOW', show: { performances: 1 } }))).includes('SHOW_AUDIENCE_TOO_LARGE'));
});

test('S01: disabled and retired modules cannot be booked', () => {
  assert.equal(run(base({ modules: mods(['KS-019']) })).status, 'BLOCKED');
  assert.throws(() => run(base({ modules: mods(['KS-025']) })), /KS-025/);
});

test('venue not confirmed → REVIEW with an actionable public message', () => {
  const r = run(base({ venueConfirmed: undefined }));
  const issue = r.issues.find(i => i.key === 'VENUE_PENDING');
  assert.equal(issue.severity, 'REVIEW');
  assert.match(issue.messagePublic, /bàn ghế/);
});

test('local trip over 40 km adds an extra-km line priced on cost + margin', () => {
  const r = run(base({ travel: { mode: 'LOCAL', roundTripKm: 100 } }));
  // 60 km × 3.000đ = 180.000đ cost → 180.000 / 0,7 → 300.000đ after rounding to 100k
  assert.equal(sum(r, 'LOCAL_EXTRA_KM'), 300_000);
});

// ── Input validation ──

test('invalid input is rejected with readable reasons', () => {
  const bad = [
    base({ students: 0 }), base({ students: -5 }), base({ students: 12.5 }), base({ ageMin: 12, ageMax: 8 }),
    base({ eventDate: '2026-12-01' }), base({ eventDate: '15/01/2027' }), base({ activityMinutes: 0 }),
    base({ waves: 0 }), base({ modules: [{ ksCode: 'KS-001', instances: 0 }] }), base({ students: 100_000 })
  ];
  for (const request of bad) assert.throws(() => run(request), E.QuoteInputError);
  assert.throws(() => run(null), E.QuoteInputError);
});

// ── Public DTO ──

test('public quote hides cost, margin, floor and internal messages', () => {
  const r = run(base({ externals: [{ code: 'STAFF_TRANSPORT', label: 'Di chuyển nhân sự', price: 300_000, cost: 200_000 }] }));
  const dto = E.toPublicQuote(r);
  const json = JSON.stringify(dto);
  for (const word of ['internal', 'cost', 'Cost', 'margin', 'floor', 'messageInternal', 'commission']) assert.equal(json.includes(word), false, word);
  assert.equal(dto.totalBeforeVat, 9_900_000);
  assert.equal(dto.taxIncluded, false);
  assert.equal(dto.priceVersion, 'V1.1');
});
