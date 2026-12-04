import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['services/reportService.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { buildReport, getEventStudentCount } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
const event = (patch = {}) => ({ id: 'event', name: 'School visit', client: 'School', location: 'Son La', organizationVenue: 'EBUS', startDate: '2026-12-01', endDate: '2026-12-01', status: 'COMPLETED', items: [], ...patch });
const sale = (patch = {}) => ({ id: 'sale', date: '2026-12-01', eventId: 'event', type: 'SALE', status: 'FINALIZED', items: [{ price: 100000, quantity: 5, soldQuantity: 2, discount: 10000 }], orderDiscount: 10000, ...patch });
const state = (patch = {}) => ({ events: [], inventory: [], employees: [], quotations: [], saleOrders: [], ...patch });
const report = (data, venue = 'ALL') => buildReport(data, '2026-12', '2026-12', venue);

test('all revenue sources reconcile, unfinished sales and stock returns do not inflate revenue', () => {
  const data = state({ events: [event({ quotationId: 'quote', saleOrderIds: ['sale'], otherRevenues: [{ id: 'ticket', description: 'Bus tickets', amount: 250000 }], expenses: [{ id: 'fuel', category: 'FUEL', amount: 50000 }] })],
    quotations: [{ id: 'quote', date: '2026-12-01', totalAmount: 1000000, status: 'ACCEPTED' }],
    saleOrders: [sale(), sale({ id: 'draft', status: 'DRAFT' }), sale({ id: 'return', type: 'RETURN' })] });
  const actual = report(data);
  assert.equal(actual.saleRevenue, 170000);
  assert.equal(actual.otherRevenue, 250000);
  assert.equal(actual.recognizedRevenue, 1420000);
  assert.equal(actual.eventRevenueById.get('event'), 1420000);
  assert.equal(actual.expenseTotal, 50000);
  assert.equal(actual.acceptedQuotationRevenue, 0);
  data.events[0] = { ...data.events[0], otherRevenues: [{ id: 'ticket', description: 'Updated', amount: 400000 }] };
  assert.equal(report(data).recognizedRevenue, 1570000);
});

test('operation student count supersedes the initial estimate, including explicit zero', () => {
  assert.equal(getEventStudentCount(event({ studentCount: 100, houseOperation: { studentCount: 145 } })), 145);
  assert.equal(getEventStudentCount(event({ studentCount: 100, houseOperation: { studentCount: 0 } })), 0);
  assert.equal(getEventStudentCount(event({ studentCount: 100 })), 100);
  assert.equal(getEventStudentCount(event({ eventProfile: { attendanceMax: 200 } })), 200);
  assert.equal(getEventStudentCount(event()), 0);
  assert.equal(report(state({ events: [event({ studentCount: 100, houseOperation: { studentCount: 145 } })] })).studentTotal, 145);
});

test('EH/EBUS filter follows sale ownership even when the event occurred in a different month', () => {
  const data = state({ events: [event({ startDate: '2026-11-01', endDate: '2026-11-01' }), event({ id: 'eh', organizationVenue: 'EH', otherRevenues: [{ amount: 50000 }] })], saleOrders: [sale(), sale({ id: 'unlinked', eventId: undefined })] });
  assert.equal(report(data, 'EBUS').saleRevenue, 170000);
  assert.equal(report(data, 'EBUS').otherRevenue, 0);
  assert.equal(report(data, 'EH').recognizedRevenue, 50000);
  assert.equal(report(data).saleRevenue, 340000);
});

test('shared quotations and dual sale links count once; range and venue exclude unrelated extra revenue', () => {
  const data = state({ events: [event({ quotationId: 'q', saleOrderIds: ['sale'] }), event({ id: 'second', quotationId: 'q' }), event({ id: 'old', startDate: '2026-11-01', endDate: '2026-11-01', otherRevenues: [{ amount: 900000 }] })], quotations: [{ id: 'q', totalAmount: 1000000 }], saleOrders: [sale()] });
  const actual = report(data);
  assert.equal(actual.recognizedRevenue, 1170000);
  assert.equal([...actual.eventRevenueById.values()].reduce((a, b) => a + b, 0), 1170000);
});

test('split hourly assignments use event daily compensation and advances are not another expense', () => {
  const staff = ['MORNING', 'AFTERNOON'].map(session => ({ employeeId: 'person', unit: 'HOUR', shiftDate: '2026-12-01', quantity: 4, rate: 30000, salary: 130000, sessions: [session] }));
  const actual = report(state({ events: [event({ staff, advancePaidConfirmed: true, advancePaidAmount: 200000 })], payrollAdjustments: [{ employeeId: 'person', month: '2026-12', bonusAmount: 20000, penaltyAmount: 10000 }] }));
  assert.equal(actual.staffCostByEvent.get('event'), 310000);
  assert.equal(actual.staffCost, 320000);
  assert.equal(actual.confirmedAdvance, 200000);
  assert.equal(actual.expenseTotal, 0);
});
