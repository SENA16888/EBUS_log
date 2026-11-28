import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Event } from '../types';

type Session = NonNullable<Event['session']>;
type ScheduleItem = { date: string; sessions: Session[] };
const sessions: { value: Session; label: string }[] = [
  { value: 'MORNING', label: 'Sáng' },
  { value: 'AFTERNOON', label: 'Chiều' },
  { value: 'EVENING', label: 'Tối' }
];

export const EventScheduleEditor: React.FC<{
  schedule: ScheduleItem[];
  canEdit: boolean;
  onSave: (schedule: ScheduleItem[]) => void;
}> = ({ schedule, canEdit, onSave }) => {
  const [draft, setDraft] = useState<ScheduleItem[] | null>(null);
  const [newDate, setNewDate] = useState('');
  const [error, setError] = useState('');
  const editing = canEdit && draft !== null;
  const rows = editing ? draft : schedule;
  const cancel = () => { setDraft(null); setNewDate(''); setError(''); };
  const save = () => {
    if (!editing) return;
    if (newDate) {
      setError('Bấm “Thêm ngày” để đưa ngày mới vào lịch trước khi lưu.');
      return;
    }
    if (!draft.length || draft.some(item => !item.date || !item.sessions.length)) {
      setError('Chọn ít nhất một ngày triển khai và một buổi cho mỗi ngày.');
      return;
    }
    if (new Set(draft.map(item => item.date)).size !== draft.length) {
      setError('Ngày triển khai bị trùng. Vui lòng chọn mỗi ngày một lần.');
      return;
    }
    onSave([...draft].sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
      ...item, sessions: sessions.filter(option => item.sessions.includes(option.value)).map(option => option.value)
    })));
    cancel();
  };

  return (
    <div className="md:col-span-3 rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h5 className="text-xs font-bold text-slate-600 uppercase">Ngày & buổi triển khai</h5>
        {canEdit && !editing && <button type="button" onClick={() => setDraft(schedule.map(item => ({ ...item, sessions: [...item.sessions] })))} className="flex items-center gap-1 text-sm font-bold text-blue-600"><Pencil size={14} /> Chỉnh sửa lịch</button>}
      </div>
      {rows.map((item, index) => (
        <div key={editing ? index : item.date} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3">
          {editing ? <input type="date" aria-label={`Ngày triển khai ${index + 1}`} className="border rounded-lg p-2 text-sm" value={item.date} onChange={e => setDraft(draft.map((row, i) => i === index ? { ...row, date: e.target.value } : row))} /> : <span className="text-sm font-semibold text-slate-700 mr-auto">{new Date(`${item.date}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</span>}
          {sessions.map(option => {
            const active = item.sessions.includes(option.value);
            return <button type="button" key={option.value} disabled={!editing} aria-pressed={active} onClick={() => setDraft(draft!.map((row, i) => i === index ? { ...row, sessions: active ? row.sessions.filter(value => value !== option.value) : [...row.sessions, option.value] } : row))} className={`px-3 py-1 rounded text-sm ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{option.label}</button>;
          })}
          {editing && <button type="button" aria-label={`Xóa ngày ${item.date}`} onClick={() => setDraft(draft.filter((_, i) => i !== index))} className="p-2 text-red-500"><Trash2 size={16} /></button>}
        </div>
      ))}
      {!rows.length && <p className="text-sm text-slate-500">Chưa có ngày triển khai.</p>}
      {editing && <>
        <div className="flex flex-wrap gap-2">
          <input type="date" aria-label="Ngày triển khai mới" value={newDate} onChange={e => setNewDate(e.target.value)} className="border rounded-lg p-2 text-sm" />
          <button type="button" disabled={!newDate} onClick={() => {
            if (draft.some(item => item.date === newDate)) { setError('Ngày này đã có trong lịch triển khai.'); return; }
            setDraft([...draft, { date: newDate, sessions: ['MORNING'] }]); setNewDate(''); setError('');
          }} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-50 text-blue-600 font-bold text-sm disabled:opacity-50"><Plus size={16} /> Thêm ngày</button>
        </div>
        <p className="text-xs text-slate-500">Lịch mới sẽ cập nhật phần chọn ngày và ca. Các phân công nhân sự đã có giữ nguyên; hãy rà soát nếu đổi lịch.</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={cancel} className="px-4 py-2 text-sm font-bold text-slate-500">Hủy</button>
          <button type="button" onClick={save} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold">Lưu lịch triển khai</button>
        </div>
      </>}
    </div>
  );
}
