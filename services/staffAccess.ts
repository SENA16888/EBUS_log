import type { AccessRole, UserAccount } from '../types';

// Mirror of elog user accounts that Firestore rules can read: staffAccess/{email}.
// Pure logic only; the Firestore reads and writes live in staffAccessPersistence.ts.

export const STAFF_ACCESS = 'staffAccess';
export const MANAGED_BY = 'elog';

export interface StaffAccessEntry {
  accountId: string;
  name: string;
  role: AccessRole;
  permissions: string[];
  active: boolean;
  managedBy: typeof MANAGED_BY;
  updatedAt: string;
}

export interface StaffAccessDoc { email: string; data: Partial<StaffAccessEntry> }

export interface StaffAccessPlan {
  upserts: { email: string; entry: StaffAccessEntry }[];
  deletes: string[];
  /** Emails used by more than one account: none of them is granted until fixed. */
  duplicates: string[];
  /** Admin entries that only an ADMIN may write; left for an admin's next session. */
  skippedAdmin: string[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (value: string | undefined | null) => (value || '').trim().toLowerCase();
export const isValidEmail = (value: string | undefined | null) => EMAIL_RE.test(normalizeEmail(value));

export const staffAccessEntry = (account: UserAccount, now: string): StaffAccessEntry => ({
  accountId: account.id,
  name: account.name,
  role: account.role,
  permissions: [...new Set(account.permissions || [])].sort(),
  active: account.isActive !== false,
  managedBy: MANAGED_BY,
  updatedAt: now
});

const sameEntry = (a: Partial<StaffAccessEntry>, b: StaffAccessEntry) =>
  a.accountId === b.accountId && a.name === b.name && a.role === b.role && a.active === b.active
  && a.managedBy === b.managedBy
  && JSON.stringify([...(a.permissions || [])].sort()) === JSON.stringify(b.permissions);

/**
 * Works out which staffAccess documents to write so they match the accounts.
 * Documents not created by elog (managedBy missing) are never touched, so an entry added by hand
 * in the Firebase console stays as a safety net.
 */
export function planStaffAccessSync(
  accounts: UserAccount[],
  existing: StaffAccessDoc[],
  options: { actorIsAdmin: boolean; now: string; excludeAccountIds?: string[] }
): StaffAccessPlan {
  const excluded = new Set(options.excludeAccountIds || []);
  const byEmail = new Map<string, UserAccount[]>();
  for (const account of accounts) {
    if (excluded.has(account.id) || !isValidEmail(account.email)) continue;
    const email = normalizeEmail(account.email);
    byEmail.set(email, [...(byEmail.get(email) || []), account]);
  }
  const duplicates = [...byEmail].filter(([, list]) => list.length > 1).map(([email]) => email).sort();
  const desired = new Map<string, StaffAccessEntry>();
  for (const [email, list] of byEmail) {
    if (list.length === 1) desired.set(email, staffAccessEntry(list[0], options.now));
  }
  const current = new Map(existing.map(item => [item.email, item.data]));
  const plan: StaffAccessPlan = { upserts: [], deletes: [], duplicates, skippedAdmin: [] };
  const adminOnly = (email: string, ...roles: (string | undefined)[]) => {
    if (options.actorIsAdmin || !roles.includes('ADMIN')) return false;
    plan.skippedAdmin.push(email);
    return true;
  };

  for (const [email, entry] of desired) {
    const before = current.get(email);
    if (before && sameEntry(before, entry)) continue;
    if (before && before.managedBy !== MANAGED_BY) continue;
    if (adminOnly(email, entry.role, before?.role)) continue;
    plan.upserts.push({ email, entry });
  }
  for (const [email, data] of current) {
    if (desired.has(email) || data.managedBy !== MANAGED_BY) continue;
    if (adminOnly(email, data.role)) continue;
    plan.deletes.push(email);
  }
  plan.upserts.sort((a, b) => a.email.localeCompare(b.email));
  plan.deletes.sort();
  plan.skippedAdmin.sort();
  return plan;
}

export type StaffSessionState =
  | { status: 'checking' }
  | { status: 'signedOut' }
  | { status: 'denied'; email: string; reason: 'NOT_VERIFIED' | 'NOT_STAFF' | 'INACTIVE' | 'ERROR' }
  | { status: 'ready'; email: string; accountId: string; role: AccessRole };

/** Decides what a signed-in Google user may do, from their own staffAccess entry. */
export function resolveStaffSession(
  user: { email: string | null; emailVerified: boolean; isAnonymous: boolean } | null,
  entry: Partial<StaffAccessEntry> | null
): StaffSessionState {
  if (!user || user.isAnonymous || !user.email) return { status: 'signedOut' };
  const email = normalizeEmail(user.email);
  if (!user.emailVerified) return { status: 'denied', email, reason: 'NOT_VERIFIED' };
  if (!entry || !entry.accountId) return { status: 'denied', email, reason: 'NOT_STAFF' };
  if (entry.active !== true) return { status: 'denied', email, reason: 'INACTIVE' };
  return { status: 'ready', email, accountId: entry.accountId, role: (entry.role || 'STAFF') as AccessRole };
}

export const STAFF_DENIED_MESSAGES: Record<'NOT_VERIFIED' | 'NOT_STAFF' | 'INACTIVE' | 'ERROR', string> = {
  NOT_VERIFIED: 'Email Google này chưa được xác minh.',
  NOT_STAFF: 'Email này chưa được gắn với tài khoản elog nào. Nhờ admin nhập email trong Phân quyền.',
  INACTIVE: 'Tài khoản elog gắn với email này đang bị tắt.',
  ERROR: 'Không kiểm tra được quyền truy cập. Kiểm tra mạng rồi thử lại.'
};
