import { prisma } from './db';
import { appendAudit } from './audit';
import { ApiError } from './http';
import { newReceiptId, receiptHash } from './receipts';
import { dispatchEvent } from './webhooks';
import {
  checkAccess,
  consentHealthScore,
  decideGrant,
  decideWithdraw,
  isExpiringSoon,
  onPolicyPublished,
  type ConsentState,
  type PurposeRule,
} from './consent-rules';

/**
 * Orchestrates consent changes: applies the pure rules, persists the new state,
 * appends to the audit chain, issues a receipt and emits webhooks.
 * Every mutation goes through here so no code path can skip the audit trail.
 */

export interface Actor {
  id: string;
  role: string;
  name?: string;
}

export async function currentPolicyVersion(): Promise<number> {
  const p = await prisma.policyVersion.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { version: 'desc' },
    select: { version: true },
  });
  return p?.version ?? 1;
}

function toRule(p: { code: string; mandatory: boolean; active: boolean; consentValidityDays: number }): PurposeRule {
  return { code: p.code, mandatory: p.mandatory, active: p.active, consentValidityDays: p.consentValidityDays };
}

function toState(c: { status: string; policyVersion: number; expiresAt: Date | null } | null): ConsentState | null {
  if (!c) return null;
  return { status: c.status as ConsentState['status'], policyVersion: c.policyVersion, expiresAt: c.expiresAt };
}

export interface ChangeResult {
  changed: boolean;
  consent: { purposeId: string; status: string; policyVersion: number; expiresAt: Date | null };
  receipt: { id: string; hash: string } | null;
}

type ChangeAction = 'grant' | 'withdraw';

/**
 * Applies a grant or withdrawal for one (user, purpose) pair.
 * Returns changed=false for idempotent repeats (no audit row, no receipt).
 */
export async function changeConsent(
  userId: string,
  purposeId: string,
  action: ChangeAction,
  actor: Actor,
  now = new Date(),
): Promise<ChangeResult> {
  const purpose = await prisma.purpose.findUnique({ where: { id: purposeId } });
  if (!purpose) throw new ApiError(404, 'PURPOSE_NOT_FOUND', 'That purpose does not exist.');
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
  if (!user || user.status !== 'ACTIVE') throw new ApiError(404, 'USER_NOT_FOUND', 'That account is not available.');

  const policyVersion = await currentPolicyVersion();
  const existing = await prisma.consent.findUnique({ where: { userId_purposeId: { userId, purposeId } } });
  const current = toState(existing);
  const rule = toRule(purpose);

  const decision =
    action === 'grant'
      ? decideGrant(rule, current, policyVersion, now)
      : decideWithdraw(rule, current, policyVersion);

  if (!decision.ok) {
    if (decision.error === 'MANDATORY_PURPOSE') {
      throw new ApiError(409, 'MANDATORY_PURPOSE', `${purpose.name} is essential to the service and cannot be withdrawn.`);
    }
    throw new ApiError(409, 'PURPOSE_INACTIVE', `${purpose.name} is paused right now, so it cannot be granted.`);
  }

  const { next } = decision;
  const consentRow = {
    status: next.status,
    policyVersion: next.policyVersion,
    grantedAt: next.status === 'GRANTED' ? now : existing?.grantedAt ?? null,
    withdrawnAt: next.status === 'WITHDRAWN' ? now : null,
    expiresAt: next.expiresAt,
    reminderSentAt: null,
  };

  if (!decision.changed) {
    return {
      changed: false,
      consent: { purposeId, status: next.status, policyVersion: next.policyVersion, expiresAt: next.expiresAt },
      receipt: null,
    };
  }

  const verb = action === 'grant' ? 'granted' : 'withdrawn';
  const auditAction = action === 'grant' ? 'consent.granted' : 'consent.withdrawn';
  const summary = `${purpose.name} ${verb} (policy v${policyVersion})`;
  const receiptId = newReceiptId();

  await prisma.consent.upsert({
    where: { userId_purposeId: { userId, purposeId } },
    create: { userId, purposeId, ...consentRow },
    update: consentRow,
  });

  const audit = await appendAudit({
    action: auditAction,
    actorId: actor.id,
    actorRole: actor.role,
    subjectId: userId,
    purposeId,
    summary,
    payload: { policyVersion, status: next.status, receiptId },
    createdAt: now,
  });

  const receiptFields = {
    id: receiptId,
    userId,
    purposeId,
    action: next.status,
    policyVersion,
    auditSeq: audit.seq,
    createdAt: now,
  };
  const hash = receiptHash(receiptFields);
  await prisma.receipt.create({
    data: {
      id: receiptId,
      userId,
      purposeId,
      action: next.status,
      policyVersion,
      summary,
      hash,
      auditSeq: audit.seq,
      createdAt: now,
    },
  });

  await notify(userId, 'consent', action === 'grant' ? 'Consent recorded' : 'Consent withdrawn', summary);
  void dispatchEvent(action === 'grant' ? 'consent.granted' : 'consent.withdrawn', {
    subjectId: userId,
    purposeCode: purpose.code,
    status: next.status,
    policyVersion,
    receiptId,
  });

  return {
    changed: true,
    consent: { purposeId, status: next.status, policyVersion, expiresAt: next.expiresAt },
    receipt: { id: receiptId, hash },
  };
}

/** Re-confirms every purpose that needs re-consent (after a forced policy publish). */
export async function reconsentAll(userId: string, actor: Actor): Promise<number> {
  const pending = await prisma.consent.findMany({
    where: { userId, status: 'PENDING', purpose: { mandatory: false, active: true } },
    select: { purposeId: true },
  });
  let n = 0;
  for (const c of pending) {
    const r = await changeConsent(userId, c.purposeId, 'grant', actor);
    if (r.changed) n++;
  }
  return n;
}

export async function notify(userId: string, kind: string, title: string, body: string) {
  await prisma.notification.create({ data: { userId, kind, title, body } });
}

/**
 * Publishes a policy version. With forceReconsent, every non-mandatory grant
 * moves to PENDING and the user receives a re-consent notification.
 */
export async function publishPolicy(policyId: string, forceReconsent: boolean, actor: Actor) {
  const policy = await prisma.policyVersion.findUnique({ where: { id: policyId } });
  if (!policy) throw new ApiError(404, 'POLICY_NOT_FOUND', 'That policy version does not exist.');
  if (policy.status === 'PUBLISHED') throw new ApiError(409, 'ALREADY_PUBLISHED', 'This version is already published.');

  const now = new Date();
  await prisma.$transaction([
    prisma.policyVersion.updateMany({ where: { status: 'PUBLISHED' }, data: { status: 'SUPERSEDED' } }),
    prisma.policyVersion.update({
      where: { id: policyId },
      data: { status: 'PUBLISHED', forceReconsent, publishedAt: now, createdBy: actor.name ?? actor.id },
    }),
  ]);

  const consents = await prisma.consent.findMany({ include: { purpose: true } });
  let affected = 0;
  for (const c of consents) {
    const next = onPolicyPublished(toRule(c.purpose), toState(c), policy.version, forceReconsent);
    if (!next) continue;
    if (next.status !== c.status || next.policyVersion !== c.policyVersion) {
      await prisma.consent.update({
        where: { id: c.id },
        data: { status: next.status, policyVersion: next.policyVersion },
      });
      if (next.status === 'PENDING') {
        affected++;
        await notify(c.userId, 'policy', 'Please re-confirm your consent', `${policy.title} changed how we handle ${c.purpose.name}.`);
      }
    }
  }

  await appendAudit({
    action: 'policy.published',
    actorId: actor.id,
    actorRole: actor.role,
    summary: `Policy v${policy.version} published${forceReconsent ? ' with forced re-consent' : ''}`,
    payload: { version: policy.version, forceReconsent, affectedConsents: affected },
    createdAt: now,
  });
  void dispatchEvent('policy.published', { version: policy.version, forceReconsent });
  return { version: policy.version, affectedConsents: affected };
}

/**
 * Maintenance sweep: expires grants past their validity and sends one
 * reminder per grant when it is within 30 days of expiry.
 */
export async function runConsentMaintenance(now = new Date()) {
  const live = await prisma.consent.findMany({
    where: { status: 'GRANTED' },
    include: { purpose: true },
  });
  let expired = 0;
  let reminders = 0;
  for (const c of live) {
    const state = toState(c)!;
    if (c.expiresAt && c.expiresAt.getTime() <= now.getTime()) {
      await prisma.consent.update({ where: { id: c.id }, data: { status: 'PENDING' } });
      await appendAudit({
        action: 'consent.expired',
        subjectId: c.userId,
        purposeId: c.purposeId,
        summary: `${c.purpose.name} consent expired`,
        payload: { policyVersion: c.policyVersion },
        createdAt: now,
      });
      await notify(c.userId, 'reminder', 'Consent expired', `Your consent for ${c.purpose.name} has expired. Please renew it if you still want this.`);
      expired++;
    } else if (isExpiringSoon(state, now) && !c.reminderSentAt) {
      await prisma.consent.update({ where: { id: c.id }, data: { reminderSentAt: now } });
      await notify(c.userId, 'reminder', 'Consent expiring soon', `Your consent for ${c.purpose.name} renews in less than 30 days.`);
      reminders++;
    }
  }
  return { expired, reminders };
}

/** Per-user consent health (0-100) over the active, non-mandatory purposes. */
export async function healthScoreFor(userId: string, now = new Date()): Promise<number> {
  const purposes = await prisma.purpose.findMany({ where: { active: true } });
  const consents = await prisma.consent.findMany({ where: { userId } });
  const byPurpose = new Map(consents.map((c) => [c.purposeId, c]));
  return consentHealthScore(
    purposes.map((p) => ({ mandatory: p.mandatory, state: toState(byPurpose.get(p.id) ?? null), now })),
  );
}

/** Access decision used by the consent-check API. */
export async function checkSubjectAccess(subject: string, purposeCode: string, now = new Date()) {
  const purpose = await prisma.purpose.findUnique({ where: { code: purposeCode } });
  if (!purpose) return { found: false as const };
  const user = await prisma.user.findFirst({
    where: { OR: [{ id: subject }, { email: subject.toLowerCase() }] },
    select: { id: true },
  });
  const consent = user
    ? await prisma.consent.findUnique({ where: { userId_purposeId: { userId: user.id, purposeId: purpose.id } } })
    : null;
  const decision = checkAccess(toRule(purpose), toState(consent), now);
  return {
    found: true as const,
    subjectFound: !!user,
    purpose: purpose.code,
    policyVersion: await currentPolicyVersion(),
    ...decision,
  };
}
