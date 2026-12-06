// Resolved only by the loopback browser test. Never imports Firebase or writes to cloud.
import { applyPrinting3dAction, assertPrinting3dAccess } from '../../services/printing3dService';
import { Printing3dAction, Printing3dCard, Printing3dEntry, UserAccount } from '../../types';
import { generatePrinting3dShareToken, isPrinting3dShareToken, printing3dPublicCard, printing3dPublicEntry } from '../../services/printing3dSharing';
const key = 'printing3d-browser-fixture';
const read = (): { cards: Printing3dCard[]; entries: Printing3dEntry[]; shares: Record<string, any> } => ({ shares: {}, ...JSON.parse(localStorage.getItem(key) || '{"cards":[],"entries":[]}') });
const privateRead = () => { (globalThis as any).__printing3dPrivateReads = ((globalThis as any).__printing3dPrivateReads || 0) + 1; };
export const loadPrinting3dCards = async (user: UserAccount) => { privateRead(); assertPrinting3dAccess(user, false, true); return read().cards; };
export const findPrinting3dCard = async (barcode: string, user: UserAccount) => { privateRead(); assertPrinting3dAccess(user, false, true); return read().cards.find(card => card.barcode === barcode) || null; };
export const loadPrinting3dHistory = async (barcode: string, user: UserAccount) => {
  privateRead();
  assertPrinting3dAccess(user, false, true);
  return read().entries.filter(entry => entry.cardId === barcode).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
};
export const savePrinting3dAction = async (action: Printing3dAction, user: UserAccount) => {
  if ((globalThis as any).__printing3dFailWrite) throw new Error('Lỗi kết nối mô phỏng; bản ghi chưa được lưu.');
  const state = read();
  const before = state.cards.find(card => card.barcode === action.barcode) || null;
  const result = applyPrinting3dAction(before, action, user, crypto.randomUUID());
  if (before?.publicShareToken) state.shares[before.publicShareToken] = action.kind === 'RESET' ? null : {
    card: printing3dPublicCard(result.card), entries: [...state.entries, result.entry].map(entry => printing3dPublicEntry(entry, result.card.membershipId)).filter(Boolean)
  };
  localStorage.setItem(key, JSON.stringify({ ...state, cards: [...state.cards.filter(card => card.id !== result.card.id), result.card], entries: [...state.entries, result.entry] }));
  return result;
};

export const preparePrinting3dShare = async (barcode: string, user: UserAccount) => {
  privateRead(); assertPrinting3dAccess(user);
  const state = read(); const card = state.cards.find(item => item.barcode === barcode);
  if (!card) throw Error('Không tìm thấy thẻ');
  if (!card.publicShareToken) {
    card.publicShareToken = generatePrinting3dShareToken(); card.version++;
    state.shares[card.publicShareToken] = { card: printing3dPublicCard(card), entries: state.entries.map(entry => printing3dPublicEntry(entry, card.membershipId)).filter(Boolean) };
    localStorage.setItem(key, JSON.stringify(state));
  }
  return card;
};
export const loadPrinting3dPublicCard = async (token: string) => isPrinting3dShareToken(token) ? read().shares[token] || null : null;
