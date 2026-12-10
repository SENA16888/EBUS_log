import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Download, ExternalLink, Eye, EyeOff, Globe, ImageOff, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { Event, UserAccount, WebJourney } from '../types';
import { hasPermission } from '../services/accessControl';
import { journeyFromEvent, journeyStage, LEGACY_WEB_JOURNEYS, normalizeJourney, todayInVietnam, WEB_JOURNEY_CATEGORIES, WEBSITE_ORIGIN } from '../services/websiteJourneys';
import { deleteWebJourney, importLegacyWebJourneys, loadWebJourneys, saveWebJourney } from '../services/websiteJourneysPersistence';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
const primaryClass = `${buttonClass} !border-indigo-600 !bg-indigo-600 !text-white hover:!bg-indigo-700`;
const categoryLabel = (key: string) => WEB_JOURNEY_CATEGORIES.find(item => item.key === key)?.label || key;
const formatDay = (value: string) => value ? value.split('-').reverse().join('/') : '';
const dateRange = (j: Pick<WebJourney, 'startDate' | 'endDate'>) =>
  !j.startDate ? 'Chưa có ngày' : j.endDate && j.endDate !== j.startDate ? `${formatDay(j.startDate)} – ${formatDay(j.endDate)}` : formatDay(j.startDate);
const newId = () => `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

type Filter = 'upcoming' | 'past' | 'hidden';
const emptyDraft = (): Partial<WebJourney> => ({ id: newId(), category: 'school', published: true });

interface Props {
  currentUser: UserAccount;
  events: Event[];
}

export const WebsiteManager: React.FC<Props> = ({ currentUser, events }) => {
  const canEdit = hasPermission(currentUser, 'WEBSITE_EDIT');
  const [journeys, setJourneys] = useState<WebJourney[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [draft, setDraft] = useState<Partial<WebJourney> | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const today = todayInVietnam();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    loadWebJourneys()
      .then(rows => { if (!cancelled) setJourneys(rows); })
      .catch(err => { if (!cancelled) setError(`Không tải được dữ liệu website: ${err?.message || err}`); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const visible = useMemo(() => journeys
    .filter(j => filter === 'hidden' ? !j.published : j.published && journeyStage(j, today) === filter)
    .sort((a, b) => filter === 'upcoming'
      ? (a.startDate || '9999').localeCompare(b.startDate || '9999')
      : (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate) || a.title.localeCompare(b.title, 'vi')),
  [journeys, filter, today]);

  const counts = useMemo(() => ({
    upcoming: journeys.filter(j => j.published && journeyStage(j, today) === 'upcoming').length,
    past: journeys.filter(j => j.published && journeyStage(j, today) === 'past').length,
    hidden: journeys.filter(j => !j.published).length
  }), [journeys, today]);

  const linkableEvents = useMemo(() => [...events]
    .filter(event => event.startDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 200), [events]);
  const missingLegacy = LEGACY_WEB_JOURNEYS.filter(item => !journeys.some(j => j.id === item.id)).length;
  const linkedEvent = draft?.eventId ? events.find(event => event.id === draft.eventId) : undefined;
  const eventDrift = linkedEvent && draft && (
    (journeyFromEvent(linkedEvent).startDate !== (draft.startDate || '')) || (journeyFromEvent(linkedEvent).endDate !== (draft.endDate || '')));

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { setNotice(await task()); } catch (err: any) { setError(err?.message || String(err)); } finally { setBusy(false); }
  };

  const update = (patch: Partial<WebJourney>) => setDraft(previous => ({ ...previous, ...patch }));

  const pickEvent = (eventId: string) => {
    const event = events.find(item => item.id === eventId);
    if (!event) return;
    const existing = journeys.find(j => j.id === `event-${event.id}`);
    if (existing) { setDraft(existing); return; }
    setDraft(previous => ({ ...previous, ...journeyFromEvent(event), title: previous?.title || event.name }));
  };

  const save = () => draft && run(async () => {
    const saved = await saveWebJourney(draft);
    setJourneys(previous => [...previous.filter(j => j.id !== saved.id), saved]);
    setDraft(null);
    return saved.published ? `Đã đăng "${saved.title}" lên website.` : `Đã lưu "${saved.title}" (đang ẩn trên website).`;
  });

  const togglePublished = (journey: WebJourney) => run(async () => {
    const saved = await saveWebJourney({ ...journey, published: !journey.published });
    setJourneys(previous => previous.map(j => j.id === saved.id ? saved : j));
    return saved.published ? `Đã hiện "${saved.title}" trên website.` : `Đã ẩn "${saved.title}" khỏi website.`;
  });

  const remove = (journey: WebJourney) => {
    if (!confirm(`Xóa hẳn "${journey.title}" khỏi website? Muốn tạm ẩn thì dùng nút Ẩn.`)) return;
    run(async () => {
      await deleteWebJourney(journey.id);
      setJourneys(previous => previous.filter(j => j.id !== journey.id));
      if (draft?.id === journey.id) setDraft(null);
      return `Đã xóa "${journey.title}".`;
    });
  };

  const importLegacy = () => run(async () => {
    const added = await importLegacyWebJourneys(new Set(journeys.map(j => j.id)));
    setJourneys(previous => [...previous, ...added]);
    setFilter('past');
    return `Đã nhập ${added.length} điểm cũ từ trang Hành trình.`;
  });

  const preview = draft ? normalizeJourney(draft) : null;

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="mb-1 text-xs font-bold uppercase tracking-widest text-indigo-600">Website einsteinbus.vn</div>
        <h1 className="text-2xl font-bold text-slate-900">Hành trình</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Điểm <b>sắp tới</b> hiện ở khối "Điểm dừng tiếp theo" trên trang chủ; điểm <b>đã đi</b> hiện ở trang Hành trình. Thay đổi lên web ngay, không cần sửa code.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className={buttonClass} href={`${WEBSITE_ORIGIN}/case-studies.html`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Xem trên web</a>
        <button className={buttonClass} disabled={loading} onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Tải lại</button>
        {canEdit && missingLegacy > 0 && !loading && !error && <button className={buttonClass} disabled={busy} onClick={importLegacy}><Download size={16} />Nhập {missingLegacy} điểm cũ</button>}
        {canEdit && <button className={primaryClass} disabled={busy} onClick={() => setDraft(emptyDraft())}><Plus size={16} />Thêm điểm</button>}
      </div>
    </header>

    {error && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {notice && <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(340px,1fr)]">
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          {([['upcoming', 'Sắp tới'], ['past', 'Đã đi'], ['hidden', 'Đang ẩn']] as [Filter, string][]).map(([key, label]) =>
            <button key={key} onClick={() => setFilter(key)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === key ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{label} ({counts[key]})</button>)}
        </div>
        <div className="divide-y divide-slate-100">
          {visible.map(j => <div key={j.id} className={`flex gap-3 p-3 ${draft?.id === j.id ? 'bg-indigo-50' : ''}`}>
            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
              {j.coverImageUrl ? <img src={j.coverImageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <ImageOff size={20} className="m-auto mt-5 text-slate-300" />}
            </div>
            <button className="min-w-0 flex-1 text-left" onClick={() => setDraft(j)} disabled={!canEdit}>
              <p className="truncate font-semibold text-slate-900">{j.title}</p>
              <p className="text-xs text-slate-500">{categoryLabel(j.category)} · {dateRange(j)}{j.locationLabel ? ` · ${j.locationLabel}` : ''}</p>
              <p className="mt-1 flex flex-wrap gap-2 text-xs">
                {j.eventId && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">Gắn sự kiện elog</span>}
                {j.albumUrl ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">Có album</span> : filter === 'past' && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">Chưa có album</span>}
              </p>
            </button>
            {canEdit && <div className="flex shrink-0 items-start gap-1">
              <button title={j.published ? 'Ẩn khỏi web' : 'Hiện trên web'} aria-label={j.published ? 'Ẩn khỏi web' : 'Hiện trên web'} className={buttonClass} disabled={busy} onClick={() => togglePublished(j)}>{j.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              <button title="Xóa" aria-label="Xóa" className={buttonClass} disabled={busy} onClick={() => remove(j)}><Trash2 size={16} /></button>
            </div>}
          </div>)}
          {!visible.length && <div className="px-5 py-12 text-center text-sm text-slate-500">
            <Globe size={32} className="mx-auto mb-3 text-slate-300" />
            {loading ? 'Đang tải…' : filter === 'upcoming' ? 'Chưa có điểm sắp tới. Bấm "Thêm điểm" và chọn sự kiện để báo lên web.' : 'Không có mục nào.'}
          </div>}
        </div>
      </section>

      {draft && canEdit ? <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between"><h2 className="font-bold">{journeys.some(j => j.id === draft.id) ? 'Sửa điểm hành trình' : 'Thêm điểm hành trình'}</h2><button aria-label="Đóng" className={buttonClass} onClick={() => setDraft(null)}><X size={16} /></button></div>

        {!journeys.some(j => j.id === draft.id) && <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700"><CalendarClock size={14} className="mr-1 inline" />Lấy từ sự kiện elog (không bắt buộc)</span>
          <select className={inputClass} value={draft.eventId || ''} onChange={event => pickEvent(event.target.value)}>
            <option value="">— Không gắn sự kiện —</option>
            {linkableEvents.map(event => <option key={event.id} value={event.id}>{formatDay(event.startDate.slice(0, 10))} · {event.name}</option>)}
          </select>
          <span className="mt-1 block text-xs text-slate-500">Chỉ lấy tên, địa điểm, ngày và ảnh bìa. Khách hàng, giá, nhân sự không bao giờ đưa lên web.</span>
        </label>}
        {eventDrift && <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Ngày của sự kiện trong elog đã đổi.<button className={buttonClass} onClick={() => update({ startDate: journeyFromEvent(linkedEvent!).startDate, endDate: journeyFromEvent(linkedEvent!).endDate })}>Cập nhật ngày</button></div>}

        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Tên hiển thị trên web *</span><input className={inputClass} value={draft.title || ''} onChange={e => update({ title: e.target.value })} placeholder="VD: Tiểu học Nguyễn Siêu" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Loại điểm đến</span><select className={inputClass} value={draft.category || 'school'} onChange={e => update({ category: e.target.value as WebJourney['category'] })}>{WEB_JOURNEY_CATEGORIES.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Địa điểm</span><input className={inputClass} value={draft.locationLabel || ''} onChange={e => update({ locationLabel: e.target.value })} placeholder="VD: Hà Đông, Hà Nội" /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Từ ngày</span><input type="date" className={inputClass} value={draft.startDate || ''} onChange={e => update({ startDate: e.target.value })} /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Đến ngày</span><input type="date" className={inputClass} value={draft.endDate || ''} min={draft.startDate || undefined} onChange={e => update({ endDate: e.target.value })} /></label>
        </div>
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Mô tả ngắn</span><textarea rows={3} maxLength={400} className={inputClass} value={draft.description || ''} onChange={e => update({ description: e.target.value })} placeholder="Một câu về chương trình tại điểm này" /></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Link ảnh bìa (https)</span><input className={inputClass} value={draft.coverImageUrl || ''} onChange={e => update({ coverImageUrl: e.target.value })} placeholder="https://…/anh.jpg" />
          {draft.coverImageUrl && !preview?.coverImageUrl && <span className="mt-1 block text-xs text-rose-600">Link không hợp lệ — cần bắt đầu bằng https://</span>}</label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Link album Google Drive</span><input className={inputClass} value={draft.albumUrl || ''} onChange={e => update({ albumUrl: e.target.value })} placeholder="https://drive.google.com/drive/folders/…" />
          {draft.albumUrl && !preview?.albumUrl && <span className="mt-1 block text-xs text-rose-600">Link không hợp lệ — cần bắt đầu bằng https://</span>}
          <span className="mt-1 block text-xs text-slate-500">Nhớ đặt thư mục Drive ở chế độ "Bất kỳ ai có đường liên kết đều xem được". Web hiện nút "Xem album ảnh".</span></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.published === true} onChange={e => update({ published: e.target.checked })} />Hiện trên website</label>
        {preview?.coverImageUrl && <img src={preview.coverImageUrl} alt="Ảnh bìa" className="max-h-48 w-full rounded-lg object-cover" />}
        <div className="flex justify-end gap-2"><button className={buttonClass} onClick={() => setDraft(null)}>Hủy</button><button className={primaryClass} disabled={busy || !draft.title?.trim() || Boolean(draft.albumUrl?.trim() && !preview?.albumUrl) || Boolean(draft.coverImageUrl?.trim() && !preview?.coverImageUrl)} onClick={save}><Save size={16} />Lưu</button></div>
      </section> : <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
        {canEdit ? 'Chọn một điểm để sửa, hoặc bấm "Thêm điểm".' : 'Bạn chỉ có quyền xem. Cần quyền "Thêm/sửa nội dung đăng lên website" để chỉnh.'}
      </section>}
    </div>
  </div>;
};
