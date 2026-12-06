import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, Share2, X } from 'lucide-react';
import { Printing3dCard } from '../types';
import { printing3dMessage, printing3dShareUrl } from '../services/printing3dSharing';
import { downloadPrinting3dBarcode, Printing3dBarcode, printing3dBarcodeBlob } from './Printing3dBarcode';

const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50';
const primary = `${button} !border-indigo-600 !bg-indigo-600 !text-white`;
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-indigo-500';

export function Printing3dShareDialog({ card, loading, error, onClose, onRetry }: {
  card: Printing3dCard | null; loading: boolean; error: string; onClose: () => void; onRetry: () => void;
}) {
  const [purpose, setPurpose] = useState<'ISSUE' | 'RENEW'>('ISSUE');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [image, setImage] = useState<Blob | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [sharing, setSharing] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!card?.publicShareToken) return;
    let disposed = false;
    try {
      const configuredUrl = (import.meta as { env?: Record<string, string> }).env?.VITE_PUBLIC_APP_URL;
      const nextUrl = printing3dShareUrl(configuredUrl || window.location.href, card.publicShareToken);
      setUrl(nextUrl); setMessage(printing3dMessage(card, nextUrl, purpose));
      printing3dBarcodeBlob(card.barcode).then(blob => { if (!disposed) setImage(blob); }).catch(cause => { if (!disposed) setActionError(cause.message); });
    } catch (cause) { setActionError((cause as Error).message); }
    return () => { disposed = true; };
  }, [card, purpose]);

  const copy = async (text: string, what: string) => {
    setNotice(''); setActionError('');
    try { await navigator.clipboard.writeText(text); setNotice(`Đã sao chép ${what}. Mở cuộc trò chuyện Zalo của phụ huynh để dán và gửi.`); }
    catch { textarea.current?.focus(); textarea.current?.select(); setActionError('Trình duyệt chưa cho phép sao chép. Chọn nội dung trong ô rồi sao chép thủ công.'); }
  };
  const share = async () => {
    if (!image || !card || !navigator.share) return;
    const file = new File([image], `the-in-3d-${card.barcode}.png`, { type: 'image/png' });
    if (!navigator.canShare?.({ files: [file] })) { setActionError('Thiết bị chưa hỗ trợ gửi ảnh qua menu chia sẻ. Hãy sao chép tin nhắn và tải ảnh barcode để gửi qua Zalo.'); return; }
    setSharing(true); setNotice(''); setActionError('');
    try { await navigator.share({ files: [file], text: message, title: 'Thẻ thành viên in 3D' }); setNotice('Đã chuyển nội dung sang menu chia sẻ của thiết bị.'); }
    catch (cause) { if ((cause as Error).name !== 'AbortError') setActionError('Chưa chia sẻ được. Hãy sao chép tin nhắn và tải ảnh barcode để gửi qua Zalo.'); }
    finally { setSharing(false); }
  };
  const localUrl = url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5" onKeyDown={event => {
    if (event.key === 'Escape' && !loading && !sharing) onClose();
    if (event.key === 'Tab') {
      const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, a[href]') || []) as HTMLElement[];
      if (document.activeElement === (event.shiftKey ? items[0] : items.at(-1))) { event.preventDefault(); (event.shiftKey ? items.at(-1) : items[0])?.focus(); }
    }
  }}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="printing3d-share-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 id="printing3d-share-title" className="text-lg font-bold">Gửi thẻ / Zalo</h2><p className="mt-1 text-xs text-slate-500">Tin nhắn, liên kết theo dõi và ảnh barcode của thành viên.</p></div><button autoFocus className={button} disabled={loading || sharing} aria-label="Đóng chia sẻ" onClick={onClose}><X size={18} /></button></header>
      <div className="space-y-4 p-5">
        {loading ? <p role="status" className="py-10 text-center text-slate-500">Đang chuẩn bị liên kết và lịch sử của thẻ…</p> : error ? <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700"><p>{error}</p><button className={`${button} mt-3`} onClick={onRetry}>Thử lại</button></div> : card && <>
          <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4"><p className="font-bold text-indigo-950">{card.memberName || 'Thành viên'} · {card.barcode}</p><div className="mt-3 rounded-lg bg-white"><Printing3dBarcode value={card.barcode} /></div><button disabled={!image} className={`${button} mt-3 w-full`} onClick={() => { if (image) downloadPrinting3dBarcode(image, card.barcode); }}><Download size={16} />Tải ảnh barcode (PNG)</button></div>
          <label className="block space-y-1.5 text-sm font-medium">Mẫu tin nhắn<select aria-label="Mẫu tin nhắn" className={input} value={purpose} onChange={event => { setPurpose(event.target.value as 'ISSUE' | 'RENEW'); setNotice(''); }}><option value="ISSUE">Gửi thẻ thành viên</option><option value="RENEW">Thông báo sau gia hạn</option></select></label>
          <label className="block space-y-1.5 text-sm font-medium">Nội dung gửi phụ huynh<textarea ref={textarea} aria-label="Nội dung gửi phụ huynh" className={`${input} font-normal leading-relaxed`} rows={12} value={message} onChange={event => setMessage(event.target.value)} /></label>
          <label className="block space-y-1.5 text-sm font-medium">Liên kết theo dõi thẻ<input aria-label="Liên kết theo dõi thẻ" className={`${input} font-normal`} value={url} readOnly onFocus={event => event.target.select()} /></label>
          <div className="flex flex-wrap gap-2"><button className={primary} disabled={!message || !url} onClick={() => void copy(message, 'tin nhắn')}><Copy size={16} />Sao chép tin nhắn</button><button className={button} disabled={!url} onClick={() => void copy(url, 'liên kết')}><Copy size={16} />Sao chép link</button>{url && <a href={url} target="_blank" rel="noopener noreferrer" className={button}><ExternalLink size={16} />Xem trang phụ huynh</a>}{typeof navigator.share === 'function' && <button className={button} disabled={!image || !url || sharing} onClick={() => void share()}><Share2 size={16} />Chia sẻ qua ứng dụng</button>}</div>
          <p className="rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">Dán tin nhắn vào Zalo và đính kèm ảnh barcode vừa tải. Trên điện thoại, có thể chọn Zalo trong menu chia sẻ nếu thiết bị hỗ trợ. Phụ huynh mở link không cần đăng nhập; link cũ sẽ ngừng dùng khi reset thẻ.</p>
          {localUrl && <p className="text-sm text-amber-800">Liên kết đang dùng địa chỉ trên máy này. Hãy mở phần mềm bằng địa chỉ online trước khi gửi cho phụ huynh.</p>}
        </>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{actionError}</p>}
      </div>
    </section>
  </div>;
}
