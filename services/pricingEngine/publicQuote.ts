import type { QuoteResult } from './types';

/** Allowlisted customer view of a quote (spec 7.2, Q17): no cost, margin, floor, commission or internal notes. */
export interface PublicQuote {
  priceVersion: string;
  status: QuoteResult['status'];
  currency: 'VND';
  taxIncluded: false;
  lines: { code: string; label: string; quantity: number; unitPrice: number; total: number }[];
  totalBeforeVat: number;
  pricePerStudentDisplay: number;
  depositEstimate: number;
  issues: { severity: string; key: string; message: string }[];
  schedule: QuoteResult['schedule'];
  workshop: QuoteResult['workshop'];
}

export function toPublicQuote(result: QuoteResult): PublicQuote {
  return {
    priceVersion: result.versionCode,
    status: result.status,
    currency: 'VND',
    taxIncluded: false,
    lines: result.lines.map(({ code, label, quantity, unitPrice, total }) => ({ code, label, quantity, unitPrice, total })),
    totalBeforeVat: result.total,
    pricePerStudentDisplay: result.pricePerStudent,
    depositEstimate: result.deposit,
    issues: result.issues.map(({ severity, key, messagePublic }) => ({ severity, key, message: messagePublic })),
    schedule: result.schedule ? { ...result.schedule } : null,
    workshop: result.workshop ? { ...result.workshop } : null
  };
}
