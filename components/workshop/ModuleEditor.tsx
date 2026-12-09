import React, { useMemo, useState } from 'react';
import { Eye, Globe2, Lock, Plus, Trash2 } from 'lucide-react';
import type { StandardModule, StandardModuleResource, StandardModuleResourceKind } from '../../types';
import { uid } from '../../services/workshop/catalog';
import { Button, Field, inputClass, SaveBar, Section, TextArea, TextInput, UrlInput, useSaveShortcut } from './ui';

const KINDS: StandardModuleResourceKind[] = ['PDF', 'DOC', 'SHEET', 'SLIDE', 'FOLDER', 'ZIP', 'VIDEO', 'IMAGE', 'MODEL', 'LINK'];

interface Props {
  module: StandardModule;
  canEdit: boolean;
  onSave: (module: StandardModule) => void;
  onDelete: (module: StandardModule) => void;
  onPreview: (module: StandardModule) => void;
  onDirtyChange: (dirty: boolean) => void;
}

/** Danh sách cặp nhãn/giá trị nhỏ (chỉ số, lộ trình tuổi, nhóm phụ trách). */
function ListEditor<T extends { id: string }>({ items, onChange, blank, columns, ro, addLabel }: {
  items: T[]; onChange: (items: T[]) => void; blank: () => T; ro: boolean; addLabel: string;
  columns: { key: keyof T; label: string; wide?: boolean; area?: boolean }[];
}) {
  return (
    <div className="space-y-2">
      {items.map(item => (
        <div key={item.id} className="flex items-start gap-2">
          {columns.map(col => {
            const props = { value: String(item[col.key] ?? ''), disabled: ro, placeholder: col.label, 'aria-label': col.label,
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(items.map(i => i.id === item.id ? { ...i, [col.key]: e.target.value } : i)) };
            return col.area ? <textarea key={String(col.key)} rows={2} {...props} className={`${inputClass} flex-[3]`} />
              : <input key={String(col.key)} {...props} className={`${inputClass} ${col.wide ? 'flex-[2]' : 'flex-1'}`} />;
          })}
          {!ro ? <button onClick={() => onChange(items.filter(i => i.id !== item.id))} className="mt-1 rounded p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label="Xóa"><Trash2 size={15} /></button> : null}
        </div>
      ))}
      {!ro ? <Button variant="ghost" icon={Plus} onClick={() => onChange([...items, blank()])}>{addLabel}</Button> : null}
    </div>
  );
}

export const ModuleEditor: React.FC<Props> = ({ module, canEdit, onSave, onDelete, onPreview, onDirtyChange }) => {
  const [draft, setDraft] = useState<StandardModule>(module);
  const dirty = JSON.stringify(draft) !== JSON.stringify(module);
  React.useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  const set = (patch: Partial<StandardModule>) => setDraft(prev => ({ ...prev, ...patch }));
  const save = React.useCallback(() => { if (dirty) onSave(draft); }, [dirty, draft, onSave]);
  useSaveShortcut(canEdit && dirty, save);
  const ro = !canEdit;

  const groups = useMemo(() => Array.from(new Set(draft.resources.map(r => r.group))), [draft.resources]);
  const updateResource = (id: string, patch: Partial<StandardModuleResource>) => set({ resources: draft.resources.map(r => r.id === id ? { ...r, ...patch } : r) });
  const addResource = (group = groups[0] || 'Tài liệu') => set({ resources: [...draft.resources, { id: uid('res'), group, code: '', title: '', description: '', url: '', kind: 'PDF', audience: 'INTERNAL', version: '' }] });
  const publicCount = draft.resources.filter(r => r.audience === 'PUBLIC').length;

  return (
    <div className="space-y-5 pb-6">
      <datalist id="module-groups">{groups.map(g => <option key={g} value={g} />)}</datalist>
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded bg-[#F3C53C] px-2 py-0.5 text-xs font-bold text-slate-900">{draft.code}</span>
            <input value={draft.name} onChange={e => set({ name: e.target.value })} disabled={ro} placeholder="Tên module"
              className="mt-2 w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-2xl font-extrabold text-slate-900 outline-none hover:border-slate-200 focus:border-emerald-700" />
            <input value={draft.subtitle} onChange={e => set({ subtitle: e.target.value })} disabled={ro} placeholder="Mô tả một dòng"
              className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-slate-600 outline-none hover:border-slate-200 focus:border-emerald-700" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon={Eye} onClick={() => onPreview(draft)}>Xem như trên web</Button>
            {canEdit ? <Button icon={Trash2} variant="danger" onClick={() => onDelete(module)}>Xóa</Button> : null}
          </div>
        </div>
        <label className="mt-4 flex w-fit cursor-pointer items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <input type="checkbox" checked={draft.published} disabled={ro} onChange={e => set({ published: e.target.checked })} className="h-4 w-4 accent-[#1E5A48]" />
          <span className="font-semibold text-slate-800">Hiện module trên web công khai</span>
          <span className="text-slate-500">({publicCount}/{draft.resources.length} tài liệu được công khai)</span>
        </label>
      </div>

      <Section title="Định danh và trạng thái">
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Phiên bản"><TextInput value={draft.version} onChange={e => set({ version: e.target.value })} disabled={ro} /></Field>
          <Field label="Giai đoạn"><TextInput value={draft.stage} onChange={e => set({ stage: e.target.value })} disabled={ro} placeholder="Pilot nội bộ, Đã nghiệm thu…" /></Field>
          <Field label="Chủ đề" className="md:col-span-2"><TextInput value={draft.topic} onChange={e => set({ topic: e.target.value })} disabled={ro} /></Field>
          <Field label="Lưu ý trạng thái (hiện trên web)" className="md:col-span-4"><TextArea rows={2} value={draft.statusNote} onChange={e => set({ statusNote: e.target.value })} disabled={ro} /></Field>
          <Field label="Câu hỏi trung tâm" className="md:col-span-4"><TextInput value={draft.drivingQuestion} onChange={e => set({ drivingQuestion: e.target.value })} disabled={ro} /></Field>
          <Field label="Giới thiệu" className="md:col-span-4"><TextArea rows={4} value={draft.summary} onChange={e => set({ summary: e.target.value })} disabled={ro} /></Field>
          <Field label="Ảnh bìa" className="md:col-span-2"><UrlInput preview value={draft.coverUrl} onChange={v => set({ coverUrl: v })} disabled={ro} /></Field>
          <Field label="Thư mục module (Drive)" className="md:col-span-2"><UrlInput value={draft.folderUrl} onChange={v => set({ folderUrl: v })} disabled={ro} /></Field>
          <Field label="Ảnh minh họa (mỗi dòng một URL, không dùng ảnh có mặt trẻ khi chưa được phép)" className="md:col-span-4">
            <TextArea rows={3} value={draft.galleryUrls.join('\n')} disabled={ro} onChange={e => set({ galleryUrls: e.target.value.split('\n').map(s => s.trim()).filter(Boolean) })} />
          </Field>
        </div>
      </Section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Chỉ số nổi bật" hint="Hiện thành dãy số lớn ở đầu trang module.">
          <ListEditor ro={ro} items={draft.facts} onChange={facts => set({ facts })} addLabel="Thêm chỉ số"
            blank={() => ({ id: uid('fact'), label: '', value: '' })} columns={[{ key: 'value', label: 'Giá trị' }, { key: 'label', label: 'Nhãn', wide: true }]} />
        </Section>
        <Section title="Nhóm phụ trách" hint="Chỉ dùng nội bộ, không đưa lên web.">
          <ListEditor ro={ro} items={draft.team} onChange={team => set({ team })} addLabel="Thêm người"
            blank={() => ({ id: uid('team'), role: '', name: '' })} columns={[{ key: 'role', label: 'Vai trò' }, { key: 'name', label: 'Tên', wide: true }]} />
        </Section>
      </div>

      <Section title="Lộ trình theo độ tuổi">
        <ListEditor ro={ro} items={draft.ageBands} onChange={ageBands => set({ ageBands })} addLabel="Thêm lộ trình"
          blank={() => ({ id: uid('age'), label: '', title: '', description: '' })}
          columns={[{ key: 'label', label: 'Tuổi' }, { key: 'title', label: 'Tên lộ trình', wide: true }, { key: 'description', label: 'Mô tả', area: true }]} />
      </Section>

      <Section title="An toàn khi tổ chức" hint="Mỗi dòng một lưu ý.">
        <TextArea rows={4} value={draft.safetyNotes.join('\n')} disabled={ro} onChange={e => set({ safetyNotes: e.target.value.split('\n').filter(s => s.trim()) })} />
      </Section>

      <Section title={`Tài liệu (${draft.resources.length})`} hint="Chọn Công khai cho tài liệu giáo viên được tải từ web; file Drive cũng phải chia sẻ “Bất kỳ ai có liên kết”."
        actions={canEdit ? <Button icon={Plus} onClick={() => addResource()}>Thêm tài liệu</Button> : null}>
        <div className="space-y-6">
          {groups.map(group => (
            <div key={group}>
              <h4 className="mb-2 text-xs font-bold text-slate-500">{group}</h4>
              <div className="space-y-2">
                {draft.resources.filter(r => r.group === group).map(r => (
                  <div key={r.id} className={`grid gap-2 rounded-lg border p-3 md:grid-cols-[110px_1fr_1fr_auto] ${r.audience === 'PUBLIC' ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
                    <input value={r.code} disabled={ro} onChange={e => updateResource(r.id, { code: e.target.value })} placeholder="Mã" className={`${inputClass} font-mono text-xs`} aria-label="Mã" />
                    <input value={r.title} disabled={ro} onChange={e => updateResource(r.id, { title: e.target.value })} placeholder="Tên tài liệu" className={`${inputClass} font-semibold`} aria-label="Tên" />
                    <UrlInput value={r.url} onChange={v => updateResource(r.id, { url: v })} disabled={ro} />
                    <div className="flex items-center gap-1">
                      <button disabled={ro} onClick={() => updateResource(r.id, { audience: r.audience === 'PUBLIC' ? 'INTERNAL' : 'PUBLIC' })}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold ${r.audience === 'PUBLIC' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {r.audience === 'PUBLIC' ? <><Globe2 size={13} />Công khai</> : <><Lock size={13} />Nội bộ</>}
                      </button>
                      {canEdit ? <button onClick={() => set({ resources: draft.resources.filter(x => x.id !== r.id) })} className="rounded p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label="Xóa tài liệu"><Trash2 size={15} /></button> : null}
                    </div>
                    <input value={r.description} disabled={ro} onChange={e => updateResource(r.id, { description: e.target.value })} placeholder="Mô tả ngắn" className={`${inputClass} md:col-span-2`} aria-label="Mô tả" />
                    <div className="flex gap-2 md:col-span-2">
                      <input list="module-groups" value={r.group} disabled={ro} onChange={e => updateResource(r.id, { group: e.target.value })} placeholder="Nhóm" className={inputClass} aria-label="Nhóm" />
                      <select value={r.kind} disabled={ro} onChange={e => updateResource(r.id, { kind: e.target.value as StandardModuleResourceKind })} className={`${inputClass} w-28`} aria-label="Loại">{KINDS.map(k => <option key={k}>{k}</option>)}</select>
                      <input value={r.version} disabled={ro} onChange={e => updateResource(r.id, { version: e.target.value })} placeholder="Bản" className={`${inputClass} w-20`} aria-label="Phiên bản" />
                    </div>
                  </div>
                ))}
              </div>
              {canEdit ? <Button variant="ghost" icon={Plus} className="mt-1" onClick={() => addResource(group)}>Thêm vào “{group}”</Button> : null}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Ghi chú nội bộ"><TextArea rows={4} value={draft.internalNote} onChange={e => set({ internalNote: e.target.value })} disabled={ro} /></Section>
      {canEdit ? <SaveBar dirty={dirty} onSave={save} onDiscard={() => setDraft(module)} /> : null}
    </div>
  );
};
