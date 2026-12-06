// Resolved only by the loopback browser test. Never imports Firebase or writes to cloud.
import { applyPrinting3dAction, assertPrinting3dAccess } from '../../services/printing3dService';
import { Printing3dAction, Printing3dCard, Printing3dEntry, UserAccount } from '../../types';
const key = 'printing3d-browser-fixture';
const read = (): { cards: Printing3dCard[]; entries: Printing3dEntry[] } => JSON.parse(localStorage.getItem(key) || '{"cards":[],"entries":[]}');
export const loadPrinting3dCards = async (user: UserAccount) => { assertPrinting3dAccess(user, false, true); return read().cards; };
export const findPrinting3dCard = async (barcode: string, user: UserAccount) => { assertPrinting3dAccess(user, false, true); return read().cards.find(card => card.barcode === barcode) || null; };
export const loadPrinting3dHistory = async (barcode: string, user: UserAccount) => {
  assertPrinting3dAccess(user, false, true);
  return read().entries.filter(entry => entry.cardId === barcode).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
};
export const savePrinting3dAction = async (action: Printing3dAction, user: UserAccount) => {
  if ((globalThis as any).__printing3dFailWrite) throw new Error('Lỗi kết nối mô phỏng; bản ghi chưa được lưu.');
  const state = read();
  const result = applyPrinting3dAction(state.cards.find(card => card.barcode === action.barcode) || null, action, user, crypto.randomUUID());
  localStorage.setItem(key, JSON.stringify({ cards: [...state.cards.filter(card => card.id !== result.card.id), result.card], entries: [...state.entries, result.entry] }));
  return result;
};
