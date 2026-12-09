import React, { useMemo, useState } from 'react';
import { ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { WorkshopMaterial, WorkshopProduct } from '../../types';
import { isUrl, MATERIAL_CATEGORIES, matches, nextCode } from '../../services/workshop/catalog';
import { Button, inputClass } from './ui';

interface Props {
  materials: WorkshopMaterial[];
  products: WorkshopProduct[];
  canEdit: boolean;
  onChange: (materials: WorkshopMaterial[]) => void;
}

const Cell: React.FC<{ value: string; onCommit: (value: string) => void; disabled: boolean; className?: string; area?: boolean; list?: string }> = ({ value, onCommit, disabled, className = '', area, list }) => {
  const props = {
    defaultValue: value, disabled, list,
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.target.value.trim() !== value) onCommit(e.target.value.trim()); },
    className: `w-full rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none hover:border-slate-200 focus:border-emerald-700 focus:bg-white disabled:hover:border-transparent ${className}`
  };
  return area ? <textarea key={value} rows={1} {...props} /> : <input key={value} {...props} />;
};

export const MaterialsTable: React.FC<Props> = ({ materials, products, canEdit, onChange }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Tất cả');
  const [onlyUsed, setOnlyUsed] = useState(false);
  const usage = useMemo(() => {
    const map = new Map<string, string[]>();
    products.forEach(p => p.bom.forEach(line => map.set(line.materialCode, [...(map.get(line.materialCode) || []), p.code])));
    return map;
  }, [products]);
  const categories = ['Tất cả', ...Array.from(new Set([...MATERIAL_CATEGORIES, ...materials.map(m => m.category).filter(Boolean)]))];
  const visible = materials.filter(m => (category === 'Tất cả' || m.category === category) && (!onlyUsed || usage.has(m.code))
    && matches(query, m.code, m.name, m.spec, m.buyPlace));
  const update = (code: string, patch: Partial<WorkshopMaterial>) => onChange(materials.map(m => m.code === code ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m));
  const add = (prefix: 'DV-VT' | 'DV-DC') => {
    const code = nextCode(prefix, materials.map(m => m.code));
    onChange([...materials, { id: code, code, name: prefix === 'DV-DC' ? 'Dụng cụ mới' : 'Vật tư mới', category: prefix === 'DV-DC' ? 'Dụng cụ dùng chung' : 'Vật tư cơ bản', unit: '', spec: '', buyUrl: '', buyPlace: '', imageUrl: '', internalNote: '' }]);
    setQuery(code);
  };
  const remove = (material: WorkshopMaterial) => {
    const used = usage.get(material.code);
    if (used?.length) { alert(`${material.code} đang dùng trong định mức của ${used.join(', ')}. Gỡ khỏi định mức trước khi xóa.`); return; }
    if (confirm(`Xóa ${material.code} – ${material.name} khỏi danh mục?`)) onChange(materials.filter(m => m.code !== material.code));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <datalist id="material-categories">{MATERIAL_CATEGORIES.map(c => <option key={c} value={c} />)}</datalist>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
        <label className="flex min-w-[240px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-emerald-700">
          <Search size={16} className="text-slate-400" aria-hidden="true" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm theo mã, tên, quy cách, nơi mua…" className="w-full text-sm outline-none" />
        </label>
        <select value={category} onChange={e => setCategory(e.target.value)} className={`${inputClass} w-auto`} aria-label="Phân loại">{categories.map(c => <option key={c}>{c}</option>)}</select>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={onlyUsed} onChange={e => setOnlyUsed(e.target.checked)} className="accent-[#1E5A48]" />Đang dùng trong định mức</label>
        {canEdit ? <div className="flex gap-2"><Button icon={Plus} onClick={() => add('DV-VT')}>Vật tư DV-VT</Button><Button icon={Plus} onClick={() => add('DV-DC')}>Dụng cụ DV-DC</Button></div> : null}
      </div>
      <p className="px-4 pt-3 text-xs text-slate-500">Bấm vào ô để sửa, rời ô để lưu. Chỉ cấp mã mới khi chưa có; kiểm tra quy cách, đơn vị sử dụng và link mua trước khi ghi định mức. Đang hiện {visible.length}/{materials.length}.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs font-semibold text-slate-500">
              <th className="w-28 px-4 py-2">Mã</th><th className="w-64 px-2 py-2">Tên vật tư / dụng cụ</th><th className="w-40 px-2 py-2">Phân loại</th>
              <th className="w-20 px-2 py-2">Đơn vị</th><th className="px-2 py-2">Quy cách</th><th className="w-56 px-2 py-2">Link mua</th>
              <th className="w-28 px-2 py-2">Nơi mua</th><th className="w-48 px-2 py-2">Ghi chú nội bộ</th><th className="w-24 px-2 py-2">Dùng trong</th><th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {visible.map(m => {
              const used = usage.get(m.code) || [];
              const missing = !m.unit || !m.spec;
              return (
                <tr key={m.code} className={`border-b border-slate-50 align-top ${missing ? 'bg-orange-50/40' : ''}`}>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700">{m.code}</td>
                  <td className="px-1 py-1"><Cell value={m.name} disabled={!canEdit} onCommit={name => update(m.code, { name })} className="font-semibold" /></td>
                  <td className="px-1 py-1"><Cell value={m.category} list="material-categories" disabled={!canEdit} onCommit={category => update(m.code, { category })} /></td>
                  <td className="px-1 py-1"><Cell value={m.unit} disabled={!canEdit} onCommit={unit => update(m.code, { unit })} className={!m.unit ? 'border-orange-200' : ''} /></td>
                  <td className="px-1 py-1"><Cell area value={m.spec} disabled={!canEdit} onCommit={spec => update(m.code, { spec })} /></td>
                  <td className="px-1 py-1">
                    <div className="flex items-center"><Cell value={m.buyUrl} disabled={!canEdit} onCommit={buyUrl => update(m.code, { buyUrl })} className="truncate text-xs" />
                      {isUrl(m.buyUrl) ? <a href={m.buyUrl} target="_blank" rel="noreferrer" className="p-1 text-slate-400 hover:text-slate-700" aria-label="Mở link mua"><ExternalLink size={14} /></a> : null}</div>
                  </td>
                  <td className="px-1 py-1"><Cell value={m.buyPlace} disabled={!canEdit} onCommit={buyPlace => update(m.code, { buyPlace })} /></td>
                  <td className="px-1 py-1"><Cell area value={m.internalNote} disabled={!canEdit} onCommit={internalNote => update(m.code, { internalNote })} className="text-xs text-slate-500" /></td>
                  <td className="px-2 py-2.5 text-xs text-slate-500" title={used.join(', ')}>{used.length ? `${used.length} SP` : '—'}</td>
                  <td className="px-2 py-2">{canEdit ? <button onClick={() => remove(m)} className="rounded p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label={`Xóa ${m.code}`}><Trash2 size={15} /></button> : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
