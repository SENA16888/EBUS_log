import React, { useEffect, useRef, useState } from 'react';
import { Clock3, Download, History, Maximize2, RefreshCw, ScanBarcode, X } from 'lucide-react';
import { Printing3dPublicCard, Printing3dPublicEntry } from '../types';
import { loadPrinting3dPublicCard } from '../services/printing3dPublicPersistence';
import { formatPrinting3dTime, isPrinting3dShareToken } from '../services/printing3dSharing';
import { printing3dStatus } from '../services/printing3dService';
import { downloadPrinting3dBarcode, Printing3dBarcode, printing3dBarcodeBlob } from './Printing3dBarcode';

const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const button = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

export function Printing3dParentPage({ token }: { token: string }) {
  const [data, setData] = useState<{ card: Printing3dPublicCard; entries: Printing3dPublicEntry[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [updated, setUpdated] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [expanded, setExpanded] = useState(false);
  const [imageError, setImageError] = useState('');
  const closeButton = useRef<HTMLButtonElement>(null);
  const [historyLimit, setHistoryLimit] = useState(20);

  useEffect(() => {
    const oldTitle = document.title;
    document.title = 'Thẻ thành viên in 3D · Einstein House';
    const meta = document.createElement('meta'); meta.name = 'robots'; meta.content = 'noindex, nofollow'; document.head.appendChild(meta);
    return () => { document.title = oldTitle; meta.remove(); };
  }, []);
  useEffect(() => {
    let disposed = false, busy = false;
    const refresh = async () => {
      if (busy || disposed) return;
      busy = true; setLoading(true); setError('');
      try {
        const result = await loadPrinting3dPublicCard(token);
        if (!disposed) {
          setData(result); setNow(new Date()); setUpdated(new Date().toISOString());
          if (!result) setExpanded(false);
        }
      } catch {
        if (!disposed) { setData(null); setExpanded(false); setError('Chưa tải được thông tin thẻ. Vui lòng kiểm tra kết nối và bấm Tải lại.'); }
      } finally { if (!disposed) setLoading(false); busy = false; }
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    const visible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { disposed = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [token, reloadKey]);
  useEffect(() => { if (expanded) closeButton.current?.focus(); }, [expanded]);
  const download = async () => {
    if (!data) return;
    try { downloadPrinting3dBarcode(await printing3dBarcodeBlob(data.card.barcode), data.card.barcode); setImageError(''); }
    catch { setImageError('Chưa tải được ảnh barcode. Phụ huynh có thể trình trực tiếp barcode trên trang này.'); }
  };
  const status = data ? printing3dStatus(data.card, now) : 'UNACTIVATED';
  const statuses = { ACTIVE: 'Đang còn hạn', EXPIRED: 'Đã hết hạn', UNACTIVATED: 'Chờ kích hoạt' };

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="bg-indigo-950 px-5 py-6 text-white"><div className="mx-auto flex max-w-3xl items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">Einstein House</p><h1 className="mt-1 text-xl font-bold sm:text-2xl">Thẻ thành viên in 3D</h1></div><ScanBarcode size={32} className="shrink-0 text-indigo-200" /></div></header>
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-5 sm:px-6 sm:py-7">
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-slate-500">Trang theo dõi dành cho phụ huynh</p><button className={button} disabled={loading} onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Tải lại</button></div>
      {error ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">{error}</div> : !data ? <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><ScanBarcode size={40} className="mx-auto mb-4 text-slate-300" /><h2 className="text-lg font-bold">{loading ? 'Đang tải thẻ…' : 'Liên kết không còn khả dụng'}</h2>{!loading && <p className="mt-2 text-sm leading-relaxed text-slate-500">{isPrinting3dShareToken(token) ? 'Thẻ có thể đã được cấp lại hoặc liên kết không đúng. Phụ huynh vui lòng liên hệ Einstein House để nhận liên kết hiện tại.' : 'Liên kết thẻ không hợp lệ. Phụ huynh vui lòng mở lại đầy đủ đường link đã nhận qua Zalo.'}</p>}</div> : <>
        <section className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3 bg-indigo-50 p-5"><div><p className="text-xs font-semibold uppercase tracking-wider text-indigo-500">Thành viên</p><h2 className="mt-1 break-words text-2xl font-bold text-indigo-950">{data.card.memberName || 'Thành viên in 3D'}</h2></div><span className={`rounded-full px-3 py-1.5 text-xs font-bold ${status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : status === 'EXPIRED' ? 'bg-rose-100 text-rose-800' : 'bg-white text-slate-600'}`}>{statuses[status]}</span></div>
          <div className="p-5"><Printing3dBarcode value={data.card.barcode} /><p className="mt-1 text-center text-sm text-slate-500">Trình barcode này cho nhân viên quét khi đến in.</p><div className="mt-4 flex flex-wrap justify-center gap-2"><button className={button} onClick={() => setExpanded(true)}><Maximize2 size={16} />Phóng to barcode</button><button className={button} onClick={() => void download()}><Download size={16} />Tải ảnh barcode</button></div>{imageError && <p role="alert" className="mt-3 text-sm text-rose-700">{imageError}</p>}</div>
        </section>
        <section className="grid grid-cols-3 gap-2 sm:gap-4">{[['Nhựa còn lại', `${number(data.card.balanceGrams)}g`], ['Đã sử dụng', `${number(data.card.usedGrams)}g`], ['Số lần in', number(data.card.printCount)]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white px-2 py-4 text-center sm:p-5"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-lg font-bold text-indigo-800 sm:text-2xl">{value}</p></div>)}</section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="flex items-center gap-2 font-bold"><Clock3 size={18} />Thời hạn sử dụng</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Ngày mua / kích hoạt</dt><dd className="mt-1 font-semibold">{formatPrinting3dTime(data.card.purchasedAt)}</dd></div><div><dt className="text-xs text-slate-500">Hết hạn lúc (giờ Việt Nam)</dt><dd className="mt-1 font-semibold">{formatPrinting3dTime(data.card.expiresAt)}</dd></div></dl><p className="mt-4 text-sm leading-relaxed text-slate-500">Mỗi kỳ gia hạn được cộng 1.000g. Nhựa chưa dùng hết được giữ lại cho cùng thành viên khi gia hạn tiếp.</p>{status === 'EXPIRED' && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Thẻ đã hết hạn. {number(data.card.balanceGrams)}g còn dư vẫn được giữ lại; phụ huynh vui lòng liên hệ Einstein House để gia hạn trước lần in tiếp theo.</p>}</section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="flex items-center gap-2 font-bold"><History size={18} />Lịch sử in & gia hạn</h2>{!data.entries.length ? <p className="py-8 text-center text-sm text-slate-500">Chưa có lần in hoặc gia hạn nào.</p> : <div className="mt-4 space-y-3">{data.entries.slice(0, historyLimit).map(entry => <article key={entry.id} className="rounded-xl border border-slate-100 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{entry.kind === 'PRINT' ? 'In 3D' : 'Gia hạn thẻ'}</h3><time className="text-xs text-slate-500">{formatPrinting3dTime(entry.occurredAt)}</time></div>{entry.kind === 'PRINT' ? <><p className="mt-2 text-sm">Đã dùng <b>{number(entry.grams)}g</b> · {entry.printCount} lần in</p>{entry.note && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{entry.note}</p>}</> : <><p className="mt-2 text-sm font-semibold text-emerald-700">+{number(entry.grams)}g · {entry.period === 'MONTH' ? '1 tháng lịch' : '30 ngày'}</p><p className="mt-1 text-xs text-slate-500">{formatPrinting3dTime(entry.startsAt)} → {formatPrinting3dTime(entry.expiresAt)}</p></>}<p className="mt-2 text-xs text-slate-500">Nhựa còn lại sau thao tác: {number(entry.balanceAfterGrams)}g</p></article>)}</div>}{data.entries.length > historyLimit && <button className={`${button} mt-4 w-full`} onClick={() => setHistoryLimit(value => value + 20)}>Xem thêm lịch sử</button>}</section>
        <p role="status" className="text-center text-xs leading-relaxed text-slate-400">{loading ? 'Đang cập nhật…' : `Đã cập nhật lúc ${formatPrinting3dTime(updated)}.`} Trang tự làm mới mỗi 30 giây khi đang mở.</p>
      </>}
      <footer className="pb-4 text-center text-xs leading-relaxed text-slate-400">Einstein House · 3D Printing Club<br />Phụ huynh vui lòng giữ riêng đường link của con.</footer>
    </main>
    {expanded && data && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" onKeyDown={event => { if (event.key === 'Escape') setExpanded(false); if (event.key === 'Tab') { event.preventDefault(); closeButton.current?.focus(); } }}><section role="dialog" aria-modal="true" aria-label="Barcode phóng to" className="w-full max-w-2xl rounded-2xl bg-white p-5"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">Barcode thẻ in 3D</h2><button ref={closeButton} className={button} aria-label="Đóng barcode phóng to" onClick={() => setExpanded(false)}><X size={20} /></button></div><div className="py-6"><Printing3dBarcode value={data.card.barcode} large /></div><p className="text-center text-sm text-slate-500">Tăng độ sáng màn hình để nhân viên dễ quét.</p></section></div>}
  </div>;
}
