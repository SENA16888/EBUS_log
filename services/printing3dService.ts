import { Printing3dAction, Printing3dCard, Printing3dEntry, Printing3dPeriod, UserAccount } from '../types';
import { hasPermission } from './accessControl';

export const PRINTING3D_GRAMS_PER_RENEWAL = 1000;
const DAY = 86_400_000;
const VN_OFFSET = 7 * 60 * 60 * 1000;
export const normalizePrintingBarcode = (value: string) => value.replace(/\s/g, '');
export const isPrintingBarcode = (value: string) => /^\d{6,24}$/.test(value);
export const generatePrintingBarcode = () => `30${Array.from(crypto.getRandomValues(new Uint8Array(11)), n => n % 10).join('')}`;
const roundGrams = (value: number) => Math.round(value * 100) / 100;

export function printing3dStatus(card: Pick<Printing3dCard, 'expiresAt'>, now = new Date()): 'UNACTIVATED' | 'ACTIVE' | 'EXPIRED' {
  if (!card.expiresAt) return 'UNACTIVATED';
  return new Date(card.expiresAt).getTime() > now.getTime() ? 'ACTIVE' : 'EXPIRED';
}

// A calendar month clamps to the last day of the following month in Vietnam.
export function printing3dExpiry(start: string, period: Printing3dPeriod): string {
  const timestamp = new Date(start).getTime();
  if (!Number.isFinite(timestamp)) throw new Error('Thời điểm bắt đầu không hợp lệ.');
  if (period === '30_DAYS') return new Date(timestamp + 30 * DAY).toISOString();
  if (period !== 'MONTH') throw new Error('Kỳ hạn không hợp lệ.');
  const local = new Date(timestamp + VN_OFFSET);
  const day = local.getUTCDate();
  local.setUTCDate(1);
  local.setUTCMonth(local.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  local.setUTCDate(Math.min(day, lastDay));
  return new Date(local.getTime() - VN_OFFSET).toISOString();
}

function profile(name: string, phone: string) {
  const memberName = name.trim();
  const parentPhone = phone.trim();
  if (memberName.length > 100) throw new Error('Tên tối đa 100 ký tự.');
  if (parentPhone && !/^\+?[\d\s().-]{6,25}$/.test(parentPhone)) throw new Error('SĐT bố mẹ không hợp lệ.');
  return { memberName, parentPhone };
}

export function assertPrinting3dAccess(user: UserAccount | null | undefined, reset = false, view = false) {
  const permission = view ? 'PRINTING3D_VIEW' : reset ? 'PRINTING3D_RESET' : 'PRINTING3D_EDIT';
  if (!user || user.isActive === false || !hasPermission(user, permission)) throw new Error('Bạn chưa được cấp quyền thực hiện thao tác này.');
}

/** Pure transition used inside a Firestore transaction; time and IDs are fixed across retries. */
export function applyPrinting3dAction(
  current: Printing3dCard | null, action: Printing3dAction, user: UserAccount,
  entryId: string, now = new Date()
): { card: Printing3dCard; entry: Printing3dEntry } {
  assertPrinting3dAccess(user, action.kind === 'RESET');
  const barcode = normalizePrintingBarcode(action.barcode);
  if (!isPrintingBarcode(barcode)) throw new Error('Barcode phải gồm 6–24 chữ số.');
  if (!entryId || entryId.includes('/')) throw new Error('Mã giao dịch không hợp lệ.');
  const timestamp = now.toISOString();
  if (action.kind === 'ISSUE' && current) throw new Error('Barcode đã được phát hành. Hãy dùng mã khác hoặc mở thẻ hiện có.');
  if (action.kind !== 'ISSUE') {
    if (!current || current.id !== barcode) throw new Error('Không tìm thấy thẻ. Hãy tải lại dữ liệu.');
    if (!Number.isInteger(action.expectedVersion) || action.expectedVersion !== current.version) {
      throw new Error('Thẻ đã thay đổi ở phiên khác. Hãy đóng biểu mẫu, tải lại và kiểm tra trước khi thực hiện lại.');
    }
  }
  let card: Printing3dCard = current ? { ...current } : {
    id: barcode, barcode, issuedAt: timestamp, membershipId: entryId, assignedAt: timestamp,
    memberName: '', parentPhone: '', purchasedAt: null, expiresAt: null,
    balanceGrams: 0, usedGrams: 0, printCount: 0, renewalCount: 0, version: 0, updatedAt: timestamp
  };
  const note = 'note' in action ? action.note.trim() : '';
  if (note.length > 500) throw new Error('Ghi chú tối đa 500 ký tự.');
  const entry: Printing3dEntry = {
    id: entryId, cardId: barcode, membershipId: card.membershipId, kind: action.kind,
    occurredAt: timestamp, memberName: card.memberName, note,
    actor: { id: user.id, name: user.name }, balanceAfterGrams: card.balanceGrams
  };
  switch (action.kind) {
    case 'ISSUE':
    case 'PROFILE':
      if (action.kind === 'PROFILE') entry.previousProfile = { memberName: card.memberName, parentPhone: card.parentPhone };
      card = { ...card, ...profile(action.memberName, action.parentPhone) };
      break;
    case 'RENEW': {
      if (!Number.isSafeInteger(action.amountVnd) || action.amountVnd <= 0) throw new Error('Nhập số tiền đã thu hợp lệ, lớn hơn 0 đồng.');
      const startsAt = card.expiresAt && new Date(card.expiresAt).getTime() > now.getTime() ? card.expiresAt : timestamp;
      const expiresAt = printing3dExpiry(startsAt, action.period);
      card = { ...card, purchasedAt: card.purchasedAt || timestamp, expiresAt,
        balanceGrams: roundGrams(card.balanceGrams + PRINTING3D_GRAMS_PER_RENEWAL), renewalCount: card.renewalCount + 1 };
      Object.assign(entry, { amountVnd: action.amountVnd, period: action.period, startsAt, expiresAt, grams: PRINTING3D_GRAMS_PER_RENEWAL });
      break;
    }
    case 'PRINT':
      if (printing3dStatus(card, now) !== 'ACTIVE') throw new Error('Thẻ chưa kích hoạt hoặc đã hết hạn. Cần gia hạn trước khi ghi nhận in.');
      if (!Number.isFinite(action.grams) || action.grams <= 0 || Math.abs(roundGrams(action.grams) - action.grams) > 1e-8) throw new Error('Số gam phải lớn hơn 0, tối đa 2 chữ số thập phân.');
      if (!Number.isSafeInteger(action.printCount) || action.printCount <= 0) throw new Error('Số lần in phải là số nguyên lớn hơn 0.');
      if (action.grams > card.balanceGrams) throw new Error('Số gam vượt quá số dư nhựa của thẻ.');
      card = { ...card, balanceGrams: roundGrams(card.balanceGrams - action.grams), usedGrams: roundGrams(card.usedGrams + action.grams), printCount: card.printCount + action.printCount };
      Object.assign(entry, { grams: action.grams, printCount: action.printCount });
      break;
    case 'RESET':
      if (normalizePrintingBarcode(action.confirmBarcode) !== barcode) throw new Error('Nhập đúng barcode để xác nhận reset.');
      entry.previousMembership = { ...card };
      card = { ...card, ...profile(action.memberName, action.parentPhone), membershipId: entryId, assignedAt: timestamp,
        purchasedAt: null, expiresAt: null, balanceGrams: 0, usedGrams: 0, printCount: 0, renewalCount: 0, publicShareToken: null };
      break;
    default:
      throw new Error('Thao tác không hợp lệ.');
  }
  card = { ...card, version: card.version + 1, updatedAt: timestamp };
  return { card, entry: { ...entry, memberName: card.memberName, membershipId: card.membershipId, balanceAfterGrams: card.balanceGrams } };
}
