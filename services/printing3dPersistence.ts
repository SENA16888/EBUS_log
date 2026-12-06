import { collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where, writeBatch } from 'firebase/firestore';
import { db, initializeAuth } from './firebaseService';
import { Printing3dAction, Printing3dCard, Printing3dEntry, UserAccount } from '../types';
import { applyPrinting3dAction, assertPrinting3dAccess, isPrintingBarcode, normalizePrintingBarcode } from './printing3dService';
import { generatePrinting3dShareToken, PRINTING3D_PUBLIC_CARDS, printing3dPublicCard, printing3dPublicEntry } from './printing3dSharing';

// These collections are deliberately outside AppState autosave. A card balance
// and its immutable history entry must commit together, never as separate diffs.
export const PRINTING3D_CARDS = 'printing3dCards';
export const PRINTING3D_ENTRIES = 'printing3dEntries';

export async function loadPrinting3dCards(user: UserAccount): Promise<Printing3dCard[]> {
  assertPrinting3dAccess(user, false, true);
  await initializeAuth();
  const snapshot = await getDocsFromServer(collection(db, PRINTING3D_CARDS));
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id } as Printing3dCard));
}

export async function loadPrinting3dHistory(barcode: string, user: UserAccount): Promise<Printing3dEntry[]> {
  assertPrinting3dAccess(user, false, true);
  await initializeAuth();
  const snapshot = await getDocsFromServer(query(collection(db, PRINTING3D_ENTRIES), where('cardId', '==', barcode)));
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id } as Printing3dEntry))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id));
}

export async function findPrinting3dCard(value: string, user: UserAccount): Promise<Printing3dCard | null> {
  assertPrinting3dAccess(user, false, true);
  const barcode = normalizePrintingBarcode(value);
  if (!isPrintingBarcode(barcode)) throw new Error('Barcode phải gồm 6–24 chữ số.');
  await initializeAuth();
  const snapshot = await getDocFromServer(doc(db, PRINTING3D_CARDS, barcode));
  return snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } as Printing3dCard : null;
}

export async function savePrinting3dAction(action: Printing3dAction, user: UserAccount) {
  assertPrinting3dAccess(user, action.kind === 'RESET');
  const barcode = normalizePrintingBarcode(action.barcode);
  if (!isPrintingBarcode(barcode)) throw new Error('Barcode phải gồm 6–24 chữ số.');
  await initializeAuth();
  const cardRef = doc(db, PRINTING3D_CARDS, barcode);
  const entryRef = doc(collection(db, PRINTING3D_ENTRIES));
  const now = new Date();
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(cardRef);
    const current = snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } as Printing3dCard : null;
    const result = applyPrinting3dAction(current, action, user, entryRef.id, now);
    transaction.set(cardRef, result.card);
    transaction.set(entryRef, result.entry);
    if (current?.publicShareToken) {
      const publicRef = doc(db, PRINTING3D_PUBLIC_CARDS, current.publicShareToken);
      if (action.kind === 'RESET') {
        // Overwrite the old summary: the old link never follows a reused barcode.
        transaction.set(publicRef, { active: false, updatedAt: now.toISOString() });
      } else {
        transaction.set(publicRef, printing3dPublicCard(result.card));
        const publicEntry = printing3dPublicEntry(result.entry, result.card.membershipId);
        if (publicEntry) transaction.set(doc(db, PRINTING3D_PUBLIC_CARDS, current.publicShareToken, 'entries', entryRef.id), publicEntry);
      }
    }
    return result;
  });
}

/** Backfill an existing membership before exposing its link; never publish a partial history. */
export async function preparePrinting3dShare(barcode: string, user: UserAccount): Promise<Printing3dCard> {
  assertPrinting3dAccess(user);
  const source = await findPrinting3dCard(barcode, user);
  if (!source) throw new Error('Không tìm thấy thẻ. Hãy tải lại danh sách.');
  if (source.publicShareToken) {
    const existing = await getDocFromServer(doc(db, PRINTING3D_PUBLIC_CARDS, source.publicShareToken));
    if (!existing.exists() || existing.data().active !== true) throw new Error('Liên kết đã ngừng sử dụng. Hãy tải lại thẻ.');
    return source;
  }
  const entries = (await loadPrinting3dHistory(source.barcode, user))
    .map(entry => printing3dPublicEntry(entry, source.membershipId)).filter(entry => entry !== null);
  const token = generatePrinting3dShareToken();
  const publicRef = doc(db, PRINTING3D_PUBLIC_CARDS, token);
  const cardRef = doc(db, PRINTING3D_CARDS, source.id);
  const conflict = () => new Error('Thẻ vừa được cập nhật. Đóng cửa sổ và mở Gửi thẻ / Zalo lại để lấy thông tin mới.');
  await runTransaction(db, async transaction => {
    const current = await transaction.get(cardRef);
    const candidate = await transaction.get(publicRef);
    if (!current.exists() || current.data().version !== source.version) throw conflict();
    if (candidate.exists()) throw new Error('Chưa tạo được liên kết riêng. Vui lòng thử lại.');
    transaction.set(publicRef, { active: false, updatedAt: new Date().toISOString() });
  });
  // Stay below Firestore's batch limit even for cards with years of history.
  for (let offset = 0; offset < entries.length; offset += 400) {
    const batch = writeBatch(db);
    for (const entry of entries.slice(offset, offset + 400)) batch.set(doc(db, PRINTING3D_PUBLIC_CARDS, token, 'entries', entry.id), entry);
    await batch.commit();
  }
  return runTransaction(db, async transaction => {
    const current = await transaction.get(cardRef);
    if (!current.exists() || current.data().version !== source.version) throw conflict();
    const card: Printing3dCard = { ...source, publicShareToken: token, version: source.version + 1, updatedAt: new Date().toISOString() };
    transaction.set(cardRef, card);
    transaction.set(publicRef, printing3dPublicCard(card));
    return card;
  });
}
