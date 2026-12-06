import { collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where } from 'firebase/firestore';
import { db, initializeAuth } from './firebaseService';
import { Printing3dAction, Printing3dCard, Printing3dEntry, UserAccount } from '../types';
import { applyPrinting3dAction, assertPrinting3dAccess, isPrintingBarcode, normalizePrintingBarcode } from './printing3dService';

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
    return result;
  });
}
