/**
 * Pure consent business rules (DPDP Act 2023 aligned). No I/O here.
 * The consent service applies these decisions and persists the results.
 *
 *  - Mandatory purposes (e.g. service delivery) cannot be withdrawn.
 *  - Grants are idempotent: granting an already-granted, current consent is a no-op.
 *  - Inactive purposes cannot be granted.
 *  - Consent expires after `consentValidityDays`; expired grants need re-consent.
 *  - Publishing a new policy with force re-consent sends non-mandatory grants back to PENDING.
 */

export type ConsentStatusValue = 'GRANTED' | 'WITHDRAWN' | 'PENDING';

export interface PurposeRule {
  code: string;
  mandatory: boolean;
  active: boolean;
  consentValidityDays: number;
}

export interface ConsentState {
  status: ConsentStatusValue;
  policyVersion: number;
  expiresAt: Date | null;
}

export type GrantDecision =
  | { ok: true; changed: boolean; next: ConsentState }
  | { ok: false; error: 'PURPOSE_INACTIVE' };

export type WithdrawDecision =
  | { ok: true; changed: boolean; next: ConsentState }
  | { ok: false; error: 'MANDATORY_PURPOSE' };

const DAY_MS = 24 * 60 * 60 * 1000;

export function isExpired(state: ConsentState | null, now: Date): boolean {
  return !!state?.expiresAt && state.expiresAt.getTime() <= now.getTime();
}

export function decideGrant(
  purpose: PurposeRule,
  current: ConsentState | null,
  publishedPolicyVersion: number,
  now: Date,
): GrantDecision {
  if (!purpose.active) return { ok: false, error: 'PURPOSE_INACTIVE' };

  const alreadyCurrent =
    current?.status === 'GRANTED' &&
    current.policyVersion >= publishedPolicyVersion &&
    !isExpired(current, now);
  if (alreadyCurrent && current) return { ok: true, changed: false, next: current };

  return {
    ok: true,
    changed: true,
    next: {
      status: 'GRANTED',
      policyVersion: publishedPolicyVersion,
      expiresAt: new Date(now.getTime() + purpose.consentValidityDays * DAY_MS),
    },
  };
}

export function decideWithdraw(
  purpose: PurposeRule,
  current: ConsentState | null,
  publishedPolicyVersion: number,
): WithdrawDecision {
  if (purpose.mandatory) return { ok: false, error: 'MANDATORY_PURPOSE' };
  if (current?.status === 'WITHDRAWN') {
    return { ok: true, changed: false, next: current };
  }
  return {
    ok: true,
    changed: true,
    next: { status: 'WITHDRAWN', policyVersion: publishedPolicyVersion, expiresAt: null },
  };
}

export type AccessReason =
  | 'granted'
  | 'mandatory'
  | 'purpose_inactive'
  | 'no_consent'
  | 'withdrawn'
  | 'pending'
  | 'expired';

/** Decides whether a service may process data for this purpose right now. */
export function checkAccess(
  purpose: PurposeRule,
  current: ConsentState | null,
  now: Date,
): { allowed: boolean; reason: AccessReason } {
  if (!purpose.active) return { allowed: false, reason: 'purpose_inactive' };
  if (purpose.mandatory) return { allowed: true, reason: 'mandatory' };
  if (!current) return { allowed: false, reason: 'no_consent' };
  if (current.status === 'WITHDRAWN') return { allowed: false, reason: 'withdrawn' };
  if (current.status === 'PENDING') return { allowed: false, reason: 'pending' };
  if (isExpired(current, now)) return { allowed: false, reason: 'expired' };
  return { allowed: true, reason: 'granted' };
}

/**
 * What happens to an existing consent when a new policy version is published.
 * With force re-consent, non-mandatory grants become PENDING (user must re-confirm).
 * Mandatory purposes stay granted and are moved to the new policy version.
 */
export function onPolicyPublished(
  purpose: PurposeRule,
  current: ConsentState | null,
  newVersion: number,
  forceReconsent: boolean,
): ConsentState | null {
  if (!current) return null;
  if (purpose.mandatory) {
    return current.status === 'GRANTED' ? { ...current, policyVersion: newVersion } : current;
  }
  if (forceReconsent && current.status === 'GRANTED') {
    return { ...current, status: 'PENDING' };
  }
  return current;
}

/** True when a grant expires within `windowDays` and is still live (reminder candidate). */
export function isExpiringSoon(state: ConsentState | null, now: Date, windowDays = 30): boolean {
  if (!state || state.status !== 'GRANTED' || !state.expiresAt) return false;
  const remaining = state.expiresAt.getTime() - now.getTime();
  return remaining > 0 && remaining <= windowDays * DAY_MS;
}

/** Consent health score 0-100: share of optional purposes that are granted and current. */
export function consentHealthScore(
  states: { mandatory: boolean; state: ConsentState | null; now: Date }[],
): number {
  const optional = states.filter((s) => !s.mandatory);
  if (optional.length === 0) return 100;
  const healthy = optional.filter((s) => s.state?.status === 'GRANTED' && !isExpired(s.state, s.now));
  return Math.round((healthy.length / optional.length) * 100);
}
