import { describe, expect, it } from 'vitest';
import { diffLines, diffStats } from '@/lib/policy-diff';
import { newReceiptId, receiptHash } from '@/lib/receipts';
import { verifyChain, GENESIS_HASH } from '@/lib/audit-chain';
import { ApiError, pageMeta } from '@/lib/http';
import { initials } from '@/lib/users';
import { parseCategories } from '@/lib/purpose-dto';

describe('policy diff', () => {
  it('marks added and removed lines and keeps unchanged ones', () => {
    const ops = diffLines('a\nb\nc', 'a\nc\nd');
    expect(ops.filter((o) => o.type === 'remove').map((o) => o.text)).toEqual(['b']);
    expect(ops.filter((o) => o.type === 'add').map((o) => o.text)).toEqual(['d']);
    expect(diffStats(ops)).toEqual({ added: 1, removed: 1, unchanged: 2 });
  });
  it('reports identical documents as all-unchanged', () => {
    expect(diffStats(diffLines('x\ny', 'x\ny')).added).toBe(0);
  });
});

describe('receipts', () => {
  it('produces well-formed, unique receipt ids', () => {
    const a = newReceiptId();
    const b = newReceiptId();
    expect(a).toMatch(/^RCP-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect(a).not.toBe(b);
  });
  it('hash changes when any covered field changes', () => {
    const base = { id: 'RCP-AAAAA-BBBBB', userId: 'u', purposeId: 'p', action: 'GRANTED', policyVersion: 4, auditSeq: 9, createdAt: new Date('2026-01-01T00:00:00Z') };
    const h = receiptHash(base);
    expect(receiptHash({ ...base, action: 'WITHDRAWN' })).not.toBe(h);
    expect(receiptHash({ ...base, auditSeq: 10 })).not.toBe(h);
    expect(receiptHash(base)).toBe(h);
  });
});

describe('http helpers', () => {
  it('computes pagination metadata with at least one page', () => {
    expect(pageMeta(0, 1, 20).totalPages).toBe(1);
    expect(pageMeta(41, 2, 20).totalPages).toBe(3);
  });
  it('ApiError carries status and code', () => {
    const e = new ApiError(409, 'MANDATORY_PURPOSE', 'nope');
    expect(e.status).toBe(409);
    expect(e.code).toBe('MANDATORY_PURPOSE');
  });
});

describe('small utilities', () => {
  it('derives initials from the first and last name', () => {
    expect(initials('Arjun Sharma')).toBe('AS');
    expect(initials('Lakshmi')).toBe('L');
  });
  it('parses category JSON defensively', () => {
    expect(parseCategories('["Name","Email"]')).toEqual(['Name', 'Email']);
    expect(parseCategories('not json')).toEqual([]);
  });
  it('an empty chain verifies against the genesis hash', () => {
    expect(verifyChain([]).headHash).toBe(GENESIS_HASH);
  });
});
