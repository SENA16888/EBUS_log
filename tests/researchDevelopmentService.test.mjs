import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Bundle only pure application logic; no Firebase connection or production writes.
async function loadSource(path) {
  const result = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}
const rd = await loadSource('services/researchDevelopmentService.ts');
const access = await loadSource('services/accessControl.ts');
const createdAt = '2026-11-01T00:00:00.000Z';
const now = new Date('2026-11-03T03:00:00.000Z');
const editor = { id: 'editor', name: 'Quản lý', phone: '090-PRIVATE', role: 'MANAGER', permissions: ['RND_VIEW', 'RND_EDIT'], isActive: true };
const approver = { ...editor, id: 'approver', permissions: [...editor.permissions, 'RND_APPROVE', 'RND_ARCHIVE'] };
const admin = { ...editor, role: 'ADMIN', permissions: [] };
const employee = { id: 'employee', name: 'Người phụ trách', role: 'Quản lý', phone: '091-PRIVATE', email: 'PRIVATE@internal.example' };
const goal = (overrides = {}) => ({ id: 'goal', createdAt, title: 'Kết quả tháng', periodType: 'MONTH', periodKey: '2026-11', expectedResult: 'Có bản mẫu thử', status: 'ACTIVE', ...overrides });
const project = (overrides = {}) => ({ id: 'project', createdAt, title: 'Chương trình mới', lane: 'EH_EXPERIENCE', tags: [], goalIds: ['goal'], ownerEmployeeId: 'employee', expectedOutput: 'Kịch bản thực nghiệm', acceptanceCriteria: '', workStatus: 'IN_PROGRESS', productStage: 'PROTOTYPE', dueDate: '2026-11-08', readinessChecklist: [], links: [], ...overrides });
const task = (overrides = {}) => ({ id: 'task', createdAt, projectId: 'project', title: 'Soạn kịch bản', ownerEmployeeId: 'employee', collaboratorIds: [], dueAt: '2026-11-04', status: 'TODO', expectedOutput: 'Bản thảo v1', evidenceLinks: [], ...overrides });
const state = (overrides = {}) => ({ employees: [employee], rdGoals: [goal()], rdProjects: [project()], rdTasks: [], rdUpdates: [], ...overrides });
const validate = (kind, record, snapshot = state(), user = editor) => rd.validateRDMutation({ kind, record }, snapshot, user);

test('Firestore null optionals stay missing after load and save while zero stays zero', () => {
  const loaded = state({ rdGoals: [goal({ targetValue: null })], rdProjects: [project({ plannedBudgetVnd: null, actualCostVnd: 0, estimatedHours: null })] });
  const normalized = rd.normalizeRDState(loaded);
  assert.equal(normalized.rdGoals[0].targetValue, undefined);
  assert.equal(normalized.rdProjects[0].plannedBudgetVnd, undefined);
  assert.equal(normalized.rdProjects[0].actualCostVnd, 0);
  const afterSave = rd.applyRDMutation(loaded, { kind: 'project', record: loaded.rdProjects[0] });
  assert.equal(afterSave.rdProjects[0].estimatedHours, undefined);
  assert.equal(rd.getRDSummary(loaded).missingBudgetCount, 1);
  assert.doesNotThrow(() => rd.buildRDReport(loaded));
  assert.match(rd.buildRDReport(loaded), /trần chi dự kiến: Chưa nhập/);
});

test('old snapshots normalize empty arrays and retain stable identity, timestamps and sync version', () => {
  assert.deepEqual(rd.normalizeRDState({}), { rdGoals: [], rdProjects: [], rdTasks: [], rdUpdates: [] });
  const original = project({ version: 7, tags: undefined, links: undefined });
  const normalized = rd.normalizeRDState({ rdProjects: [original] });
  assert.equal(normalized.rdProjects[0].id, original.id);
  assert.equal(normalized.rdProjects[0].createdAt, createdAt);
  assert.equal(normalized.rdProjects[0].version, 7);
  assert.deepEqual(normalized.rdProjects[0].links, []);
  assert.equal(original.links, undefined);
});

test('R&D permissions are deliberate, without widening manager defaults or legacy migrations', () => {
  assert.equal(access.getDefaultPermissionsForRole('MANAGER').some(value => value.startsWith('RND_')), false);
  assert.equal(access.normalizePermissionsForRole('MANAGER', [], 0).some(value => value.startsWith('RND_')), false);
  assert.equal(access.normalizePermissionsForRole('STAFF', [], 0).some(value => value.startsWith('RND_')), false);
  assert.ok(access.normalizePermissionsForRole('MANAGER', ['RND_EDIT'], access.ACCESS_PERMISSION_VERSION).includes('RND_VIEW'));
  for (const permission of ['RND_VIEW', 'RND_EDIT', 'RND_APPROVE', 'RND_ARCHIVE']) assert.ok(access.getDefaultPermissionsForRole('ADMIN').includes(permission));
});

test('mutation handler refuses absent, inactive, view-only and non-granted accounts', () => {
  for (const user of [null, undefined, { ...editor, isActive: false }, { ...editor, permissions: ['RND_VIEW'] }, { ...editor, permissions: [] }]) {
    assert.ok(rd.validateRDMutation({ kind: 'project', record: project() }, state(), user).length > 0);
  }
  assert.deepEqual(validate('project', project()), []);
  assert.deepEqual(validate('project', project(), state(), admin), []);
});

test('local stale drafts, deleted records and creation-time rewrites are refused', () => {
  const current = project({ version: 4 });
  assert.match(validate('project', project({ version: 3 }), state({ rdProjects: [current] })).join(' '), /đã thay đổi/);
  assert.match(validate('project', current, state({ rdProjects: [] })).join(' '), /đã bị xóa/);
  assert.match(validate('project', { ...current, createdAt: '2026-11-02T00:00:00Z' }, state({ rdProjects: [current] })).join(' '), /thời điểm tạo/);
  assert.deepEqual(validate('project', { ...current, title: 'Chỉnh sửa hợp lệ' }, state({ rdProjects: [current] })), []);
});

test('finishing all work does not promote a product; phase 1 blocks readiness advancement even for admin', () => {
  const complete = task({ status: 'DONE', submissionNote: 'Có mẫu', acceptedByUserId: 'approver', acceptedAt: createdAt });
  const finished = project({ workStatus: 'FINISHED' });
  const next = rd.applyRDMutation(state({ rdTasks: [complete] }), { kind: 'project', record: finished });
  assert.equal(next.rdProjects[0].productStage, 'PROTOTYPE');
  assert.deepEqual(validate('project', finished), []);
  for (const productStage of ['READY', 'VALIDATED']) assert.match(validate('project', project({ productStage }), state(), admin).join(' '), /đợt 2/);
  assert.match(validate('project', project({ readinessChecklist: [{ key: 'trial', status: 'ENOUGH' }] }), state(), admin).join(' '), /đợt 2/);
});

test('handover needs an actual result and acceptance is distinct, attributed and permission-checked', () => {
  assert.match(validate('task', task({ status: 'IN_REVIEW' })).join(' '), /Bàn giao/);
  assert.deepEqual(validate('task', task({ status: 'IN_REVIEW', submissionNote: 'Bản mẫu đã hoàn tất' })), []);
  const accepted = task({ status: 'DONE', submissionNote: 'Đã chạy thử', acceptedByUserId: 'approver', acceptedAt: createdAt });
  assert.match(validate('task', accepted).join(' '), /quyền nghiệm thu/);
  assert.deepEqual(validate('task', accepted, state(), approver), []);
  assert.match(validate('task', { ...accepted, acceptedByUserId: 'someone-else' }, state(), approver).join(' '), /tài khoản đang thao tác/);
  assert.match(validate('task', { ...accepted, status: 'TODO' }, state({ rdTasks: [accepted] }), approver).join(' '), /không được giữ/);
});

test('waiting work cannot lose its named follow-up owner or next check date', () => {
  assert.match(validate('task', task({ waitingForResponse: true })).join(' '), /người theo dõi/);
  assert.deepEqual(validate('task', task({ waitingForResponse: true, followUpOwnerEmployeeId: 'employee', followUpAt: '2026-11-03', blocker: 'Chờ duyệt bản thảo', status: 'BLOCKED' })), []);
  assert.match(validate('project', project({ workStatus: 'WAITING' })).join(' '), /ngày kiểm tra lại/);
  const summary = rd.getRDSummary(state({ rdTasks: [task({ waitingForResponse: true, followUpAt: '2026-11-03' })] }), {}, now);
  assert.equal(summary.followUpTasks.length, 1);
});

test('Vietnam midnight, date-only end of day and seven-day deadlines are independent of host timezone', () => {
  assert.equal(rd.rdToday(new Date('2026-11-02T17:00:00Z')), '2026-11-03');
  assert.equal(rd.getRDDueStatus('2026-11-03', new Date('2026-11-03T16:59:59.999Z')), 'DUE_SOON');
  assert.equal(rd.getRDDueStatus('2026-11-03', new Date('2026-11-03T17:00:00Z')), 'OVERDUE');
  assert.equal(rd.getRDDueStatus('2026-11-10T10:00:00+07:00', now), 'DUE_SOON');
  assert.equal(rd.getRDDueStatus('2026-11-10T10:00:01+07:00', now), 'LATER');
  assert.equal(rd.rdDateTimeLocalToIso('2026-11-03T10:00'), '2026-11-03T03:00:00.000Z');
  assert.equal(rd.rdDateTimeLocalToIso('2026-02-30T10:00'), undefined);
  assert.equal(rd.rdDateTimeLocalToIso('2026-11-03T24:00'), undefined);
  for (const value of ['', undefined, '2026-02-30', 'bad-date', '2026-11-03T25:00']) assert.equal(rd.getRDDueStatus(value, now), 'NONE');
});

test('missing amount differs from zero and invalid negative or non-finite amounts are rejected', () => {
  assert.equal(rd.parseRDOptionalNumber(''), undefined);
  assert.equal(rd.parseRDOptionalNumber('  '), undefined);
  assert.equal(rd.parseRDOptionalNumber('0'), 0);
  assert.ok(Number.isNaN(rd.parseRDOptionalNumber('không có')));
  for (const value of [-1, NaN, Infinity]) assert.match(validate('project', project({ actualCostVnd: value })).join(' '), /số không âm/);
  const summary = rd.getRDSummary(state({ rdProjects: [project({ plannedBudgetVnd: 0, actualCostVnd: 0 })] }));
  assert.equal(summary.missingBudgetCount, 0);
  assert.equal(summary.missingCostCount, 0);
  assert.equal(summary.missingHoursCount, 1);
  const report = rd.buildRDReport(state({ rdProjects: [project({ plannedBudgetVnd: 0 })] }), {}, now);
  assert.match(report, /trần chi dự kiến: 0 VND/);
  assert.match(report, /chi phí R&D nhập tay: Chưa nhập/);
});

test('goals enforce period hierarchy and warn beyond three priorities without hiding saved goals', () => {
  const quarterly = goal({ id: 'quarter', periodType: 'QUARTER', periodKey: '2026-Q4' });
  assert.deepEqual(validate('goal', goal({ parentId: 'quarter' }), state({ rdGoals: [quarterly] })), []);
  assert.match(validate('goal', goal({ parentId: 'quarter', periodKey: '2026-06' }), state({ rdGoals: [quarterly] })).join(' '), /kỳ lớn hơn/);
  assert.match(validate('goal', goal({ parentId: 'goal' })).join(' '), /kỳ lớn hơn/);
  assert.match(validate('goal', goal({ periodKey: '2026-13' })).join(' '), /YYYY/);
  const summary = rd.getRDSummary(state({ rdGoals: [1, 2, 3, 4].map(index => goal({ id: String(index), isMonthlyPriority: true })) }));
  assert.equal(summary.goals.length, 4);
  assert.equal(summary.monthlyPriorities.length, 3);
  assert.equal(summary.monthlyPriorityOverflow, 1);
});

test('archive and approved-budget changes require their explicit rights', () => {
  assert.match(validate('goal', goal({ status: 'ARCHIVED' })).join(' '), /quyền lưu trữ/);
  assert.match(validate('project', project({ workStatus: 'ARCHIVED' })).join(' '), /quyền lưu trữ/);
  assert.match(validate('project', project({ approvedBudgetVnd: 100000 })).join(' '), /duyệt ngân sách/);
  assert.deepEqual(validate('project', project({ workStatus: 'ARCHIVED', approvedBudgetVnd: 0 }), state(), approver), []);
});

test('missing internal references are readable without touching inventory and unsafe URLs cannot be persisted', () => {
  const snapshot = state({ inventory: [{ id: 'item', name: 'Thiết bị', stock: 9 }] });
  const before = JSON.stringify(snapshot);
  const missing = rd.resolveRDLink({ kind: 'INVENTORY_ITEM', entityId: 'deleted' }, snapshot);
  assert.equal(missing.exists, false);
  assert.match(missing.label, /không còn dữ liệu/);
  const linked = project({ links: [{ kind: 'INVENTORY_ITEM', entityId: 'deleted' }] });
  assert.deepEqual(validate('project', linked, snapshot), []);
  rd.applyRDMutation(snapshot, { kind: 'project', record: linked });
  assert.equal(JSON.stringify(snapshot), before);
  assert.match(validate('project', project({ links: [{ kind: 'URL', entityId: '', url: 'javascript:alert(1)' }] })).join(' '), /liên kết/);
  assert.deepEqual(validate('project', project({ links: [{ kind: 'URL', entityId: '', url: 'https://example.org/document' }] })), []);
});

test('report respects project and team filters and exports only the R&D allowlist', () => {
  const snapshot = state({
    rdProjects: [project(), project({ id: 'hidden-project', title: 'SECRET OTHER PROJECT', lane: 'BOOKS_KITS' })],
    rdTasks: [task(), task({ id: 'hidden-task', projectId: 'hidden-project', title: 'SECRET TASK' }), task({ id: 'other-owner', ownerEmployeeId: 'someone-else', title: 'OTHER OWNER TASK' })],
    makerStudents: [{ id: 'student', name: 'SECRET STUDENT', phone: '092-PRIVATE', tuition: 1500000 }],
    events: [{ id: 'event', name: 'SECRET EVENT', revenue: 999999 }],
    rdUpdates: [{ id: 'update', createdAt, occurredAt: createdAt, authorUserId: 'editor', projectId: 'hidden-project', kind: 'DECISION', note: 'SECRET DECISION', evidenceLinks: [] }],
  });
  const filter = { lane: 'EH_EXPERIENCE', year: 2026, month: 11, taskOwnerEmployeeId: 'employee' };
  const filtered = rd.getFilteredRDData(snapshot, filter);
  assert.deepEqual(filtered.rdTasks.map(row => row.id), ['task']);
  const report = rd.buildRDReport(snapshot, filter, now);
  for (const secret of ['SECRET', 'PRIVATE', 'OTHER OWNER TASK', '999999', '1500000']) assert.equal(report.includes(secret), false);
  assert.match(report, /Phụ trách việc: Người phụ trách/);
  assert.match(report, /Chưa có dữ liệu thời gian khả dụng/);
  assert.match(report, /không cộng với chi phí sự kiện/);
  assert.match(report, /Không đồng bộ nền/);
});

test('updates preserve original authorship and decisions need approval permission', () => {
  const update = { id: 'update', createdAt, occurredAt: createdAt, authorUserId: 'editor', projectId: 'project', kind: 'PROGRESS', note: 'Đã hoàn thành bản thảo', evidenceLinks: [] };
  assert.deepEqual(validate('update', update), []);
  assert.match(validate('update', { ...update, authorUserId: 'other-user' }).join(' '), /tài khoản đang thao tác/);
  assert.match(validate('update', { ...update, kind: 'DECISION' }).join(' '), /quyền ghi quyết định/);
  assert.match(validate('update', update, state({ rdUpdates: [update] })).join(' '), /giữ nguyên/);
});
