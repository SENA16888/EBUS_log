import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { auth, db } from './firebaseService';
import { STAFF_ACCESS, normalizeEmail, resolveStaffSession, type StaffAccessDoc, type StaffAccessPlan, type StaffSessionState } from './staffAccess';

// Staff sign-in with Google (Phase 1B) and the staffAccess mirror that Firestore rules read.

/** Calls back with the staff session whenever the Firebase user changes. */
export function watchStaffSession(onChange: (state: StaffSessionState) => void): () => void {
  let latest = 0;
  return onAuthStateChanged(auth, async user => {
    const run = ++latest;
    if (!user || user.isAnonymous || !user.email) {
      onChange({ status: 'signedOut' });
      return;
    }
    onChange({ status: 'checking' });
    try {
      const snap = await getDoc(doc(db, STAFF_ACCESS, normalizeEmail(user.email)));
      if (run !== latest) return;
      onChange(resolveStaffSession(user, snap.exists() ? snap.data() : null));
    } catch (error) {
      console.error('Staff access check failed:', error);
      if (run !== latest) return;
      // Under the new rules a non-staff email cannot read the entry at all.
      const code = (error as { code?: string })?.code;
      onChange(code === 'permission-denied'
        ? resolveStaffSession(user, null)
        : { status: 'denied', email: normalizeEmail(user.email), reason: 'ERROR' });
    }
  });
}

export async function signInStaffWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    throw error;
  }
}

export const signOutStaff = () => signOut(auth);

export async function loadStaffAccessDocs(): Promise<StaffAccessDoc[]> {
  const snap = await getDocs(collection(db, STAFF_ACCESS));
  return snap.docs.map(item => ({ email: item.id, data: item.data() }));
}

/** Applies a sync plan one document at a time; returns what failed instead of stopping. */
export async function applyStaffAccessPlan(plan: StaffAccessPlan): Promise<{ failed: string[] }> {
  const failed: string[] = [];
  for (const { email, entry } of plan.upserts) {
    try { await setDoc(doc(db, STAFF_ACCESS, email), entry); } catch (error) { console.error('staffAccess write failed', email, error); failed.push(email); }
  }
  for (const email of plan.deletes) {
    try { await deleteDoc(doc(db, STAFF_ACCESS, email)); } catch (error) { console.error('staffAccess delete failed', email, error); failed.push(email); }
  }
  return { failed };
}

export const GOOGLE_SIGN_IN_ERRORS: Record<string, string> = {
  'auth/unauthorized-domain': 'Tên miền này chưa được thêm vào Firebase (Authentication → Settings → Authorized domains).',
  'auth/operation-not-allowed': 'Đăng nhập Google chưa được bật trong Firebase (Authentication → Sign-in method).',
  'auth/network-request-failed': 'Mất kết nối mạng. Thử lại sau.'
};
