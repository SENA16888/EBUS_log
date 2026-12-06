import { Printing3dCard, Printing3dEntry, Printing3dPublicCard, Printing3dPublicEntry } from '../types';

export const PRINTING3D_PUBLIC_CARDS = 'printing3dPublicCards';
export const isPrinting3dShareToken = (token: string) => /^[a-f0-9]{64}$/.test(token);
export const generatePrinting3dShareToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('');
export const printing3dShareTokenFromHash = (hash: string): string | null => new URLSearchParams(hash.replace(/^#/, '')).get('printing3d');

export function printing3dShareUrl(baseUrl: string, token: string) {
  if (!isPrinting3dShareToken(token)) throw new Error('Liên kết thẻ không hợp lệ.');
  const url = new URL(baseUrl);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Địa chỉ phần mềm không hợp lệ.');
  url.search = '';
  // A fragment keeps the private token out of ordinary HTTP/referrer logs.
  url.hash = new URLSearchParams({ printing3d: token }).toString();
  return url.toString();
}

export function printing3dPublicCard(card: Printing3dCard): Printing3dPublicCard {
  // Explicit allowlist: never expose phone, staff identities, tokens or previous owners.
  return { active: true, barcode: card.barcode, memberName: card.memberName, assignedAt: card.assignedAt,
    purchasedAt: card.purchasedAt, expiresAt: card.expiresAt, balanceGrams: card.balanceGrams,
    usedGrams: card.usedGrams, printCount: card.printCount, renewalCount: card.renewalCount,
    version: card.version, updatedAt: card.updatedAt };
}

export function printing3dPublicEntry(entry: Printing3dEntry, membershipId: string): Printing3dPublicEntry | null {
  if (entry.membershipId !== membershipId || !['PRINT', 'RENEW'].includes(entry.kind)) return null;
  const base = { id: entry.id, occurredAt: entry.occurredAt, balanceAfterGrams: entry.balanceAfterGrams, grams: entry.grams! };
  return entry.kind === 'PRINT'
    ? { ...base, kind: 'PRINT', printCount: entry.printCount!, note: entry.note }
    : { ...base, kind: 'RENEW', period: entry.period!, startsAt: entry.startsAt!, expiresAt: entry.expiresAt!, note: '' };
}

export const formatPrinting3dTime = (value?: string | null) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value))
  : 'Chưa kích hoạt';

export function printing3dMessage(card: Printing3dCard, url: string, purpose: 'ISSUE' | 'RENEW' = 'ISSUE') {
  const title = purpose === 'RENEW' ? 'Thông tin thẻ in 3D sau gia hạn' : 'Thẻ thành viên in 3D của con';
  return `Kính gửi Quý phụ huynh,\n\nEinstein House gửi ${title.toLowerCase()}${card.memberName ? ` – ${card.memberName}` : ''}:\n\n` +
    `• Mã thẻ: ${card.barcode}\n• Nhựa còn lại: ${card.balanceGrams.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}g\n` +
    `• Hạn sử dụng: ${formatPrinting3dTime(card.expiresAt)}${card.expiresAt ? ' (giờ Việt Nam)' : ''}\n\n` +
    `Theo dõi thông tin thẻ, hạn mức và lịch sử in tại:\n${url}\n\n` +
    `Khi đến in, phụ huynh/con vui lòng trình ảnh barcode gửi kèm hoặc mở barcode trong đường link để nhân viên quét.\n` +
    `Số dư trong tin nhắn là tại thời điểm gửi; đường link hiển thị dữ liệu cập nhật. Phụ huynh vui lòng giữ riêng liên kết của con.\n\nXin cảm ơn Quý phụ huynh!`;
}
