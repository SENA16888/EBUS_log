import { collection, deleteDoc, doc, getDocsFromServer, setDoc, writeBatch } from 'firebase/firestore';
import { db, initializeAuth } from './firebaseService';
import type { WebJourney } from '../types';
import { LEGACY_WEB_JOURNEYS, normalizeJourney, WEB_JOURNEYS } from './websiteJourneys';

export async function loadWebJourneys(): Promise<WebJourney[]> {
  await initializeAuth();
  const snap = await getDocsFromServer(collection(db, WEB_JOURNEYS));
  return snap.docs.map(row => normalizeJourney({ ...row.data(), id: row.id }));
}

export async function saveWebJourney(input: Partial<WebJourney>): Promise<WebJourney> {
  const journey = normalizeJourney({ ...input, updatedAt: new Date().toISOString() });
  if (!journey.id) throw new Error('Thiếu mã điểm hành trình.');
  if (!journey.title) throw new Error('Cần nhập tên hiển thị.');
  await initializeAuth();
  await setDoc(doc(db, WEB_JOURNEYS, journey.id), journey);
  return journey;
}

export async function deleteWebJourney(id: string): Promise<void> {
  await initializeAuth();
  await deleteDoc(doc(db, WEB_JOURNEYS, id));
}

/** Writes the legacy destinations that are not in Firestore yet; returns how many were added. */
export async function importLegacyWebJourneys(existingIds: Set<string>): Promise<WebJourney[]> {
  const missing = LEGACY_WEB_JOURNEYS.filter(item => !existingIds.has(item.id));
  if (missing.length === 0) return [];
  await initializeAuth();
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  const written = missing.map(item => ({ ...item, updatedAt: now }));
  written.forEach(item => batch.set(doc(db, WEB_JOURNEYS, item.id), item));
  await batch.commit();
  return written;
}
