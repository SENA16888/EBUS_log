import { collection, doc, getDocFromServer, getDocsFromServer } from 'firebase/firestore';
import { db } from './firebaseService';
import { Printing3dPublicCard, Printing3dPublicEntry } from '../types';
import { isPrinting3dShareToken, PRINTING3D_PUBLIC_CARDS } from './printing3dSharing';

// This public reader never signs in, loads staff collections, or performs writes.
export async function loadPrinting3dPublicCard(token: string): Promise<{ card: Printing3dPublicCard; entries: Printing3dPublicEntry[] } | null> {
  if (!isPrinting3dShareToken(token)) return null;
  const ref = doc(db, PRINTING3D_PUBLIC_CARDS, token);
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = await getDocFromServer(ref);
    if (!before.exists() || before.data().active !== true) return null;
    const history = await getDocsFromServer(collection(db, PRINTING3D_PUBLIC_CARDS, token, 'entries'));
    const after = await getDocFromServer(ref);
    if (!after.exists() || after.data().active !== true) return null;
    if (before.data().version !== after.data().version) continue;
    return { card: after.data() as Printing3dPublicCard,
      entries: history.docs.map(row => ({ ...row.data(), id: row.id } as Printing3dPublicEntry))
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id)) };
  }
  throw new Error('Thẻ vừa được cập nhật. Vui lòng tải lại.');
}
