import React, { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { AppState, RDGoal, RDLink, RDMutation, RDProject, RDTask, UserAccount } from '../../types';
import { hasPermission } from '../../services/accessControl';
import { rdDateTimeLocalToIso, rdToday } from '../../services/researchDevelopmentService';
import { EmployeeSelect, Field, GOAL_STATUSES, LANES, Modal, STAGES, TASK_STATUSES, WORK_STATUSES, buttonClass, inputClass, lines, numberOrEmpty, primaryClass, uid } from './common';

type SharedProps = { state: AppState; user: UserAccount; onSave: (mutation: RDMutation) => Promise<void>; onClose: () => void; onReload?: () => Promise<void> };

function useSave(onSave: SharedProps['onSave'], onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (mutation: RDMutation) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await onSave(mutation); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được. Bản nháp vẫn được giữ tại đây.'); }
    finally { setBusy(false); }
  };
  return { busy, error, save };
}

function SaveFooter({ busy, error, onClose, onReload }: { busy: boolean; error: string; onClose: () => void; onReload?: () => Promise<void> }) {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState('');
  const reload = async () => {
    if (!onReload || refreshing) return;
    setRefreshing(true);
    try { await onReload(); setRefreshNote('Đã tải dữ liệu mới và giữ nguyên bản nháp. Nếu bản ghi đã thay đổi, hãy đối chiếu rồi mở lại bản mới nhất trước khi lưu.'); }
    catch (cause) { setRefreshNote(cause instanceof Error ? cause.message : 'Chưa tải được dữ liệu mới.'); }
    finally { setRefreshing(false); }
  };
  return <div className="mt-6 space-y-3 border-t border-slate-100 pt-4">
    {onReload && <button type="button" className={buttonClass} disabled={busy || refreshing} onClick={() => void reload()}>{refreshing ? 'Đang tải…' : 'Tải dữ liệu mới, giữ bản nháp'}</button>}
    {refreshNote && <p role="status" className="text-sm text-indigo-700">{refreshNote}</p>}
    {error && <div role="alert" className="whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}<p className="mt-2">Bản nháp chưa bị đóng. Nếu có xung đột, hãy giữ lại nội dung cần dùng, đóng form, tải lại dữ liệu và mở bản mới nhất.</p></div>}
    <div className="flex flex-wrap items-center justify-end gap-3"><button type="button" className={buttonClass} disabled={busy} onClick={onClose}>Hủy</button><button type="submit" className={primaryClass} disabled={busy}><Save size={16} />{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div>
  </div>;
}

export function GoalEditor({ state, user, initial, periodKey, onSave, onClose, onReload }: SharedProps & { initial?: RDGoal; periodKey: string }) {
  const [draft, setDraft] = useState<RDGoal>(() => initial ? { ...initial } : { id: uid('goal'), createdAt: new Date().toISOString(), title: '', expectedResult: '', periodType: 'MONTH', periodKey, status: 'PLANNED' });
  const { busy, error, save } = useSave(onSave, onClose);
  const patch = (value: Partial<RDGoal>) => setDraft(previous => ({ ...previous, ...value }));
  const changePeriod = (periodType: RDGoal['periodType']) => {
    const year = draft.periodKey.slice(0, 4) || rdToday().slice(0, 4);
    patch({ periodType, periodKey: periodType === 'YEAR' ? year : periodType === 'QUARTER' ? `${year}-Q1` : `${year}-01`, parentId: undefined, isMonthlyPriority: false });
  };
  return <Modal title={initial ? 'Sửa mục tiêu' : 'Thêm mục tiêu'} onClose={onClose} busy={busy}><form onSubmit={event => { event.preventDefault(); void save({ kind: 'goal', record: draft }); }}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field label="Tên mục tiêu *" wide><input autoFocus required className={inputClass} value={draft.title} onChange={event => patch({ title: event.target.value })} /></Field>
      <Field label="Kỳ kế hoạch"><select className={inputClass} value={draft.periodType} onChange={event => changePeriod(event.target.value as RDGoal['periodType'])}><option value="YEAR">Năm</option><option value="QUARTER">Quý</option><option value="MONTH">Tháng</option></select></Field>
      <Field label={draft.periodType === 'MONTH' ? 'Tháng *' : draft.periodType === 'QUARTER' ? 'Năm và quý *' : 'Năm *'}>{draft.periodType === 'QUARTER' ? <div className="flex gap-2"><input aria-label="Năm mục tiêu" className={inputClass} type="number" min="2000" max="2200" value={draft.periodKey.slice(0, 4)} onChange={event => patch({ periodKey: `${event.target.value}-${draft.periodKey.split('-')[1] || 'Q1'}` })} required /><select aria-label="Quý mục tiêu" className={inputClass} value={draft.periodKey.split('-')[1] || 'Q1'} onChange={event => patch({ periodKey: `${draft.periodKey.slice(0, 4)}-${event.target.value}` })}>{[1, 2, 3, 4].map(quarter => <option key={quarter} value={`Q${quarter}`}>Quý {quarter}</option>)}</select></div> : <input className={inputClass} required type={draft.periodType === 'MONTH' ? 'month' : 'number'} min={draft.periodType === 'YEAR' ? '2000' : undefined} max={draft.periodType === 'YEAR' ? '2200' : undefined} value={draft.periodKey} onChange={event => patch({ periodKey: event.target.value })} />}</Field>
      <Field label="Kết quả cần tạo ra *" wide><textarea className={inputClass} required rows={3} value={draft.expectedResult} onChange={event => patch({ expectedResult: event.target.value })} /></Field>
      <Field label="Mục tiêu cấp trên"><select className={inputClass} value={draft.parentId || ''} onChange={event => patch({ parentId: event.target.value || undefined })}><option value="">Không liên kết</option>{(state.rdGoals || []).filter(goal => goal.id !== draft.id && goal.status !== 'ARCHIVED' && (draft.periodType === 'MONTH' ? goal.periodType !== 'MONTH' : draft.periodType === 'QUARTER' ? goal.periodType === 'YEAR' : false)).map(goal => <option key={goal.id} value={goal.id}>{goal.periodKey} · {goal.title}</option>)}</select></Field>
      <Field label="Người phụ trách"><EmployeeSelect employees={state.employees} value={draft.ownerEmployeeId} onChange={value => patch({ ownerEmployeeId: value || undefined })} /></Field>
      <Field label="Trạng thái"><select className={inputClass} value={draft.status} onChange={event => patch({ status: event.target.value as RDGoal['status'] })}>{Object.entries(GOAL_STATUSES).filter(([key]) => key !== 'ARCHIVED' || hasPermission(user, 'RND_ARCHIVE') || draft.status === 'ARCHIVED').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Đơn vị đo"><input className={inputClass} value={draft.unit || ''} placeholder="Ví dụ: bộ giáo án" onChange={event => patch({ unit: event.target.value })} /></Field>
      <Field label="Chỉ tiêu dự kiến"><input className={inputClass} type="number" min="0" step="any" value={draft.targetValue ?? ''} onChange={event => patch({ targetValue: numberOrEmpty(event.target.value) })} /></Field>
      <Field label="Kết quả đã ghi nhận"><input className={inputClass} type="number" min="0" step="any" value={draft.actualValue ?? ''} onChange={event => patch({ actualValue: numberOrEmpty(event.target.value) })} /></Field>
      {draft.periodType === 'MONTH' && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!draft.isMonthlyPriority} onChange={event => patch({ isMonthlyPriority: event.target.checked })} />Chọn làm ưu tiên tháng</label>}
    </fieldset><SaveFooter busy={busy} error={error} onClose={onClose} onReload={onReload} />
  </form></Modal>;
}

const LINK_KINDS: Record<RDLink['kind'], string> = { EVENT: 'Sự kiện', EDUCATION_ACTIVITY: 'Hoạt động giáo dục', INVENTORY_ITEM: 'Thiết bị', PACKAGE: 'Gói thiết bị', MAKER_CLASS: 'Lớp học', URL: 'Tài liệu / liên kết web' };

export function linkOptions(state: AppState, kind: RDLink['kind']): { id: string; name: string }[] {
  switch (kind) {
    case 'EVENT': return state.events.map(item => ({ id: item.id, name: item.name }));
    case 'EDUCATION_ACTIVITY': return (state.educationActivities || []).map(item => ({ id: item.id, name: item.name }));
    case 'INVENTORY_ITEM': return state.inventory.map(item => ({ id: item.id, name: item.name }));
    case 'PACKAGE': return state.packages.map(item => ({ id: item.id, name: item.name }));
    case 'MAKER_CLASS': return (state.makerClasses || []).map(item => ({ id: item.id, name: item.name }));
    default: return [];
  }
}

export function ProjectEditor({ state, user, initial, onSave, onClose, onReload }: SharedProps & { initial?: RDProject }) {
  const [draft, setDraft] = useState<RDProject>(() => initial ? { ...initial, tags: [...initial.tags], goalIds: [...initial.goalIds], links: initial.links.map(link => ({ ...link })) } : { id: uid('project'), createdAt: new Date().toISOString(), title: '', lane: 'EH_EXPERIENCE', tags: [], goalIds: [], expectedOutput: '', acceptanceCriteria: '', workStatus: 'UNSCHEDULED', productStage: 'IDEA', readinessChecklist: [], links: [] });
  const [details, setDetails] = useState(!!initial);
  const { busy, error, save } = useSave(onSave, onClose);
  const patch = (value: Partial<RDProject>) => setDraft(previous => ({ ...previous, ...value }));
  const updateLink = (index: number, value: Partial<RDLink>) => patch({ links: draft.links.map((link, position) => position === index ? { ...link, ...value } : link) });
  return <Modal title={initial ? 'Sửa dự án' : 'Tạo nhanh dự án'} onClose={onClose} busy={busy}><form onSubmit={event => { event.preventDefault(); void save({ kind: 'project', record: draft }); }}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field label="Tên dự án *" wide><input autoFocus required className={inputClass} value={draft.title} onChange={event => patch({ title: event.target.value })} /></Field>
      <Field label="Nhóm sản phẩm *"><select className={inputClass} value={draft.lane} onChange={event => patch({ lane: event.target.value as RDProject['lane'] })}>{Object.entries(LANES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Người chịu trách nhiệm"><EmployeeSelect employees={state.employees} value={draft.ownerEmployeeId} required={draft.productStage !== 'IDEA'} onChange={value => patch({ ownerEmployeeId: value || undefined })} /></Field>
      <Field label="Đầu ra cần bàn giao *" wide><textarea className={inputClass} rows={3} required value={draft.expectedOutput} onChange={event => patch({ expectedOutput: event.target.value })} /></Field>
      <Field label="Hạn dự kiến" hint="Ý tưởng chưa chốt có thể chưa giao người hoặc chưa có hạn."><input className={inputClass} type="date" required={draft.productStage !== 'IDEA'} value={draft.dueDate || ''} onChange={event => patch({ dueDate: event.target.value || undefined })} /></Field>
      <div className="flex items-end pb-1"><button type="button" className={buttonClass} onClick={() => setDetails(!details)}>{details ? 'Thu gọn chi tiết' : 'Bổ sung chi tiết và mục tiêu'}</button></div>
      {details && <>
        <Field label="Trạng thái thực hiện"><select className={inputClass} value={draft.workStatus} onChange={event => patch({ workStatus: event.target.value as RDProject['workStatus'] })}>{Object.entries(WORK_STATUSES).filter(([key]) => key !== 'ARCHIVED' || hasPermission(user, 'RND_ARCHIVE') || draft.workStatus === 'ARCHIVED').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Giai đoạn sản phẩm" hint="Bản đầu chưa mở xác nhận Sẵn sàng triển khai / Đã kiểm chứng."><select className={inputClass} value={draft.productStage} onChange={event => patch({ productStage: event.target.value as RDProject['productStage'] })}>{Object.entries(STAGES).map(([key, label]) => <option key={key} value={key} disabled={key === 'READY' || key === 'VALIDATED'}>{label}</option>)}</select></Field>
        <Field label="Nhu cầu / đối tượng khách hàng" wide><textarea className={inputClass} rows={2} value={draft.targetCustomer || ''} onChange={event => patch({ targetCustomer: event.target.value })} /></Field>
        <Field label="Tiêu chí nghiệm thu" wide><textarea className={inputClass} rows={3} value={draft.acceptanceCriteria} onChange={event => patch({ acceptanceCriteria: event.target.value })} /></Field>
        <Field label="Mục tiêu liên kết" wide><select multiple className={`${inputClass} min-h-28`} value={draft.goalIds} onChange={event => patch({ goalIds: Array.from(event.target.selectedOptions, (option: HTMLOptionElement) => option.value) })}>{(state.rdGoals || []).filter(goal => goal.status !== 'ARCHIVED' || draft.goalIds.includes(goal.id)).map(goal => <option key={goal.id} value={goal.id}>{goal.periodKey} · {goal.title}</option>)}</select><span className="text-xs font-normal text-slate-500">Có thể chọn nhiều mục tiêu. Máy tính: giữ Ctrl hoặc ⌘ khi chọn.</span></Field>
        <Field label="Nhãn chung" hint="Phân cách bằng dấu phẩy."><input className={inputClass} value={draft.tags.join(', ')} onChange={event => patch({ tags: event.target.value.split(',').map(tag => tag.trim()) })} placeholder="Truyền thông, đào tạo đội ngũ…" /></Field>
        <Field label="Ngày bắt đầu"><input className={inputClass} type="date" value={draft.startDate || ''} onChange={event => patch({ startDate: event.target.value || undefined })} /></Field>
        <Field label="Quyết định / bước tiếp theo" wide><textarea className={inputClass} rows={2} value={draft.nextDecision || ''} onChange={event => patch({ nextDecision: event.target.value })} /></Field>
        <Field label="Ngày kiểm tra lại" hint="Dự án ở trạng thái Chờ phải có người phụ trách và ngày kiểm tra lại."><input className={inputClass} type="date" required={draft.workStatus === 'WAITING'} value={draft.followUpDate || ''} onChange={event => patch({ followUpDate: event.target.value || undefined })} /></Field>
        <Field label="Giờ công dự kiến"><input className={inputClass} type="number" min="0" step="0.5" value={draft.estimatedHours ?? ''} onChange={event => patch({ estimatedHours: numberOrEmpty(event.target.value) })} /></Field>
        <Field label="Trần chi dự kiến (VND)"><input className={inputClass} type="number" min="0" step="1" value={draft.plannedBudgetVnd ?? ''} onChange={event => patch({ plannedBudgetVnd: numberOrEmpty(event.target.value) })} /></Field>
        <Field label="Chi phí R&D nhập tay (VND)" hint="Chỉ chi phí riêng cho R&D; tránh nhập lại chi phí đã ghi ở sự kiện."><input className={inputClass} type="number" min="0" step="1" value={draft.actualCostVnd ?? ''} onChange={event => patch({ actualCostVnd: numberOrEmpty(event.target.value) })} /></Field>
        <div className="space-y-3 sm:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">Tài liệu và dữ liệu liên kết</h3><button type="button" className={buttonClass} onClick={() => patch({ links: [...draft.links, { kind: 'URL', entityId: '', label: '', url: '' }] })}><Plus size={14} />Thêm liên kết</button></div>
          <p className="text-xs text-slate-500">Liên kết chỉ để tham khảo; không tạo phiếu kho, xuất kho hoặc chi phí.</p>
          {draft.links.map((link, index) => <div key={index} className="space-y-2 rounded-xl border border-slate-200 p-3"><div className="flex items-center gap-2"><select aria-label={`Loại liên kết ${index + 1}`} className={inputClass} value={link.kind} onChange={event => updateLink(index, { kind: event.target.value as RDLink['kind'], entityId: '', url: undefined })}>{Object.entries(LINK_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><button type="button" aria-label="Bỏ liên kết" className="rounded-lg p-2 text-red-600" onClick={() => patch({ links: draft.links.filter((_, position) => position !== index) })}><Trash2 size={17} /></button></div>
            {link.kind === 'URL' ? <><input aria-label="Tên tài liệu" className={inputClass} placeholder="Tên tài liệu" value={link.label || ''} onChange={event => updateLink(index, { label: event.target.value })} /><input aria-label="Địa chỉ tài liệu" className={inputClass} type="url" required placeholder="https://…" value={link.url || ''} onChange={event => updateLink(index, { url: event.target.value })} /></> : <select aria-label="Bản ghi liên kết" className={inputClass} required value={link.entityId} onChange={event => updateLink(index, { entityId: event.target.value })}><option value="">Chọn bản ghi</option>{link.entityId && !linkOptions(state, link.kind).some(option => option.id === link.entityId) && <option value={link.entityId}>Bản ghi đã bị xóa / không còn trong dữ liệu</option>}{linkOptions(state, link.kind).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>}
          </div>)}
        </div>
      </>}
    </fieldset><SaveFooter busy={busy} error={error} onClose={onClose} onReload={onReload} />
  </form></Modal>;
}

const dateTimeInput = (value?: string) => {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T17:00`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Date(parsed.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
};

export function TaskEditor({ state, user, initial, projectId, onSave, onClose, onReload }: SharedProps & { initial?: RDTask; projectId?: string }) {
  const [draft, setDraft] = useState<RDTask>(() => initial ? { ...initial, collaboratorIds: [...initial.collaboratorIds], evidenceLinks: [...initial.evidenceLinks] } : { id: uid('task'), createdAt: new Date().toISOString(), projectId: projectId || '', title: '', collaboratorIds: [], status: 'TODO', expectedOutput: '', evidenceLinks: [] });
  const [evidence, setEvidence] = useState(draft.evidenceLinks.join('\n'));
  const { busy, error, save } = useSave(onSave, onClose);
  const patch = (value: Partial<RDTask>) => setDraft(previous => ({ ...previous, ...value }));
  const submit = () => {
    const accepted = draft.status === 'DONE'
      ? (!initial?.acceptedAt ? { acceptedByUserId: user.id, acceptedAt: new Date().toISOString() } : {})
      : { acceptedByUserId: undefined, acceptedAt: undefined };
    void save({ kind: 'task', record: { ...draft, evidenceLinks: lines(evidence), ...accepted } });
  };
  return <Modal title={initial ? 'Cập nhật công việc' : 'Giao công việc'} onClose={onClose} busy={busy}><form onSubmit={event => { event.preventDefault(); submit(); }}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field label="Tên công việc *" wide><input autoFocus required className={inputClass} value={draft.title} onChange={event => patch({ title: event.target.value })} /></Field>
      <Field label="Dự án *" wide><select className={inputClass} required value={draft.projectId} onChange={event => patch({ projectId: event.target.value })}><option value="">Chọn dự án</option>{draft.projectId && !(state.rdProjects || []).some(project => project.id === draft.projectId) && <option value={draft.projectId}>Dự án không còn trong dữ liệu</option>}{(state.rdProjects || []).filter(project => project.workStatus !== 'ARCHIVED' || project.id === draft.projectId).map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></Field>
      <Field label="Một người chịu trách nhiệm *"><EmployeeSelect employees={state.employees} value={draft.ownerEmployeeId} required onChange={value => patch({ ownerEmployeeId: value || undefined })} /></Field>
      <Field label="Hạn bàn giao (giờ Việt Nam) *"><input className={inputClass} required type="datetime-local" value={dateTimeInput(draft.dueAt)} onChange={event => patch({ dueAt: rdDateTimeLocalToIso(event.target.value) })} /></Field>
      <Field label="Đầu ra cần bàn giao *" wide><textarea className={inputClass} required rows={2} value={draft.expectedOutput} onChange={event => patch({ expectedOutput: event.target.value })} /></Field>
      <Field label="Trạng thái" hint="Chờ nghiệm thu là đã bàn giao; Hoàn thành cần người có quyền xác nhận."><select className={inputClass} value={draft.status} onChange={event => patch({ status: event.target.value as RDTask['status'] })}>{Object.entries(TASK_STATUSES).filter(([key]) => key !== 'DONE' || hasPermission(user, 'RND_APPROVE') || draft.status === 'DONE').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Giờ công dự kiến"><input className={inputClass} type="number" min="0" step="0.5" value={draft.estimatedHours ?? ''} onChange={event => patch({ estimatedHours: numberOrEmpty(event.target.value) })} /></Field>
      <Field label="Người phối hợp" wide><select className={`${inputClass} min-h-24`} multiple value={draft.collaboratorIds} onChange={event => patch({ collaboratorIds: Array.from(event.target.selectedOptions, (option: HTMLOptionElement) => option.value) })}>{state.employees.filter(employee => !employee.inactive || draft.collaboratorIds.includes(employee.id)).map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></Field>
      <Field label="Vướng mắc / đang chờ ai, điều gì" wide><textarea className={inputClass} rows={2} required={draft.status === 'BLOCKED'} value={draft.blocker || ''} onChange={event => patch({ blocker: event.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!draft.waitingForResponse} onChange={event => patch({ waitingForResponse: event.target.checked })} />Đang chờ phản hồi, cần kiểm tra lại</label>
      {draft.waitingForResponse && <><Field label="Người theo dõi phản hồi *"><EmployeeSelect employees={state.employees} value={draft.followUpOwnerEmployeeId} required onChange={value => patch({ followUpOwnerEmployeeId: value || undefined })} /></Field><Field label="Ngày giờ kiểm tra lại *"><input className={inputClass} required type="datetime-local" value={dateTimeInput(draft.followUpAt)} onChange={event => patch({ followUpAt: rdDateTimeLocalToIso(event.target.value) })} /></Field></>}
      <Field label="Ghi chú kết quả bàn giao" wide hint="Khi bàn giao hoặc nghiệm thu, cần ghi chú kết quả hoặc liên kết minh chứng."><textarea className={inputClass} rows={3} value={draft.submissionNote || ''} onChange={event => patch({ submissionNote: event.target.value })} /></Field>
      <Field label="Liên kết minh chứng (mỗi dòng một URL)" wide><textarea className={inputClass} rows={3} placeholder="https://…" value={evidence} onChange={event => setEvidence(event.target.value)} /></Field>
      {draft.acceptedAt && <p className="text-xs text-emerald-700 sm:col-span-2">Đã có xác nhận nghiệm thu trong lịch sử công việc.</p>}
    </fieldset><SaveFooter busy={busy} error={error} onClose={onClose} onReload={onReload} />
  </form></Modal>;
}
