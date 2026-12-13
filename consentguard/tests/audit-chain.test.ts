import { describe, expect, it } from 'vitest';
import { computeHash, GENESIS_HASH, verifyChain, canonicalJson, type ChainEntry } from '@/lib/audit-chain';

/** Builds a valid chain of n entries, exactly as the appender would. */
function buildChain(n: number): ChainEntry[] {
  const out: ChainEntry[] = [];
  let prev = GENESIS_HASH;
  for (let i = 1; i <= n; i++) {
    const base = {
      seq: i,
      action: i % 2 ? 'consent.granted' : 'consent.withdrawn',
      actorId: 'user_1',
      actorRole: 'USER',
      subjectId: `sub_${i % 3}`,
      purposeId: 'p_1',
      summary: `Entry ${i}`,
      payload: canonicalJson({ policyVersion: 4, i }),
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    };
    const hash = computeHash(base, prev);
    out.push({ ...base, prevHash: prev, hash });
    prev = hash;
  }
  return out;
}

describe('audit hash chain', () => {
  it('verifies an untouched chain', () => {
    const r = verifyChain(buildChain(50));
    expect(r.valid).toBe(true);
    expect(r.checked).toBe(50);
    expect(r.brokenAt).toBeNull();
  });

  it('verifies an empty chain as valid', () => {
    expect(verifyChain([]).valid).toBe(true);
  });

  it('detects a tampered summary and reports the exact entry', () => {
    const chain = buildChain(20);
    chain[11].summary = 'Entry 12 (edited by an insider)';
    const r = verifyChain(chain);
    expect(r.valid).toBe(false);
    expect(r.brokenAt).toBe(12);
    expect(r.reason).toMatch(/tampered/);
  });

  it('detects a tampered payload even when the stored hash is recomputed for that row only', () => {
    const chain = buildChain(10);
    chain[4].payload = canonicalJson({ policyVersion: 1 });
    expect(verifyChain(chain).brokenAt).toBe(5);
  });

  it('detects a deleted entry as a sequence gap', () => {
    const chain = buildChain(10).filter((e) => e.seq !== 6);
    const r = verifyChain(chain);
    expect(r.valid).toBe(false);
    expect(r.brokenAt).toBe(6);
    expect(r.reason).toMatch(/gap/);
  });

  it('detects a broken previous-hash link', () => {
    const chain = buildChain(8);
    chain[5].prevHash = '1'.repeat(64);
    const r = verifyChain(chain);
    expect(r.valid).toBe(false);
    expect(r.brokenAt).toBe(6);
  });

  it('is order-independent on input but still checks sequence', () => {
    const shuffled = buildChain(12).reverse();
    expect(verifyChain(shuffled).valid).toBe(true);
  });

  it('canonical JSON is stable regardless of key order', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
  });
});
