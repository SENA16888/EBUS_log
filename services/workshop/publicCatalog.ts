import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db, initializeAuth } from '../firebaseService';
import type { WorkshopPublicCatalog } from './catalog';

// Bản công khai là một document đã lọc. Trang web công khai chỉ đọc document này và
// không đọc collection nội bộ. Trang đăng nhập ẩn danh trước khi đọc, vì rules hiện chỉ cho
// người đã đăng nhập đọc; máy mới chưa có phiên ẩn danh sẽ bị "Missing or insufficient permissions".
export const WORKSHOP_PUBLIC_DOC = ['workshopPublic', 'catalog'] as const;
const MAX_BYTES = 900_000;

export async function publishWorkshopCatalog(catalog: WorkshopPublicCatalog, publishedBy: string) {
  const payload = JSON.parse(JSON.stringify({ ...catalog, publishedBy }));
  const size = new Blob([JSON.stringify(payload)]).size;
  if (size > MAX_BYTES) throw new Error(`Bản phát hành quá lớn (${Math.round(size / 1024)} KB). Giới hạn khoảng 900 KB.`);
  await initializeAuth();
  await setDoc(doc(db, ...WORKSHOP_PUBLIC_DOC), payload);
  return payload as WorkshopPublicCatalog;
}

export async function loadPublicWorkshopCatalog(): Promise<WorkshopPublicCatalog | null> {
  await initializeAuth();
  const snap = await getDocFromServer(doc(db, ...WORKSHOP_PUBLIC_DOC));
  return snap.exists() ? (snap.data() as WorkshopPublicCatalog) : null;
}

export const workshopPublicUrl = (base = window.location.href) => {
  const url = new URL(base);
  url.search = '';
  url.hash = 'thu-vien';
  return url.toString();
};
export const isWorkshopPublicHash = (hash: string) => /^#thu-vien(\/|$)/.test(hash);
