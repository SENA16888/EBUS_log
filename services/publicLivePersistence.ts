import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebaseService';
import { PUBLIC_LIVE, PUBLIC_LIVE_MAX_BYTES, decodePublicLive, encodePublicLive, type PublicLiveSnapshot } from './publicLive';

/** Reads the published LIVE copy; anyone may read one by id (no sign-in needed). */
export async function loadPublicLive(eventId: string, timeoutMs = 12_000): Promise<PublicLiveSnapshot | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Firestore keeps retrying while offline; give the page an answer instead of an endless spinner.
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('PUBLIC_LIVE_TIMEOUT')), timeoutMs); });
  try {
    const snap = await Promise.race([getDoc(doc(db, PUBLIC_LIVE, eventId)), timeout]);
    return snap.exists() ? decodePublicLive(snap.data().payload) : null;
  } finally {
    clearTimeout(timer);
  }
}

/** Writes the copy; returns false when it is too large to store. */
export async function publishPublicLive(snapshot: PublicLiveSnapshot, payload = encodePublicLive(snapshot)): Promise<boolean> {
  if (new Blob([payload]).size > PUBLIC_LIVE_MAX_BYTES) return false;
  await setDoc(doc(db, PUBLIC_LIVE, snapshot.eventId), { payload, updatedAt: new Date().toISOString() });
  return true;
}
