import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CreditCard, History, Pencil, Plus, Printer, RefreshCw, RotateCcw, ScanBarcode, Search, Share2, X } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { Printing3dAction, Printing3dCard, Printing3dEntry, Printing3dPeriod, UserAccount } from '../types';
import { hasPermission } from '../services/accessControl';
import { generatePrintingBarcode, isPrintingBarcode, normalizePrintingBarcode, printing3dExpiry, printing3dStatus } from '../services/printing3dService';
import { findPrinting3dCard, loadPrinting3dCards, loadPrinting3dHistory, preparePrinting3dShare, savePrinting3dAction } from '../services/printing3dPersistence';
import { Printing3dShareDialog } from './Printing3dShareDialog';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
const primaryClass = `${buttonClass} !border-indigo-600 !bg-indigo-600 !text-white hover:!bg-indigo-700`;
const formatNumber = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const formatTime = (value?: string | null) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value)) : 'Chưa có';
const searchText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const statusNames = { ACTIVE: 'Còn hạn', EXPIRED: 'Hết hạn', UNACTIVATED: 'Chưa kích hoạt' };
const entryNames: Record<Printing3dEntry['kind'], string> = { ISSUE: 'Phát hành thẻ', PROFILE: 'Sửa thông tin', RENEW: 'Thu tiền gia hạn', PRINT: 'Ghi nhận in', RESET: 'Reset cho người mới' };

function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current) JsBarcode(ref.current, value, { format: 'CODE128', width: 1.5, height: 45, displayValue: true, fontSize: 14, margin: 12 });
  }, [value]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} className="mx-auto h-20 max-w-full" />;
}

function printBarcodes(cards: Printing3dCard[]) {
  const labels = cards.map(card => {
    if (!isPrintingBarcode(card.barcode)) throw new Error('Thẻ có barcode không hợp lệ, chưa thể in.');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, card.barcode, { format: 'CODE128', width: 2, height: 65, displayValue: false, margin: 16 });
    // Barcodes are validated numeric identifiers. No member details are printed.
    return `<section>${svg.outerHTML}<div>${card.barcode}</div></section>`;
  }).join('');
  const popup = window.open('', '_blank', 'width=850,height=650');
  if (!popup) throw new Error('Trình duyệt đang chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.');
  popup.opener = null;
  popup.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Barcode thẻ in 3D</title><style>
    @page{size:A4;margin:10mm}body{font-family:Arial,sans-serif;margin:0}main{display:flex;flex-wrap:wrap;gap:4mm}section{width:60mm;height:25mm;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;break-inside:avoid;background:white;color:black}svg{width:58mm;height:18mm}section div{font-size:10pt;letter-spacing:1px}aside{padding:16px;background:#eef2ff;margin-bottom:16px}button{padding:8px 20px;cursor:pointer}@media print{aside{display:none}}
    </style></head><body><aside><button id="print">In barcode</button> Tem 60 × 25 mm · In ở tỷ lệ 100%, tắt đầu/chân trang của trình duyệt.</aside><main>${labels}</main></body></html>`);
  popup.document.close();
  popup.document.getElementById('print')?.addEventListener('click', () => popup.print());
  popup.focus();
}

function Status({ card, now }: { card: Printing3dCard; now: Date }) {
  const status = printing3dStatus(card, now);
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : status === 'EXPIRED' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{statusNames[status]}</span>;
}

type Editor = { kind: Printing3dAction['kind']; card?: Printing3dCard };

export function Printing3dManager({ currentUser }: { currentUser: UserAccount }) {
  const [cards, setCards] = useState<Printing3dCard[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [history, setHistory] = useState<Printing3dEntry[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [allHistory, setAllHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [scanError, setScanError] = useState('');
  const [scan, setScan] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [checked, setChecked] = useState<string[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [shareState, setShareState] = useState<{ barcode: string; card: Printing3dCard | null; loading: boolean; error: string } | null>(null);
  const shareBusy = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const scanInput = useRef<HTMLInputElement>(null);
  const lookupSequence = useRef(0);
  const canEdit = hasPermission(currentUser, 'PRINTING3D_EDIT');
  const canReset = hasPermission(currentUser, 'PRINTING3D_RESET');
  const ready = loaded && !loading && !loadError;
  const selected = cards.find(card => card.id === selectedId);

  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30000); return () => window.clearInterval(timer); }, []);
  useEffect(() => () => { lookupSequence.current++; }, []);
  useEffect(() => {
    let disposed = false;
    setLoading(true); setLoadError('');
    loadPrinting3dCards(currentUser).then(next => {
      if (!disposed) { setCards(next); setLoaded(true); }
    }).catch(() => { if (!disposed) setLoadError('Chưa tải được danh sách thẻ từ máy chủ. Kiểm tra kết nối và quyền truy cập rồi tải lại.'); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [currentUser, reloadKey]);

  useEffect(() => {
    let disposed = false;
    setHistory([]); setHistoryError('');
    if (!selectedId) { setHistoryLoading(false); return; }
    setHistoryLoading(true);
    loadPrinting3dHistory(selectedId, currentUser).then(entries => { if (!disposed) setHistory(entries); })
      .catch(() => { if (!disposed) setHistoryError('Chưa tải được lịch sử. Bấm Tải lại để thử lại.'); })
      .finally(() => { if (!disposed) setHistoryLoading(false); });
    return () => { disposed = true; };
  }, [selectedId, selected?.version, currentUser, reloadKey]);

  const visible = useMemo(() => cards.filter(card => {
    const query = searchText(filter.trim());
    return (!query || searchText(`${card.barcode} ${card.memberName} ${card.parentPhone}`).includes(query)) &&
      (statusFilter === 'ALL' || printing3dStatus(card, now) === statusFilter);
  }).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || a.barcode.localeCompare(b.barcode)), [cards, filter, statusFilter, now]);
  const summary = useMemo(() => ({
    active: cards.filter(card => printing3dStatus(card, now) === 'ACTIVE').length,
    expired: cards.filter(card => printing3dStatus(card, now) === 'EXPIRED').length,
    unactivated: cards.filter(card => printing3dStatus(card, now) === 'UNACTIVATED').length
  }), [cards, now]);
  const entries = selected ? history.filter(entry => allHistory || entry.membershipId === selected.membershipId) : [];
  const openCard = async (id: string) => {
    const request = ++lookupSequence.current;
    setLookupLoading(true); setSelectedId(''); setAllHistory(false); setScanError(''); setNotice('');
    try {
      const fresh = await findPrinting3dCard(id, currentUser);
      if (request !== lookupSequence.current) return false;
      if (!fresh) { setScanError(`Không tìm thấy thẻ ${id}. Kiểm tra mã hoặc phát hành thẻ mới.`); return false; }
      setCards(previous => [...previous.filter(card => card.id !== fresh.id), fresh]);
      setSelectedId(fresh.id); setNow(new Date()); return true;
    } catch (cause) {
      if (request === lookupSequence.current) setScanError(isPrintingBarcode(id) ? 'Chưa tra cứu được thẻ từ máy chủ. Kiểm tra kết nối rồi quét lại.' : (cause as Error).message);
      return false;
    } finally { if (request === lookupSequence.current) setLookupLoading(false); }
  };
  const save = async (action: Printing3dAction) => {
    const result = await savePrinting3dAction(action, currentUser);
    setCards(previous => [...previous.filter(card => card.id !== result.card.id), result.card]);
    setSelectedId(result.card.id); setAllHistory(false); setEditor(null); setNow(new Date());
    setNotice(`${entryNames[action.kind]} thành công. Dữ liệu đã được lưu.`);
    scanInput.current?.focus();
  };
  const print = (items: Printing3dCard[]) => {
    try { printBarcodes(items); setScanError(''); } catch (cause) { setScanError((cause as Error).message); }
  };
  const openShare = async (barcode: string) => {
    if (shareBusy.current) return;
    shareBusy.current = true;
    setShareState({ barcode, card: null, loading: true, error: '' });
    try {
      const card = await preparePrinting3dShare(barcode, currentUser);
      setCards(previous => [...previous.filter(item => item.id !== card.id), card]);
      setShareState({ barcode, card, loading: false, error: '' });
    } catch (cause) { setShareState({ barcode, card: null, loading: false, error: cause instanceof Error ? cause.message : 'Chưa chuẩn bị được liên kết. Vui lòng thử lại.' }); }
    finally { shareBusy.current = false; }
  };

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><div className="mb-1 text-xs font-bold uppercase tracking-widest text-indigo-600">Einstein House · 3D Printing Club</div><h1 className="text-2xl font-bold text-slate-900">Thành viên in 3D</h1><p className="mt-1 text-sm text-slate-500">Quản lý thẻ, gia hạn và nhựa đã sử dụng của từng thành viên.</p></div>
      <div className="flex gap-2"><button className={buttonClass} disabled={loading} onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Tải lại</button>{canEdit && <button className={primaryClass} disabled={!ready} onClick={() => setEditor({ kind: 'ISSUE' })}><Plus size={16} />Phát hành thẻ</button>}</div>
    </header>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[
      ['Thẻ đã phát hành', cards.length, 'text-indigo-700'], ['Đang còn hạn', summary.active, 'text-emerald-700'], ['Đã hết hạn', summary.expired, 'text-rose-700'], ['Chờ kích hoạt', summary.unactivated, 'text-slate-700']
    ].map(([title, count, color]) => <div key={title} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{title}</p><p className={`mt-1 text-3xl font-bold ${color}`}>{loaded ? count : '—'}</p></div>)}</div>
    {loadError && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-700">{loadError}</div>}
    {notice && <div role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">{notice}</div>}
    <form onSubmit={async event => {
      event.preventDefault();
      if (lookupLoading) return;
      const barcode = normalizePrintingBarcode(scan);
      if (await openCard(barcode)) setScan('');
      scanInput.current?.focus(); scanInput.current?.select();
    }} className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
      <label htmlFor="printing3d-scan" className="mb-2 flex items-center gap-2 font-semibold text-indigo-900"><ScanBarcode size={20} />Quét barcode để mở thẻ</label>
      <div className="flex gap-2"><input ref={scanInput} id="printing3d-scan" autoFocus autoComplete="off" inputMode="numeric" className={inputClass} placeholder="Quét hoặc nhập số barcode rồi nhấn Enter" value={scan} onChange={event => setScan(event.target.value)} /><button className={`${primaryClass} shrink-0`} disabled={!ready || !scan.trim() || lookupLoading} type="submit">{lookupLoading ? 'Đang tra…' : 'Tra cứu'}</button></div>
      <p className="mt-2 text-xs text-indigo-700">Đặt con trỏ vào ô này trước khi quét. Máy quét USB/Bluetooth hoạt động như bàn phím, kết thúc bằng Enter.</p>
      {scanError && <p role="alert" className="mt-2 text-sm text-rose-700">{scanError}</p>}
    </form>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.4fr)]">
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white">
        <div className="space-y-3 border-b border-slate-100 p-4"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">Danh sách thẻ ({visible.length})</h2><button className={buttonClass} disabled={!checked.length} onClick={() => print(cards.filter(card => checked.includes(card.id)))}><Printer size={15} />In ({checked.length})</button></div>
          <div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Tìm thẻ" className={`${inputClass} !pl-9`} value={filter} onChange={event => setFilter(event.target.value)} placeholder="Tên, SĐT bố mẹ hoặc barcode" /></div>
          <div className="flex items-center gap-3"><select aria-label="Lọc trạng thái" className={inputClass} value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="ALL">Tất cả trạng thái</option>{Object.entries(statusNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select><label className="flex shrink-0 items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={visible.length > 0 && visible.every(card => checked.includes(card.id))} onChange={event => setChecked(previous => event.target.checked ? [...new Set([...previous, ...visible.map(card => card.id)])] : previous.filter(id => !visible.some(card => card.id === id)))} />Chọn tất cả</label></div>
        </div>
        <div className="max-h-[650px] overflow-y-auto divide-y divide-slate-100">{visible.map(card => <div key={card.id} className={`flex items-start gap-2 p-3 ${selectedId === card.id ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
          <input className="mt-2" type="checkbox" aria-label={`Chọn in ${card.barcode}`} checked={checked.includes(card.id)} onChange={event => setChecked(previous => event.target.checked ? [...previous, card.id] : previous.filter(id => id !== card.id))} />
          <button className="min-w-0 flex-1 text-left" onClick={() => openCard(card.id)}><div className="flex flex-wrap items-center justify-between gap-2"><p className="break-words font-semibold text-slate-900">{card.memberName || 'Chưa nhập tên'}</p><Status card={card} now={now} /></div><p className="mt-1 text-xs tracking-wide text-slate-500">{card.barcode}</p><div className="mt-2 flex flex-wrap justify-between gap-1 text-xs"><span className="font-semibold text-indigo-700">Còn {formatNumber(card.balanceGrams)}g</span><span className="text-slate-500">{card.expiresAt ? `Hết hạn ${formatTime(card.expiresAt)}` : 'Chưa thu tiền kích hoạt'}</span></div></button>
        </div>)}{!visible.length && <div className="px-5 py-12 text-center text-slate-500"><CreditCard size={32} className="mx-auto mb-3 text-slate-300" />{loading ? 'Đang tải thẻ…' : cards.length ? 'Không có thẻ phù hợp bộ lọc.' : 'Chưa phát hành thẻ nào. Bấm Phát hành thẻ để bắt đầu.'}</div>}</div>
      </section>
      {selected ? <section className="min-w-0 space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-slate-400">Thông tin thành viên hiện tại</p><h2 className="mt-1 break-words text-xl font-bold">{selected.memberName || 'Chưa nhập tên'}</h2><p className="mt-1 text-sm text-slate-500">SĐT bố mẹ: {selected.parentPhone || 'Chưa nhập'}</p></div><Status card={selected} now={now} /></div>
          <Barcode value={selected.barcode} />
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">{[['Nhựa còn lại', `${formatNumber(selected.balanceGrams)}g`], ['Đã sử dụng', `${formatNumber(selected.usedGrams)}g`], ['Tổng lần in', formatNumber(selected.printCount)]].map(([label, value]) => <div key={label}><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words text-lg font-bold text-indigo-800">{value}</p></div>)}</div>
          <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">{[['Phát hành thẻ', formatTime(selected.issuedAt)], ['Bắt đầu người dùng hiện tại', formatTime(selected.assignedAt)], ['Mua / kích hoạt lần đầu', formatTime(selected.purchasedAt)], ['Hết hạn lúc (giờ Việt Nam)', formatTime(selected.expiresAt)]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl>
          {printing3dStatus(selected, now) === 'EXPIRED' && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Thẻ đã hết hạn. {formatNumber(selected.balanceGrams)}g còn dư được giữ lại và cộng tiếp khi cùng người dùng gia hạn. Cần gia hạn để tiếp tục in.</p>}
          <div className="mt-4 flex flex-wrap gap-2">{canEdit && <><button className={primaryClass} disabled={!ready || printing3dStatus(selected, now) !== 'ACTIVE' || selected.balanceGrams <= 0} onClick={() => setEditor({ kind: 'PRINT', card: selected })}><Plus size={16} />Ghi nhận in</button><button className={buttonClass} disabled={!ready} onClick={() => setEditor({ kind: 'RENEW', card: selected })}><RefreshCw size={15} />Thu tiền / Gia hạn</button><button className={buttonClass} disabled={!ready} onClick={() => setEditor({ kind: 'PROFILE', card: selected })}><Pencil size={15} />Thông tin</button></>}<button className={buttonClass} onClick={() => print([selected])}><Printer size={15} />In barcode</button>{canReset && <button className={`${buttonClass} !text-rose-700`} disabled={!ready} onClick={() => setEditor({ kind: 'RESET', card: selected })}><RotateCcw size={15} />Reset thẻ</button>}</div>
          {canEdit && <button className={`${buttonClass} mt-3 !border-indigo-200 !text-indigo-700`} disabled={!ready || shareBusy.current} onClick={() => void openShare(selected.barcode)}><Share2 size={16} />Gửi thẻ / Zalo</button>}
          <p className="mt-3 text-xs leading-relaxed text-slate-500">Mỗi lần thu tiền gia hạn cấp 1.000g. Gia hạn sớm nối tiếp hạn cũ; gia hạn sau khi hết hạn tính từ lúc thu tiền. Thẻ in chỉ có barcode và số barcode.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-bold"><History size={17} />Lịch sử thẻ</h3><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={allHistory} onChange={event => setAllHistory(event.target.checked)} />Gồm cả người dùng trước</label></div>
          {historyError && <p role="alert" className="mt-3 text-rose-700">{historyError}</p>}
          {historyLoading ? <p className="py-8 text-center text-slate-500">Đang tải lịch sử…</p> : !entries.length ? <p className="py-8 text-center text-slate-500">{historyError ? 'Lịch sử chưa khả dụng.' : 'Chưa có lịch sử.'}</p> : <div className="mt-3 max-h-[560px] space-y-3 overflow-y-auto">{entries.map(entry => <article key={entry.id} className="rounded-lg border border-slate-100 p-3"><div className="flex flex-wrap justify-between gap-1"><h4 className="font-semibold text-slate-800">{entryNames[entry.kind]}</h4><time className="text-xs text-slate-500">{formatTime(entry.occurredAt)}</time></div>
            {entry.kind === 'PRINT' && <p className="mt-1 text-sm">{formatNumber(entry.grams!)}g nhựa · {entry.printCount} lần in · Còn {formatNumber(entry.balanceAfterGrams)}g</p>}
            {entry.kind === 'RENEW' && <><p className="mt-1 text-sm font-medium text-emerald-700">+1.000g · Đã thu {formatNumber(entry.amountVnd!)}đ · {entry.period === 'MONTH' ? '1 tháng lịch' : '30 ngày'}</p><p className="mt-1 text-xs text-slate-500">Kỳ hạn: {formatTime(entry.startsAt)} → {formatTime(entry.expiresAt)} · Số dư {formatNumber(entry.balanceAfterGrams)}g</p></>}
            {entry.kind === 'RESET' && <p className="mt-1 text-sm text-rose-700">Người trước: {entry.previousMembership?.memberName || 'Chưa nhập tên'} · Đã đặt lại {formatNumber(entry.previousMembership?.balanceGrams || 0)}g về 0g và xóa hạn dùng.</p>}
            {entry.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{entry.note}</p>}<p className="mt-2 text-xs text-slate-400">{entry.memberName || 'Chưa nhập tên'} · Ghi bởi {entry.actor.name}{entry.membershipId !== selected.membershipId ? ' · Người dùng trước' : ''}</p>
          </article>)}</div>}
        </div>
      </section> : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500"><ScanBarcode size={40} className="mx-auto mb-4 text-indigo-300" /><h2 className="font-semibold text-slate-700">Quét hoặc chọn một thẻ</h2><p className="mt-2 text-sm">Thông tin thành viên, hạn dùng, nhựa còn lại và lịch sử in sẽ hiển thị tại đây.</p></div>}
    </div>
    {editor && <CardEditor editor={editor} onClose={() => { setEditor(null); scanInput.current?.focus(); }} onSave={save} />}
    {shareState && <Printing3dShareDialog card={shareState.card} loading={shareState.loading} error={shareState.error} onClose={() => { setShareState(null); scanInput.current?.focus(); }} onRetry={() => void openShare(shareState.barcode)} />}
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium text-slate-700">{label}</span>{children}</label>;
}

function CardEditor({ editor, onClose, onSave }: { editor: Editor; onClose: () => void; onSave: (action: Printing3dAction) => Promise<void> }) {
  const { kind, card } = editor;
  const [barcode, setBarcode] = useState(() => card?.barcode || generatePrintingBarcode());
  const [name, setName] = useState(kind === 'RESET' ? '' : card?.memberName || '');
  const [phone, setPhone] = useState(kind === 'RESET' ? '' : card?.parentPhone || '');
  const [amount, setAmount] = useState('');
  const [period, setPeriod] = useState<Printing3dPeriod>('30_DAYS');
  const [grams, setGrams] = useState('');
  const [count, setCount] = useState('1');
  const [note, setNote] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);
  const title = { ISSUE: 'Phát hành thẻ mới', PROFILE: 'Thông tin thành viên', RENEW: 'Thu tiền và gia hạn', PRINT: 'Ghi nhận lượt in', RESET: 'Reset thẻ cho người mới' }[kind];
  const startsAt = card?.expiresAt && new Date(card.expiresAt) > new Date() ? card.expiresAt : new Date().toISOString();
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onKeyDown={event => {
    if (event.key === 'Escape' && !busyRef.current) onClose();
    if (event.key === 'Tab') {
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)') || []) as HTMLElement[];
      const target = event.shiftKey ? focusable.at(-1) : focusable[0];
      if (document.activeElement === (event.shiftKey ? focusable[0] : focusable.at(-1))) { event.preventDefault(); target?.focus(); }
    }
  }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="printing3d-editor-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 p-5"><h2 id="printing3d-editor-title" className="text-lg font-bold">{title}</h2><button type="button" aria-label="Đóng" disabled={busy} onClick={onClose} className={buttonClass}><X size={18} /></button></div>
      <form className="space-y-4 p-5" onSubmit={async event => {
        event.preventDefault(); if (busyRef.current) return;
        setError('');
        const base = { barcode, expectedVersion: card?.version ?? 0 };
        let action: Printing3dAction;
        if (kind === 'ISSUE') action = { kind, barcode, memberName: name, parentPhone: phone };
        else if (kind === 'PROFILE') action = { ...base, kind, memberName: name, parentPhone: phone };
        else if (kind === 'RESET') action = { ...base, kind, memberName: name, parentPhone: phone, confirmBarcode: confirmation, note };
        else if (kind === 'PRINT') action = { ...base, kind, grams: Number(grams), printCount: Number(count), note };
        else { if (!paid) { setError('Cần xác nhận đã nhận tiền trước khi gia hạn.'); return; } action = { ...base, kind: 'RENEW', amountVnd: Number(amount), period, note }; }
        busyRef.current = true; setBusy(true);
        try { await onSave(action); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa lưu được dữ liệu. Hãy kiểm tra kết nối rồi thử lại.'); }
        finally { busyRef.current = false; setBusy(false); }
      }}>
        <fieldset disabled={busy} className="space-y-4">
          {kind === 'ISSUE' ? <><Field label="Số barcode"><div className="flex gap-2"><input autoFocus required inputMode="numeric" pattern="[0-9]{6,24}" minLength={6} maxLength={24} className={inputClass} value={barcode} onChange={event => setBarcode(normalizePrintingBarcode(event.target.value))} /><button type="button" className={buttonClass} onClick={() => setBarcode(generatePrintingBarcode())}>Tạo mã</button></div></Field><p className="text-xs text-slate-500">Có thể nhập mã đã in sẵn. Thẻ mới có 0g, chưa kích hoạt; thu tiền gia hạn để cấp 1.000g và bắt đầu kỳ hạn.</p></> : <p className="rounded-lg bg-slate-50 p-3 text-sm"><b>{card?.memberName || 'Chưa nhập tên'}</b> · {barcode}</p>}
          {kind === 'RESET' && <div className="rounded-lg bg-rose-50 p-3 text-sm leading-relaxed text-rose-800">Thẻ giữ nguyên barcode. Số dư {formatNumber(card?.balanceGrams || 0)}g, số lần in và hạn dùng của người hiện tại sẽ về 0. Lịch sử cũ vẫn được lưu riêng. Người mới cần đóng tiền để kích hoạt.</div>}
          {(kind === 'ISSUE' || kind === 'PROFILE' || kind === 'RESET') && <><Field label={kind === 'RESET' ? 'Tên người dùng mới (không bắt buộc)' : 'Tên thành viên (không bắt buộc)'}><input autoFocus={kind !== 'ISSUE'} className={inputClass} maxLength={100} value={name} onChange={event => setName(event.target.value)} autoComplete="off" /></Field><Field label="SĐT bố mẹ (nếu có)"><input className={inputClass} type="tel" maxLength={25} value={phone} onChange={event => setPhone(event.target.value)} autoComplete="off" /></Field>{kind === 'PROFILE' && <p className="text-xs text-amber-700">Nếu chuyển cho một người khác, hãy dùng Reset thẻ để tách lịch sử và số dư.</p>}</>}
          {kind === 'RENEW' && <><Field label="Số tiền đã thu (đồng)"><input autoFocus required className={inputClass} type="number" min="1" step="1" value={amount} onChange={event => setAmount(event.target.value)} /></Field><Field label="Kỳ hạn được cộng"><select className={inputClass} value={period} onChange={event => setPeriod(event.target.value as Printing3dPeriod)}><option value="30_DAYS">30 ngày</option><option value="MONTH">1 tháng lịch</option></select></Field><div className="rounded-lg bg-indigo-50 p-3 text-sm leading-relaxed text-indigo-900">Nhựa: {formatNumber(card?.balanceGrams || 0)}g + 1.000g = <b>{formatNumber((card?.balanceGrams || 0) + 1000)}g</b><br />Hạn mới dự kiến: <b>{formatTime(printing3dExpiry(startsAt, period))}</b><br /><span className="text-xs">Thời gian thu tiền được lưu tự động khi xác nhận. Tháng lịch kết thúc cùng ngày tháng sau, hoặc ngày cuối tháng nếu tháng đó ngắn hơn.</span></div><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" required checked={paid} onChange={event => setPaid(event.target.checked)} />Đã nhận đủ tiền gia hạn</label></>}
          {kind === 'PRINT' && <><div className="grid grid-cols-2 gap-3"><Field label="Tổng nhựa đã dùng (g)"><input autoFocus required className={inputClass} type="number" min="0.01" step="0.01" max={card?.balanceGrams} value={grams} onChange={event => setGrams(event.target.value)} /></Field><Field label="Số lần in"><input required className={inputClass} type="number" min="1" step="1" value={count} onChange={event => setCount(event.target.value)} /></Field></div><p className="text-xs text-slate-500">Nhập tổng số gam của tất cả lần in trong bản ghi này. Ngày và giờ in được lưu tự động khi bấm lưu. Số dư hiện tại: {formatNumber(card?.balanceGrams || 0)}g.</p></>}
          {(kind === 'PRINT' || kind === 'RENEW' || kind === 'RESET') && <Field label={kind === 'PRINT' ? 'Bạn ấy đã in gì? (ghi chú)' : 'Ghi chú (không bắt buộc)'}><textarea className={inputClass} rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} placeholder={kind === 'PRINT' ? 'Ví dụ: 2 móc khóa và 1 mô hình khủng long' : ''} /></Field>}
          {kind === 'RESET' && <Field label={`Nhập ${barcode} để xác nhận reset`}><input required className={inputClass} inputMode="numeric" autoComplete="off" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></Field>}
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" className={buttonClass} disabled={busy} onClick={onClose}>Hủy</button><button type="submit" className={kind === 'RESET' ? `${primaryClass} !bg-rose-700 !border-rose-700` : primaryClass} disabled={busy}>{busy ? 'Đang lưu…' : kind === 'RESET' ? 'Xác nhận reset' : kind === 'RENEW' ? 'Xác nhận thu tiền & gia hạn' : 'Lưu'}</button></div>
      </form>
    </section>
  </div>;
}
