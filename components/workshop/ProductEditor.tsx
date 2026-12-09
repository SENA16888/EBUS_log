import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Eye, Plus, Trash2 } from 'lucide-react';
import type { WorkshopBomLine, WorkshopMaterial, WorkshopProduct, WorkshopStep } from '../../types';
import {
  formatQty, isTool, parseQty, productIssues, renumberSteps, sortSteps, STATUS_TONE, uid,
  WORKSHOP_LEVELS, WORKSHOP_SCOPES, WORKSHOP_STATUSES
} from '../../services/workshop/catalog';
import { Button, Field, inputClass, SaveBar, Section, TextArea, TextInput, UrlInput, useSaveShortcut } from './ui';

interface Props {
  product: WorkshopProduct;
  materials: WorkshopMaterial[];
  topics: string[];
  canEdit: boolean;
  onSave: (product: WorkshopProduct) => void;
  onDelete: (product: WorkshopProduct) => void;
  onPreview: (product: WorkshopProduct) => void;
  onDirtyChange: (dirty: boolean) => void;
}

export const ProductEditor: React.FC<Props> = ({ product, materials, topics, canEdit, onSave, onDelete, onPreview, onDirtyChange }) => {
  const [draft, setDraft] = useState<WorkshopProduct>(product);
  const dirty = JSON.stringify(draft) !== JSON.stringify(product);
  React.useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  const materialsByCode = useMemo(() => new Map(materials.map(m => [m.code, m])), [materials]);
  const issues = useMemo(() => productIssues(draft, materialsByCode), [draft, materialsByCode]);
  const blocking = issues.filter(issue => issue.level === 'block');
  const set = (patch: Partial<WorkshopProduct>) => setDraft(prev => ({ ...prev, ...patch }));
  const save = React.useCallback(() => { if (dirty) onSave({ ...draft, steps: renumberSteps(sortSteps(draft.steps)) }); }, [dirty, draft, onSave]);
  useSaveShortcut(canEdit && dirty, save);

  const setStatus = (status: WorkshopProduct['status']) => {
    if (status === 'Đã duyệt' && blocking.length && !confirm(`Hồ sơ còn ${blocking.length} mục thiếu:\n- ${blocking.map(i => i.text).join('\n- ')}\n\nVẫn đánh dấu "Đã duyệt"?`)) return;
    set({ status });
  };

  // ----- Định mức -----
  const updateLine = (id: string, patch: Partial<WorkshopBomLine>) => set({ bom: draft.bom.map(line => line.id === id ? { ...line, ...patch } : line) });
  const addLine = () => set({ bom: [...draft.bom, { id: uid('bom'), materialCode: '', quantity: 1, scope: '1 sản phẩm', shareCount: null, prepNote: '' }] });
  const removeLine = (id: string) => set({ bom: draft.bom.filter(line => line.id !== id) });

  // ----- Các bước -----
  const steps = sortSteps(draft.steps);
  const updateStep = (id: string, patch: Partial<WorkshopStep>) => set({ steps: draft.steps.map(step => step.id === id ? { ...step, ...patch } : step) });
  const addStep = () => set({ steps: [...steps, { id: uid(`${draft.code}-B`), order: steps.length + 1, title: '', content: '', imageUrl: '', videoUrl: '', docUrl: '' }] });
  const moveStep = (index: number, delta: number) => {
    const next = [...steps];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    set({ steps: renumberSteps(next) });
  };
  const removeStep = (id: string) => set({ steps: renumberSteps(steps.filter(step => step.id !== id)) });

  const materialOptionsId = `materials-${draft.code}`;
  const ro = !canEdit;

  return (
    <div className="space-y-5 pb-6">
      <datalist id={materialOptionsId}>{materials.map(m => <option key={m.code} value={m.code}>{m.name}{m.unit ? ` (${m.unit})` : ''}</option>)}</datalist>
      <datalist id="workshop-topics">{topics.map(t => <option key={t} value={t} />)}</datalist>

      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded bg-[#F3C53C] px-2 py-0.5 text-xs font-bold text-slate-900">{draft.code}</span>
            <input value={draft.name} onChange={e => set({ name: e.target.value })} disabled={ro} placeholder="Tên sản phẩm"
              className="mt-2 w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-2xl font-extrabold text-slate-900 outline-none hover:border-slate-200 focus:border-emerald-700 disabled:hover:border-transparent" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon={Eye} onClick={() => onPreview(draft)}>Xem như trên web</Button>
            {canEdit ? <Button icon={Trash2} variant="danger" onClick={() => onDelete(product)}>Xóa</Button> : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Trạng thái">
          <span className="mr-1 text-xs font-semibold text-slate-500">Trạng thái</span>
          {WORKSHOP_STATUSES.map(status => (
            <button key={status} role="radio" aria-checked={draft.status === status} disabled={ro} onClick={() => setStatus(status)}
              className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset transition ${draft.status === status ? STATUS_TONE[status] + ' ring-2' : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50'}`}>
              {status}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-400">{draft.status === 'Đã duyệt' ? 'Sẽ xuất hiện trên web công khai ở lần phát hành tới.' : 'Chỉ sản phẩm "Đã duyệt" được đưa lên web.'}</span>
        </div>
        {issues.length ? (
          <ul className="mt-4 grid gap-1.5 rounded-lg bg-orange-50 p-3 text-sm sm:grid-cols-2">
            {issues.map((issue, i) => (
              <li key={i} className={`flex items-start gap-2 ${issue.level === 'block' ? 'text-orange-900' : 'text-orange-700'}`}>
                <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{issue.text}
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 size={16} aria-hidden="true" />Hồ sơ đủ thông tin để duyệt.</p>}
      </div>

      <Section title="Thông tin sản phẩm" hint="Tương ứng các cột A–H của tab Sản phẩm.">
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Album / Chủ đề" className="md:col-span-2"><TextInput list="workshop-topics" value={draft.topic} onChange={e => set({ topic: e.target.value })} disabled={ro} /></Field>
          <Field label="Thời lượng (phút)"><TextInput type="number" min={0} value={draft.durationMinutes ?? ''} onChange={e => set({ durationMinutes: e.target.value ? Number(e.target.value) : null })} disabled={ro} /></Field>
          <Field label="Mức độ">
            <select value={draft.level} onChange={e => set({ level: e.target.value })} disabled={ro} className={inputClass}>
              <option value="">Chọn…</option>{WORKSHOP_LEVELS.map(l => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Mô tả ngắn" hint="1–2 câu: trẻ làm gì và quan sát được gì." className="md:col-span-3">
            <TextArea rows={4} value={draft.summary} onChange={e => set({ summary: e.target.value })} disabled={ro} />
          </Field>
          <Field label="CTV phụ trách"><TextInput value={draft.owner} onChange={e => set({ owner: e.target.value })} disabled={ro} /></Field>
        </div>
      </Section>

      <Section title="Liên kết" hint="Mỗi ô chỉ chứa một URL. Kiểm tra quyền xem bằng tài khoản người nhận.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Ảnh bìa (URL)"><UrlInput preview value={draft.coverUrl} onChange={v => set({ coverUrl: v })} disabled={ro} /></Field>
          <Field label="Video hướng dẫn (URL)"><UrlInput value={draft.videoUrl} onChange={v => set({ videoUrl: v })} disabled={ro} /></Field>
          <Field label="Thư mục ảnh (Drive)"><UrlInput value={draft.photosFolderUrl} onChange={v => set({ photosFolderUrl: v })} disabled={ro} /></Field>
          <Field label="Thiết kế (Drive)"><UrlInput value={draft.designFolderUrl} onChange={v => set({ designFolderUrl: v })} disabled={ro} /></Field>
          <Field label="Tài liệu khác (URL)" className="md:col-span-2"><UrlInput value={draft.docUrl} onChange={v => set({ docUrl: v })} disabled={ro} /></Field>
        </div>
      </Section>

      <Section title={`Định mức (${draft.bom.length})`} hint="Mỗi cặp mã sản phẩm – mã vật dụng chỉ ghi một dòng. Gõ mã hoặc tên để chọn từ danh mục."
        actions={canEdit ? <Button icon={Plus} onClick={addLine}>Thêm dòng</Button> : null}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold text-slate-500">
                <th className="w-36 px-5 py-2">Mã vật dụng</th><th className="px-2 py-2">Vật dụng</th><th className="w-24 px-2 py-2">Số lượng</th>
                <th className="w-16 px-2 py-2">Đơn vị</th><th className="w-32 px-2 py-2">Tính cho</th><th className="w-20 px-2 py-2">Trẻ dùng chung</th>
                <th className="px-2 py-2">Ghi chú chuẩn bị</th><th className="w-10 px-2" />
              </tr>
            </thead>
            <tbody>
              {draft.bom.map(line => {
                const material = materialsByCode.get(line.materialCode);
                return (
                  <tr key={line.id} className="border-b border-slate-50 align-top">
                    <td className="px-5 py-1.5"><input list={materialOptionsId} value={line.materialCode} disabled={ro}
                      onChange={e => updateLine(line.id, { materialCode: e.target.value.trim().toUpperCase() })}
                      className={`${inputClass} py-1.5 font-mono text-xs ${line.materialCode && !material ? 'border-orange-300 bg-orange-50' : ''}`} /></td>
                    <td className="px-2 py-2.5 text-slate-800">{material ? <>{material.name}{isTool(material.code) ? <span className="ml-1 text-xs text-slate-400">dụng cụ</span> : null}</> : <span className="text-orange-600">Chưa có trong danh mục</span>}</td>
                    <td className="px-2 py-1.5"><input defaultValue={formatQty(line.quantity)} key={line.id + line.quantity} disabled={ro}
                      onBlur={e => updateLine(line.id, { quantity: parseQty(e.target.value) })} className={`${inputClass} py-1.5 text-right`} /></td>
                    <td className="px-2 py-2.5 text-slate-500">{material?.unit || '—'}</td>
                    <td className="px-2 py-1.5"><select value={line.scope} disabled={ro} onChange={e => updateLine(line.id, { scope: e.target.value as WorkshopBomLine['scope'] })} className={`${inputClass} py-1.5`}>{WORKSHOP_SCOPES.map(s => <option key={s}>{s}</option>)}</select></td>
                    <td className="px-2 py-1.5"><input type="number" min={1} value={line.shareCount ?? ''} disabled={ro || line.scope !== '1 nhóm'}
                      onChange={e => updateLine(line.id, { shareCount: e.target.value ? Number(e.target.value) : null })} className={`${inputClass} py-1.5`} /></td>
                    <td className="px-2 py-1.5"><textarea rows={1} value={line.prepNote} disabled={ro} onChange={e => updateLine(line.id, { prepNote: e.target.value })}
                      className={`${inputClass} min-h-[34px] py-1.5 text-xs`} /></td>
                    <td className="px-2 py-1.5">{canEdit ? <button onClick={() => removeLine(line.id)} className="rounded p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label="Xóa dòng"><Trash2 size={15} /></button> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!draft.bom.length ? <p className="px-5 py-6 text-center text-sm text-slate-400">Chưa có định mức. Thêm từng vật tư, dụng cụ cần cho sản phẩm.</p> : null}
        </div>
      </Section>

      <Section title={`Các bước (${steps.length})`} hint="Mỗi bước một thao tác, ghi kèm số phút trong tên bước, ví dụ “Cắt bốn mặt (7 phút)”."
        actions={canEdit ? <Button icon={Plus} onClick={addStep}>Thêm bước</Button> : null}>
        <ol className="space-y-4">
          {steps.map((step, index) => (
            <li key={step.id} className="grid gap-4 rounded-lg border border-slate-200 p-4 md:grid-cols-[44px_1fr]">
              <div className="flex items-center gap-1 md:flex-col">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E5A48] text-base font-extrabold text-white">{step.order}</span>
                {canEdit ? <>
                  <button disabled={index === 0} onClick={() => moveStep(index, -1)} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Lên"><ArrowUp size={15} /></button>
                  <button disabled={index === steps.length - 1} onClick={() => moveStep(index, 1)} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Xuống"><ArrowDown size={15} /></button>
                  <button onClick={() => removeStep(step.id)} className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label="Xóa bước"><Trash2 size={15} /></button>
                </> : null}
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Tên bước" className="md:col-span-3"><TextInput value={step.title} onChange={e => updateStep(step.id, { title: e.target.value })} disabled={ro} /></Field>
                <Field label="Nội dung thực hiện" className="md:col-span-3"><TextArea rows={3} value={step.content} onChange={e => updateStep(step.id, { content: e.target.value })} disabled={ro} /></Field>
                <Field label="Ảnh minh họa"><UrlInput preview value={step.imageUrl} onChange={v => updateStep(step.id, { imageUrl: v })} disabled={ro} /></Field>
                <Field label="Video"><UrlInput value={step.videoUrl} onChange={v => updateStep(step.id, { videoUrl: v })} disabled={ro} /></Field>
                <Field label="Tài liệu / thiết kế"><UrlInput value={step.docUrl} onChange={v => updateStep(step.id, { docUrl: v })} disabled={ro} /></Field>
              </div>
            </li>
          ))}
        </ol>
        {!steps.length ? <p className="py-6 text-center text-sm text-slate-400">Chưa có bước nào. Đánh số từ 1, mỗi dòng một thao tác.</p> : null}
      </Section>

      <Section title="Ghi chú nội bộ" hint="Không hiển thị trên web. Ghi rõ phần còn thiếu khi chọn “Cần bổ sung”.">
        <TextArea rows={5} value={draft.internalNote} onChange={e => set({ internalNote: e.target.value })} disabled={ro} />
      </Section>

      {canEdit ? <SaveBar dirty={dirty} onSave={save} onDiscard={() => setDraft(product)} /> : null}
    </div>
  );
};
