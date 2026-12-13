import { createHash, randomBytes } from 'crypto';

/**
 * Consent receipts: a tamper-evident proof of each consent action.
 * The receipt hash covers the receipt's content and the audit sequence it
 * points to, so the public verify page can recompute and compare it.
 */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alike characters

export function newReceiptId(): string {
  const bytes = randomBytes(10);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `RCP-${s.slice(0, 5)}-${s.slice(5, 10)}`;
}

export interface ReceiptFields {
  id: string;
  userId: string;
  purposeId: string;
  action: string;
  policyVersion: number;
  auditSeq: number;
  createdAt: Date | string;
}

export function receiptHash(f: ReceiptFields): string {
  const created = typeof f.createdAt === 'string' ? f.createdAt : f.createdAt.toISOString();
  const canonical = [f.id, f.userId, f.purposeId, f.action, String(f.policyVersion), String(f.auditSeq), created].join('|');
  return createHash('sha256').update(canonical).digest('hex');
}

/** Short form of a hash for display: first 10 + last 6 characters. */
export function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : hash;
}

export function appBaseUrl(): string {
  return (process.env.APP_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export function verifyUrl(receiptId: string, hash: string): string {
  return `${appBaseUrl()}/verify/${receiptId}?h=${hash}`;
}
