import { createHash } from 'crypto';

/**
 * Pure hash-chain logic. No database access here, so it can be unit-tested
 * (including tamper detection) without any infrastructure.
 *
 * Each entry's hash = SHA-256 over a canonical, pipe-delimited string that
 * includes the previous entry's hash. Changing any byte of any past entry
 * therefore breaks every hash after it, which `verifyChain` detects.
 */

export const GENESIS_HASH = '0'.repeat(64);

export interface ChainEntry {
  seq: number;
  action: string;
  actorId: string;
  actorRole: string;
  subjectId: string;
  purposeId: string;
  summary: string;
  payload: string; // canonical JSON string
  createdAt: Date | string;
  prevHash: string;
  hash: string;
}

export type ChainEntryInput = Omit<ChainEntry, 'prevHash' | 'hash'>;

/** Canonical JSON: object keys sorted recursively so the hash is stable. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      out[k] = sortKeys((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

function iso(d: Date | string): string {
  return typeof d === 'string' ? new Date(d).toISOString() : d.toISOString();
}

/** Computes the SHA-256 hash for an entry given the previous hash. */
export function computeHash(entry: ChainEntryInput, prevHash: string): string {
  const canonical = [
    String(entry.seq),
    prevHash,
    entry.action,
    entry.actorId,
    entry.actorRole,
    entry.subjectId,
    entry.purposeId,
    entry.summary,
    entry.payload,
    iso(entry.createdAt),
  ].join('|');
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export interface VerifyResult {
  valid: boolean;
  checked: number;
  /** Sequence number of the first entry that fails verification, or null. */
  brokenAt: number | null;
  reason: string | null;
  headHash: string;
}

/**
 * Walks the chain in sequence order and returns the FIRST broken entry.
 * Checks: contiguous sequence numbers, correct prevHash linkage, and that the
 * recomputed hash matches the stored hash.
 */
export function verifyChain(entries: ChainEntry[]): VerifyResult {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS_HASH;
  let expectedSeq = 1;
  for (const e of sorted) {
    if (e.seq !== expectedSeq) {
      return fail(sorted, expectedSeq, `Sequence gap: expected ${expectedSeq}, found ${e.seq}`);
    }
    if (e.prevHash !== prev) {
      return fail(sorted, e.seq, 'Previous-hash link does not match the preceding entry');
    }
    const recomputed = computeHash(e, prev);
    if (recomputed !== e.hash) {
      return fail(sorted, e.seq, 'Entry content does not match its stored hash (tampered)');
    }
    prev = e.hash;
    expectedSeq += 1;
  }
  return { valid: true, checked: sorted.length, brokenAt: null, reason: null, headHash: prev };
}

function fail(sorted: ChainEntry[], seq: number, reason: string): VerifyResult {
  const head = sorted.length ? sorted[sorted.length - 1].hash : GENESIS_HASH;
  return { valid: false, checked: sorted.length, brokenAt: seq, reason, headHash: head };
}
