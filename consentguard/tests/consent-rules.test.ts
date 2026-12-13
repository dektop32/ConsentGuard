import { describe, expect, it } from 'vitest';
import { checkAccess, consentHealthScore, decideGrant, decideWithdraw, isExpiringSoon, onPolicyPublished, type PurposeRule } from '@/lib/consent-rules';

const DAY = 86_400_000;
const now = new Date('2026-12-01T10:00:00Z');
const optional: PurposeRule = { code: 'MARKETING', mandatory: false, active: true, consentValidityDays: 180 };
const mandatory: PurposeRule = { code: 'SERVICE_DELIVERY', mandatory: true, active: true, consentValidityDays: 3650 };

describe('grant rules', () => {
  it('grants a new purpose and sets expiry from the validity window', () => {
    const d = decideGrant(optional, null, 4, now);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.changed).toBe(true);
    expect(d.next.status).toBe('GRANTED');
    expect(d.next.policyVersion).toBe(4);
    expect(d.next.expiresAt!.getTime() - now.getTime()).toBe(180 * DAY);
  });

  it('is idempotent: granting an already-granted, current consent changes nothing', () => {
    const first = decideGrant(optional, null, 4, now);
    if (!first.ok) throw new Error('setup');
    const again = decideGrant(optional, first.next, 4, new Date(now.getTime() + DAY));
    expect(again.ok && again.changed).toBe(false);
  });

  it('re-grants when the policy version moved on', () => {
    const current = { status: 'GRANTED' as const, policyVersion: 3, expiresAt: new Date(now.getTime() + 90 * DAY) };
    const d = decideGrant(optional, current, 4, now);
    expect(d.ok && d.changed).toBe(true);
  });

  it('re-grants an expired consent', () => {
    const expired = { status: 'GRANTED' as const, policyVersion: 4, expiresAt: new Date(now.getTime() - DAY) };
    const d = decideGrant(optional, expired, 4, now);
    expect(d.ok && d.changed).toBe(true);
  });

  it('refuses inactive purposes', () => {
    const d = decideGrant({ ...optional, active: false }, null, 4, now);
    expect(d).toEqual({ ok: false, error: 'PURPOSE_INACTIVE' });
  });
});

describe('withdraw rules', () => {
  it('refuses to withdraw a mandatory purpose', () => {
    expect(decideWithdraw(mandatory, null, 4)).toEqual({ ok: false, error: 'MANDATORY_PURPOSE' });
  });

  it('withdraws an optional purpose and is idempotent on repeat', () => {
    const granted = { status: 'GRANTED' as const, policyVersion: 4, expiresAt: null };
    const first = decideWithdraw(optional, granted, 4);
    expect(first.ok && first.changed && first.next.status === 'WITHDRAWN').toBe(true);
    if (!first.ok) return;
    const second = decideWithdraw(optional, first.next, 4);
    expect(second.ok && second.changed).toBe(false);
  });
});

describe('access checks (consent-check API)', () => {
  it('allows mandatory purposes without any consent row', () => {
    expect(checkAccess(mandatory, null, now)).toEqual({ allowed: true, reason: 'mandatory' });
  });
  it('denies optional purposes with no consent', () => {
    expect(checkAccess(optional, null, now)).toEqual({ allowed: false, reason: 'no_consent' });
  });
  it('denies withdrawn, pending and expired consents with distinct reasons', () => {
    expect(checkAccess(optional, { status: 'WITHDRAWN', policyVersion: 1, expiresAt: null }, now).reason).toBe('withdrawn');
    expect(checkAccess(optional, { status: 'PENDING', policyVersion: 1, expiresAt: null }, now).reason).toBe('pending');
    expect(checkAccess(optional, { status: 'GRANTED', policyVersion: 1, expiresAt: new Date(now.getTime() - 1) }, now).reason).toBe('expired');
  });
  it('allows a live grant and denies inactive purposes even when granted', () => {
    expect(checkAccess(optional, { status: 'GRANTED', policyVersion: 1, expiresAt: new Date(now.getTime() + DAY) }, now).allowed).toBe(true);
    expect(checkAccess({ ...optional, active: false }, { status: 'GRANTED', policyVersion: 1, expiresAt: null }, now).reason).toBe('purpose_inactive');
  });
});

describe('policy publish and re-consent', () => {
  it('forced re-consent moves optional grants to PENDING', () => {
    const next = onPolicyPublished(optional, { status: 'GRANTED', policyVersion: 1, expiresAt: null }, 2, true);
    expect(next?.status).toBe('PENDING');
  });
  it('non-forced publish leaves optional grants alone', () => {
    const next = onPolicyPublished(optional, { status: 'GRANTED', policyVersion: 1, expiresAt: null }, 2, false);
    expect(next?.status).toBe('GRANTED');
  });
  it('mandatory purposes stay granted and move to the new version', () => {
    const next = onPolicyPublished(mandatory, { status: 'GRANTED', policyVersion: 1, expiresAt: null }, 2, true);
    expect(next).toEqual({ status: 'GRANTED', policyVersion: 2, expiresAt: null });
  });
});

describe('reminders and health score', () => {
  it('flags grants expiring within 30 days, not those further out', () => {
    expect(isExpiringSoon({ status: 'GRANTED', policyVersion: 1, expiresAt: new Date(now.getTime() + 10 * DAY) }, now)).toBe(true);
    expect(isExpiringSoon({ status: 'GRANTED', policyVersion: 1, expiresAt: new Date(now.getTime() + 60 * DAY) }, now)).toBe(false);
  });
  it('scores health over optional purposes only', () => {
    const live = { status: 'GRANTED' as const, policyVersion: 1, expiresAt: new Date(now.getTime() + DAY) };
    const score = consentHealthScore([
      { mandatory: true, state: null, now },
      { mandatory: false, state: live, now },
      { mandatory: false, state: null, now },
      { mandatory: false, state: { status: 'WITHDRAWN', policyVersion: 1, expiresAt: null }, now },
    ]);
    expect(score).toBe(33);
    expect(consentHealthScore([{ mandatory: true, state: null, now }])).toBe(100);
  });
});
