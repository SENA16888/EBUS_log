import type {
  AppState, RDGoal, RDGoalStatus, RDLink, RDMutation, RDPeriodType, RDProductStage,
  RDProject, RDProjectLane, RDTask, RDTaskStatus, RDUpdate, RDWorkStatus, UserAccount,
} from '../types';
import { hasPermission } from './accessControl';

export type { RDMutation } from '../types';

export const RD_PERIOD_LABELS: Record<RDPeriodType, string> = { YEAR: 'Năm', QUARTER: 'Quý', MONTH: 'Tháng' };
export const RD_GOAL_STATUS_LABELS: Record<RDGoalStatus, string> = { PLANNED: 'Dự kiến', ACTIVE: 'Đang thực hiện', COMPLETED: 'Hoàn thành', ARCHIVED: 'Lưu trữ' };
export const RD_LANE_LABELS: Record<RDProjectLane, string> = {
  EH_EXPERIENCE: 'Trải nghiệm EH', ENGINEERING: 'Chương trình Kỹ sư', EINSTEIN_BUS: 'Einstein Bus',
  BOOKS_KITS: 'Sách và kit', EXHIBITION_TRANSFER: 'Triển lãm và chuyển giao', SHARED_SUPPORT: 'Hỗ trợ chung',
};
export const RD_WORK_STATUS_LABELS: Record<RDWorkStatus, string> = {
  UNSCHEDULED: 'Chưa lên lịch', IN_PROGRESS: 'Đang làm', WAITING: 'Chờ', FINISHED: 'Kết thúc', ARCHIVED: 'Lưu trữ',
};
export const RD_STAGE_LABELS: Record<RDProductStage, string> = {
  IDEA: 'Ý tưởng', PROTOTYPE: 'Làm mẫu', FIELD_TEST: 'Thử thực tế', READY: 'Sẵn sàng triển khai', VALIDATED: 'Đã kiểm chứng',
};
export const RD_TASK_STATUS_LABELS: Record<RDTaskStatus, string> = {
  TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', IN_REVIEW: 'Chờ nghiệm thu', DONE: 'Hoàn thành', BLOCKED: 'Đang vướng',
};

export interface RDState { rdGoals: RDGoal[]; rdProjects: RDProject[]; rdTasks: RDTask[]; rdUpdates: RDUpdate[] }
export interface RDFilter {
  year?: number;
  quarter?: number;
  month?: number;
  lane?: RDProjectLane;
  ownerEmployeeId?: string;
  taskOwnerEmployeeId?: string;
  taskStatus?: RDTaskStatus;
  workStatus?: RDWorkStatus;
  productStage?: RDProductStage;
  goalId?: string;
  query?: string;
}

const list = <T>(value: T[] | undefined): T[] => Array.isArray(value) ? value : [];
// The shared Firestore serializer represents explicit undefined fields as null.
// Restore optional fields so an unentered amount remains distinct from zero.
const presentFields = <T extends object>(record: T): T => Object.fromEntries(
  Object.entries(record).filter(([, value]) => value !== null)
) as T;
export const normalizeRDState = (state: Partial<AppState>): RDState => ({
  rdGoals: list(state.rdGoals).map(presentFields),
  rdProjects: list(state.rdProjects).map(project => ({
    ...presentFields(project), tags: list(project.tags), goalIds: list(project.goalIds),
    readinessChecklist: list(project.readinessChecklist), links: list(project.links),
    acceptanceCriteria: project.acceptanceCriteria || '',
  })),
  rdTasks: list(state.rdTasks).map(task => ({ ...presentFields(task), collaboratorIds: list(task.collaboratorIds), evidenceLinks: list(task.evidenceLinks) })),
  rdUpdates: list(state.rdUpdates).map(update => ({ ...presentFields(update), evidenceLinks: list(update.evidenceLinks) })),
});

export const getRDEntityCollection = (kind: RDMutation['kind']) => ({ goal: 'rdGoals', project: 'rdProjects', task: 'rdTasks', update: 'rdUpdates' } as const)[kind];
export const applyRDMutation = (state: Partial<AppState>, mutation: RDMutation): RDState => {
  const next = normalizeRDState(state);
  const key = getRDEntityCollection(mutation.kind);
  const rows = next[key] as (RDGoal | RDProject | RDTask | RDUpdate)[];
  const index = rows.findIndex(row => row.id === mutation.record.id);
  if (index === -1) rows.push(mutation.record);
  else rows[index] = mutation.record;
  return normalizeRDState(next);
};

export const createRDId = (kind: RDMutation['kind']): string => `rd_${kind}_${globalThis.crypto.randomUUID()}`;
export const parseRDOptionalNumber = (input: string): number | undefined => input.trim() === '' ? undefined : Number(input);

export const rdToday = (now: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const validDateOnly = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};

const validTimePart = (value: string): boolean => {
  const time = /T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.exec(value);
  return Boolean(time && Number(time[1]) < 24 && Number(time[2]) < 60 && Number(time[3] || 0) < 60);
};

export const rdDateTimeLocalToIso = (value: string): string | undefined => {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) || !validDateOnly(value.slice(0, 10)) || !validTimePart(value)) return undefined;
  const timestamp = Date.parse(`${value}+07:00`);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
};

/** A date without a time remains due through the end of that day in Vietnam. */
const dueTimestamp = (value?: string): number => {
  if (!value) return NaN;
  if (validDateOnly(value)) return Date.parse(`${value}T23:59:59.999+07:00`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) || !validDateOnly(value.slice(0, 10)) || !validTimePart(value)) return NaN;
  const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : Date.parse(`${value}+07:00`);
  return timestamp;
};

export type RDDueStatus = 'NONE' | 'OVERDUE' | 'DUE_SOON' | 'LATER';
export const getRDDueStatus = (value?: string, now: Date = new Date()): RDDueStatus => {
  const due = dueTimestamp(value);
  if (!Number.isFinite(due)) return 'NONE';
  if (due < now.getTime()) return 'OVERDUE';
  return due <= now.getTime() + 7 * 86400000 ? 'DUE_SOON' : 'LATER';
};

export const isSafeRDUrl = (value: string): boolean => {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; } catch { return false; }
};

export const resolveRDLink = (link: RDLink, state: Partial<AppState>): { label: string; exists: boolean; url?: string } => {
  if (link.kind === 'URL') return { label: link.label || link.url || 'Tài liệu', exists: Boolean(link.url && isSafeRDUrl(link.url)), url: link.url && isSafeRDUrl(link.url) ? link.url : undefined };
  const collections = {
    EVENT: state.events, EDUCATION_ACTIVITY: state.educationActivities,
    INVENTORY_ITEM: state.inventory, PACKAGE: state.packages, MAKER_CLASS: state.makerClasses,
  };
  const entity = (collections[link.kind] || []).find(item => item.id === link.entityId) as { name?: string; title?: string } | undefined;
  return {
    label: entity ? link.label || entity.name || entity.title || link.entityId : `${link.label || link.entityId} (không còn dữ liệu liên kết)`,
    exists: Boolean(entity), url: link.url && isSafeRDUrl(link.url) ? link.url : undefined,
  };
};

const periodMonths = (goal: RDGoal): number[] => goal.periodType === 'YEAR' ? Array.from({ length: 12 }, (_, index) => index + 1)
  : goal.periodType === 'QUARTER' ? Array.from({ length: 3 }, (_, index) => (Number(goal.periodKey.slice(-1)) - 1) * 3 + index + 1)
  : [Number(goal.periodKey.slice(-2))];

const goalMatchesPeriod = (goal: RDGoal, filter: RDFilter): boolean => {
  if (filter.year && Number(goal.periodKey.slice(0, 4)) !== filter.year) return false;
  const months = periodMonths(goal);
  if (filter.month && !months.includes(filter.month)) return false;
  if (filter.quarter && !months.some(month => Math.ceil(month / 3) === filter.quarter)) return false;
  return true;
};

export const filterRDGoals = (state: Partial<AppState>, filter: RDFilter = {}): RDGoal[] => list(state.rdGoals)
  .filter(goal => goalMatchesPeriod(goal, filter) && (!filter.goalId || goal.id === filter.goalId));

export const filterRDProjects = (state: Partial<AppState>, filter: RDFilter = {}): RDProject[] => {
  const goals = new Set(filterRDGoals(state, filter).map(goal => goal.id));
  const hasPeriod = Boolean(filter.year || filter.quarter || filter.month);
  return normalizeRDState(state).rdProjects.filter(project => {
    if (filter.lane && project.lane !== filter.lane) return false;
    if (filter.ownerEmployeeId && project.ownerEmployeeId !== filter.ownerEmployeeId) return false;
    if (filter.workStatus && project.workStatus !== filter.workStatus) return false;
    if (filter.productStage && project.productStage !== filter.productStage) return false;
    if (filter.goalId && !project.goalIds.includes(filter.goalId)) return false;
    if (filter.query && !`${project.title} ${project.expectedOutput}`.toLocaleLowerCase('vi').includes(filter.query.trim().toLocaleLowerCase('vi'))) return false;
    if (!hasPeriod || project.goalIds.some(id => goals.has(id))) return true;
    if (!project.dueDate || !validDateOnly(project.dueDate)) return false;
    const year = Number(project.dueDate.slice(0, 4)), month = Number(project.dueDate.slice(5, 7));
    return (!filter.year || year === filter.year) && (!filter.month || month === filter.month) && (!filter.quarter || Math.ceil(month / 3) === filter.quarter);
  });
};

export const getFilteredRDData = (state: Partial<AppState>, filter: RDFilter = {}): RDState => {
  const normalized = normalizeRDState(state);
  const projects = filterRDProjects(normalized, filter);
  const projectIds = new Set(projects.map(project => project.id));
  const tasks = normalized.rdTasks.filter(task => projectIds.has(task.projectId)
    && (!filter.taskOwnerEmployeeId || task.ownerEmployeeId === filter.taskOwnerEmployeeId)
    && (!filter.taskStatus || task.status === filter.taskStatus));
  const taskIds = new Set(tasks.map(task => task.id));
  const narrowedProjects = Boolean(filter.lane || filter.ownerEmployeeId || filter.workStatus || filter.productStage || filter.query);
  const linkedGoals = new Set(projects.flatMap(project => project.goalIds));
  return {
    rdGoals: filterRDGoals(normalized, filter).filter(goal => !narrowedProjects || linkedGoals.has(goal.id)),
    rdProjects: projects, rdTasks: tasks,
    rdUpdates: normalized.rdUpdates.filter(update => update.taskId ? taskIds.has(update.taskId) : Boolean(update.projectId && projectIds.has(update.projectId))),
  };
};

const sum = (rows: RDProject[], key: 'plannedBudgetVnd' | 'actualCostVnd' | 'estimatedHours') => rows.reduce((value, row) => value + (row[key] ?? 0), 0);
export const getRDSummary = (state: Partial<AppState>, filter: RDFilter = {}, now: Date = new Date()) => {
  const { rdProjects: projects, rdGoals: goals, rdTasks: tasks, rdUpdates: updates } = getFilteredRDData(state, filter);
  const activeTasks = tasks.filter(task => task.status !== 'DONE');
  const priorities = goals.filter(goal => goal.periodType === 'MONTH' && goal.isMonthlyPriority && goal.status !== 'ARCHIVED');
  return {
    projects, goals, tasks, updates,
    overdueTasks: activeTasks.filter(task => getRDDueStatus(task.dueAt, now) === 'OVERDUE'),
    dueSoonTasks: activeTasks.filter(task => getRDDueStatus(task.dueAt, now) === 'DUE_SOON'),
    followUpTasks: activeTasks.filter(task => {
      const timestamp = task.followUpAt && validDateOnly(task.followUpAt) ? Date.parse(`${task.followUpAt}T00:00:00+07:00`) : dueTimestamp(task.followUpAt);
      return task.waitingForResponse && Number.isFinite(timestamp) && timestamp <= now.getTime();
    }),
    reviewTasks: tasks.filter(task => task.status === 'IN_REVIEW'),
    blockedTasks: activeTasks.filter(task => task.status === 'BLOCKED'),
    waitingProjects: projects.filter(project => project.workStatus === 'WAITING' || Boolean(project.nextDecision?.trim())),
    monthlyPriorities: priorities.slice(0, 3), monthlyPriorityOverflow: Math.max(0, priorities.length - 3),
    plannedBudgetVnd: sum(projects, 'plannedBudgetVnd'), actualCostVnd: sum(projects, 'actualCostVnd'), estimatedHours: sum(projects, 'estimatedHours'),
    missingBudgetCount: projects.filter(project => project.plannedBudgetVnd === undefined).length,
    missingCostCount: projects.filter(project => project.actualCostVnd === undefined).length,
    missingHoursCount: projects.filter(project => project.estimatedHours === undefined).length,
  };
};

/** Returns user-facing errors. This is an application guard, not a substitute for database authorization. */
export const validateRDMutation = (mutation: RDMutation, state: Partial<AppState>, account: UserAccount | null | undefined): string[] => {
  const errors: string[] = [];
  if (!account || account.isActive === false || !hasPermission(account, 'RND_VIEW') || !hasPermission(account, 'RND_EDIT')) return ['Bạn chưa được cấp quyền chỉnh sửa Nghiên cứu & phát triển.'];
  const normalized = normalizeRDState(state);
  const record = mutation.record;
  const previous = normalized[getRDEntityCollection(mutation.kind)].find(row => row.id === record.id);
  const requireText = (value: unknown, message: string) => { if (typeof value !== 'string' || !value.trim()) errors.push(message); };
  const checkNumber = (value: number | undefined, label: string) => { if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) errors.push(`${label} phải là số không âm hoặc để trống.`); };
  const checkDate = (value: string | undefined, label: string, dateOnly = false) => { if (value && !(dateOnly ? validDateOnly(value) : Number.isFinite(dueTimestamp(value)))) errors.push(`${label} không hợp lệ.`); };
  const checkEmployee = (id: string | undefined, label: string) => { if (id && !list(state.employees).some(employee => employee.id === id)) errors.push(`${label} không còn trong danh mục nhân sự.`); };
  const checkEvidence = (links: string[]) => { if (!Array.isArray(links) || links.some(url => !isSafeRDUrl(url))) errors.push('Liên kết minh chứng phải là địa chỉ http hoặc https hợp lệ.'); };
  const checkEnum = (value: string, options: Record<string, string>, label: string) => { if (!Object.prototype.hasOwnProperty.call(options, value)) errors.push(`${label} không hợp lệ.`); };
  requireText(record.id, 'Bản ghi cần ID ổn định.');
  if (record.id?.includes('/')) errors.push('ID không được chứa dấu gạch chéo.');
  if (!record.createdAt || !Number.isFinite(dueTimestamp(record.createdAt))) errors.push('Thiếu thời điểm tạo hợp lệ.');
  if (record.version !== undefined && (!Number.isInteger(record.version) || record.version < 0)) errors.push('Phiên bản dữ liệu không hợp lệ.');
  if (previous) {
    if ((previous.version ?? 0) !== (record.version ?? 0)) errors.push('Bản ghi đã thay đổi. Tải lại dữ liệu và đối chiếu bản nháp trước khi lưu.');
    if (previous.createdAt !== record.createdAt) errors.push('Không được thay đổi thời điểm tạo bản ghi.');
  } else if ((record.version ?? 0) !== 0) errors.push('Bản ghi đã bị xóa hoặc chưa được tải. Hãy tải lại trước khi lưu.');

  if (mutation.kind === 'goal') {
    const goal = mutation.record, old = previous as RDGoal | undefined;
    requireText(goal.title, 'Nhập tên mục tiêu.'); requireText(goal.expectedResult, 'Nhập kết quả mong đợi của mục tiêu.');
    checkEnum(goal.status, RD_GOAL_STATUS_LABELS, 'Trạng thái mục tiêu'); checkEnum(goal.periodType, RD_PERIOD_LABELS, 'Kỳ mục tiêu');
    const validPeriod = goal.periodType === 'YEAR' ? /^\d{4}$/.test(goal.periodKey)
      : goal.periodType === 'QUARTER' ? /^\d{4}-Q[1-4]$/.test(goal.periodKey) : /^\d{4}-(0[1-9]|1[0-2])$/.test(goal.periodKey);
    if (!validPeriod) errors.push('Kỳ mục tiêu phải có dạng YYYY, YYYY-Q1 hoặc YYYY-MM.');
    if (goal.isMonthlyPriority && goal.periodType !== 'MONTH') errors.push('Chỉ mục tiêu tháng được chọn làm ưu tiên tháng.');
    checkNumber(goal.targetValue, 'Chỉ tiêu'); checkNumber(goal.actualValue, 'Kết quả thực tế'); checkEmployee(goal.ownerEmployeeId, 'Người phụ trách');
    if (goal.parentId) {
      const parent = normalized.rdGoals.find(item => item.id === goal.parentId);
      const rank = { YEAR: 0, QUARTER: 1, MONTH: 2 };
      if (!parent || parent.id === goal.id || rank[parent.periodType] >= rank[goal.periodType] || parent.periodKey.slice(0, 4) !== goal.periodKey.slice(0, 4)
        || !periodMonths(goal).every(month => periodMonths(parent).includes(month))) errors.push('Mục tiêu cha phải thuộc kỳ lớn hơn và bao gồm kỳ của mục tiêu này.');
    }
    if ((goal.status === 'ARCHIVED' || old?.status === 'ARCHIVED') && goal.status !== old?.status && !hasPermission(account, 'RND_ARCHIVE')) errors.push('Bạn chưa được cấp quyền lưu trữ mục tiêu.');
  } else if (mutation.kind === 'project') {
    const project = mutation.record, old = previous as RDProject | undefined;
    requireText(project.title, 'Nhập tên dự án.'); requireText(project.expectedOutput, 'Nhập đầu ra cần bàn giao.');
    checkEnum(project.lane, RD_LANE_LABELS, 'Nhóm sản phẩm'); checkEnum(project.workStatus, RD_WORK_STATUS_LABELS, 'Trạng thái dự án'); checkEnum(project.productStage, RD_STAGE_LABELS, 'Giai đoạn sản phẩm');
    if (project.productStage !== 'IDEA') { requireText(project.ownerEmployeeId, 'Dự án đã chốt cần một người chịu trách nhiệm.'); requireText(project.dueDate, 'Dự án đã chốt cần hạn dự kiến.'); }
    checkEmployee(project.ownerEmployeeId, 'Người chịu trách nhiệm');
    checkDate(project.startDate, 'Ngày bắt đầu', true); checkDate(project.dueDate, 'Hạn dự kiến', true); checkDate(project.followUpDate, 'Ngày kiểm tra lại', true);
    if (project.startDate && project.dueDate && project.startDate > project.dueDate) errors.push('Hạn dự kiến không được trước ngày bắt đầu.');
    if (project.workStatus === 'WAITING') { requireText(project.ownerEmployeeId, 'Dự án đang chờ cần người theo dõi.'); requireText(project.followUpDate, 'Dự án đang chờ cần ngày kiểm tra lại.'); }
    for (const [field, label] of [['plannedBudgetVnd', 'Trần chi dự kiến'], ['approvedBudgetVnd', 'Ngân sách được duyệt'], ['actualCostVnd', 'Chi phí nhập tay'], ['estimatedHours', 'Giờ dự kiến']] as const) checkNumber(project[field], label);
    if (project.approvedBudgetVnd !== old?.approvedBudgetVnd && !hasPermission(account, 'RND_APPROVE')) errors.push('Bạn chưa được cấp quyền duyệt ngân sách.');
    if ((project.productStage === 'READY' || project.productStage === 'VALIDATED') && project.productStage !== old?.productStage) errors.push('Xác nhận sẵn sàng triển khai hoặc đã kiểm chứng thuộc đợt 2, cần quy trình minh chứng và nghiệm thu.');
    if (JSON.stringify(project.readinessChecklist || []) !== JSON.stringify(old?.readinessChecklist || [])) errors.push('Checklist sẵn sàng triển khai sẽ được quản lý trong đợt 2.');
    if (!Array.isArray(project.goalIds) || project.goalIds.some(id => !normalized.rdGoals.some(goal => goal.id === id))) errors.push('Mục tiêu liên kết không còn tồn tại.');
    if (!Array.isArray(project.tags) || project.tags.some(tag => typeof tag !== 'string')) errors.push('Nhãn dự án không hợp lệ.');
    if (!Array.isArray(project.links) || project.links.some(link => link.kind === 'URL' ? !link.url || !isSafeRDUrl(link.url) : !['EVENT', 'EDUCATION_ACTIVITY', 'INVENTORY_ITEM', 'PACKAGE', 'MAKER_CLASS'].includes(link.kind) || !link.entityId?.trim() || Boolean(link.url && !isSafeRDUrl(link.url)))) errors.push('Loại hoặc địa chỉ liên kết dự án không hợp lệ.');
    if ((project.workStatus === 'ARCHIVED' || old?.workStatus === 'ARCHIVED') && project.workStatus !== old?.workStatus && !hasPermission(account, 'RND_ARCHIVE')) errors.push('Bạn chưa được cấp quyền lưu trữ dự án.');
  } else if (mutation.kind === 'task') {
    const task = mutation.record, old = previous as RDTask | undefined;
    requireText(task.title, 'Nhập tên công việc.'); requireText(task.expectedOutput, 'Nhập đầu ra của công việc.');
    if (!normalized.rdProjects.some(project => project.id === task.projectId)) errors.push('Dự án của công việc không còn tồn tại.');
    requireText(task.ownerEmployeeId, 'Chọn một người chịu trách nhiệm chính.'); requireText(task.dueAt, 'Nhập hạn công việc.');
    checkEmployee(task.ownerEmployeeId, 'Người chịu trách nhiệm'); checkEmployee(task.followUpOwnerEmployeeId, 'Người theo dõi phản hồi');
    if (!Array.isArray(task.collaboratorIds)) errors.push('Danh sách người phối hợp không hợp lệ.');
    else task.collaboratorIds.forEach(id => checkEmployee(id, 'Người phối hợp'));
    checkEnum(task.status, RD_TASK_STATUS_LABELS, 'Trạng thái công việc'); checkDate(task.dueAt, 'Hạn công việc'); checkDate(task.followUpAt, 'Ngày kiểm tra lại'); checkNumber(task.estimatedHours, 'Giờ dự kiến'); checkEvidence(task.evidenceLinks);
    if (task.status === 'BLOCKED') requireText(task.blocker, 'Ghi rõ vướng mắc của công việc.');
    if (task.waitingForResponse) { requireText(task.followUpOwnerEmployeeId, 'Việc chờ phản hồi cần người theo dõi.'); requireText(task.followUpAt, 'Việc chờ phản hồi cần ngày kiểm tra lại.'); }
    if ((task.status === 'IN_REVIEW' || task.status === 'DONE') && !task.submissionNote?.trim() && !task.evidenceLinks?.length) errors.push('Bàn giao cần ghi chú kết quả hoặc liên kết minh chứng.');
    const changedApproval = task.acceptedByUserId !== old?.acceptedByUserId || task.acceptedAt !== old?.acceptedAt || (task.status === 'DONE' && old?.status !== 'DONE');
    if (changedApproval && !hasPermission(account, 'RND_APPROVE')) errors.push('Bạn chưa được cấp quyền nghiệm thu công việc.');
    if (task.status === 'DONE') {
      if (!hasPermission(account, 'RND_APPROVE')) errors.push('Chỉnh sửa công việc đã nghiệm thu cần quyền nghiệm thu.');
      requireText(task.acceptedByUserId, 'Thiếu người nghiệm thu.'); requireText(task.acceptedAt, 'Thiếu thời điểm nghiệm thu.'); checkDate(task.acceptedAt, 'Thời điểm nghiệm thu');
      if (changedApproval && task.acceptedByUserId !== account.id) errors.push('Người nghiệm thu phải là tài khoản đang thao tác.');
    } else if (task.acceptedByUserId || task.acceptedAt) errors.push('Công việc chưa hoàn thành không được giữ xác nhận nghiệm thu.');
  } else {
    const update = mutation.record;
    if (update.authorUserId !== account.id) errors.push('Người ghi cập nhật phải là tài khoản đang thao tác.');
    if (previous) errors.push('Cập nhật đã ghi được giữ nguyên để đối chiếu; hãy thêm cập nhật mới.');
    requireText(update.note, 'Nhập nội dung cập nhật.');
    if (!['PROGRESS', 'DECISION', 'REVIEW'].includes(update.kind)) errors.push('Loại cập nhật không hợp lệ.');
    if ((update.kind === 'DECISION' || update.kind === 'REVIEW') && !hasPermission(account, 'RND_APPROVE')) errors.push('Bạn chưa được cấp quyền ghi quyết định hoặc nghiệm thu.');
    if (!update.projectId && !update.taskId) errors.push('Cập nhật cần gắn với dự án hoặc công việc.');
    const task = normalized.rdTasks.find(item => item.id === update.taskId);
    if (update.projectId && !normalized.rdProjects.some(project => project.id === update.projectId)) errors.push('Dự án cập nhật không tồn tại.');
    if (update.taskId && !task) errors.push('Công việc cập nhật không tồn tại.');
    if (task && update.projectId && task.projectId !== update.projectId) errors.push('Công việc không thuộc dự án đã chọn.');
    requireText(update.occurredAt, 'Nhập thời điểm cập nhật.'); checkDate(update.occurredAt, 'Thời điểm cập nhật'); checkEvidence(update.evidenceLinks);
  }
  return errors;
};

export const buildRDReport = (state: Partial<AppState>, filter: RDFilter = {}, now: Date = new Date()): string => {
  const summary = getRDSummary(state, filter, now);
  const owner = (id?: string) => id ? list(state.employees).find(employee => employee.id === id)?.name || 'Nhân sự không còn trong danh mục' : 'Chưa phân công';
  const number = (value?: number, unit = '') => value == null ? 'Chưa nhập' : `${value.toLocaleString('vi-VN')}${unit}`;
  const when = (value?: string) => value ? validDateOnly(value) ? value : Number.isFinite(dueTimestamp(value)) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(new Date(dueTimestamp(value))) : 'Ngày không hợp lệ' : 'Chưa có hạn';
  const scope = [filter.year && `Năm ${filter.year}`, filter.quarter && `Quý ${filter.quarter}`, filter.month && `Tháng ${filter.month}`,
    filter.lane && RD_LANE_LABELS[filter.lane], filter.ownerEmployeeId && `Phụ trách dự án: ${owner(filter.ownerEmployeeId)}`,
    filter.taskOwnerEmployeeId && `Phụ trách việc: ${owner(filter.taskOwnerEmployeeId)}`, filter.taskStatus && RD_TASK_STATUS_LABELS[filter.taskStatus],
    filter.workStatus && RD_WORK_STATUS_LABELS[filter.workStatus], filter.productStage && RD_STAGE_LABELS[filter.productStage],
    filter.goalId && `Mục tiêu: ${list(state.rdGoals).find(goal => goal.id === filter.goalId)?.title || filter.goalId}`, filter.query && `Tìm: ${filter.query}`].filter(Boolean).join(' · ') || 'Toàn bộ R&D';
  const lines = [
    'BÁO CÁO NGHIÊN CỨU & PHÁT TRIỂN',
    `Snapshot: ${new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'full', timeStyle: 'short' }).format(now)} (Asia/Ho_Chi_Minh). Không đồng bộ nền.`,
    `Phạm vi lọc: ${scope}`, '', 'MỤC TIÊU',
    ...summary.goals.map(goal => `- [${goal.id}] ${RD_PERIOD_LABELS[goal.periodType]} ${goal.periodKey}: ${goal.title}; kết quả: ${goal.expectedResult}; ${RD_GOAL_STATUS_LABELS[goal.status]}; phụ trách: ${owner(goal.ownerEmployeeId)}; chỉ tiêu: ${number(goal.targetValue, goal.unit ? ` ${goal.unit}` : '')}; thực tế: ${number(goal.actualValue, goal.unit ? ` ${goal.unit}` : '')}${goal.isMonthlyPriority ? '; ưu tiên tháng' : ''}`),
    ...(summary.goals.length ? [] : ['- Chưa có mục tiêu trong phạm vi lọc.']), '', 'DỰ ÁN',
  ];
  summary.projects.forEach(project => {
    lines.push(`- [${project.id}] ${project.title} | ${RD_LANE_LABELS[project.lane]} | ${RD_WORK_STATUS_LABELS[project.workStatus]} | ${RD_STAGE_LABELS[project.productStage]}`,
      `  Phụ trách: ${owner(project.ownerEmployeeId)}; hạn: ${when(project.dueDate)}; đầu ra: ${project.expectedOutput}`,
      `  Giờ dự kiến: ${number(project.estimatedHours)}; trần chi dự kiến: ${number(project.plannedBudgetVnd, ' VND')}; ngân sách được duyệt: ${number(project.approvedBudgetVnd, ' VND')}; chi phí R&D nhập tay: ${number(project.actualCostVnd, ' VND')}`);
    if (project.nextDecision) lines.push(`  Cần quyết định: ${project.nextDecision}; kiểm tra lại: ${when(project.followUpDate)}`);
    project.links.forEach(link => { const resolved = resolveRDLink(link, state); lines.push(`  Liên kết ${link.kind}: ${resolved.label} [${link.entityId}]${resolved.url ? ` ${resolved.url}` : ''}`); });
  });
  if (!summary.projects.length) lines.push('- Chưa có dự án trong phạm vi lọc.');
  lines.push('', 'CÔNG VIỆC CẦN THEO DÕI');
  const attention = summary.tasks.filter(task => task.status !== 'DONE' && (['OVERDUE', 'DUE_SOON'].includes(getRDDueStatus(task.dueAt, now)) || task.status === 'BLOCKED' || task.status === 'IN_REVIEW' || summary.followUpTasks.some(item => item.id === task.id)));
  attention.forEach(task => {
    lines.push(`- [${task.id}] ${task.title}; dự án: ${summary.projects.find(project => project.id === task.projectId)?.title || task.projectId}; ${RD_TASK_STATUS_LABELS[task.status]}; ${getRDDueStatus(task.dueAt, now) === 'OVERDUE' ? 'QUÁ HẠN; ' : ''}${owner(task.ownerEmployeeId)}; hạn: ${when(task.dueAt)}; đầu ra: ${task.expectedOutput}; giờ dự kiến: ${number(task.estimatedHours)}`);
    if (task.blocker) lines.push(`  Vướng: ${task.blocker}`);
    if (task.waitingForResponse) lines.push(`  Chờ phản hồi; theo dõi: ${owner(task.followUpOwnerEmployeeId)}; kiểm tra lại: ${when(task.followUpAt)}`);
    if (task.submissionNote) lines.push(`  Bàn giao: ${task.submissionNote}`);
    task.evidenceLinks.filter(isSafeRDUrl).forEach(url => lines.push(`  Minh chứng: ${url}`));
  });
  if (!attention.length) lines.push('- Không có công việc cần theo dõi trong phạm vi lọc.');
  lines.push('', 'QUYẾT ĐỊNH VÀ CẬP NHẬT GẦN NHẤT');
  [...summary.updates].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 10).forEach(update => {
    lines.push(`- ${when(update.occurredAt)} [${update.kind}]: ${update.note}${update.nextAction ? `; tiếp theo: ${update.nextAction}` : ''}`);
    update.evidenceLinks.filter(isSafeRDUrl).forEach(url => lines.push(`  Minh chứng: ${url}`));
  });
  if (!summary.updates.length) lines.push('- Chưa có cập nhật.');
  lines.push('', `Tổng trần chi dự kiến đã nhập: ${number(summary.plannedBudgetVnd, ' VND')} (thiếu ${summary.missingBudgetCount} dự án).`,
    `Tổng chi phí R&D nhập tay đã nhập: ${number(summary.actualCostVnd, ' VND')} (thiếu ${summary.missingCostCount} dự án). Chỉ trong phạm vi R&D; chưa đối soát, không cộng với chi phí sự kiện.`,
    `Tổng giờ dự kiến của dự án đã nhập: ${number(summary.estimatedHours)} (thiếu ${summary.missingHoursCount} dự án). Giờ nhiệm vụ là thông tin chi tiết, không cộng chồng vào giờ dự án.`,
    'Chưa có dữ liệu thời gian khả dụng. Số việc và giờ ước tính không chứng minh một người còn đủ thời gian.',
    'Hoàn thành công việc hoặc kết thúc dự án không tự xác nhận sản phẩm sẵn sàng triển khai. Readiness và xác nhận sản phẩm thuộc đợt 2.');
  return lines.join('\n');
};
