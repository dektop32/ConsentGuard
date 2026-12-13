import { prisma } from './db';
import { verifyAuditChain } from './audit';
import { currentPolicyVersion } from './consent-service';
import { SEED_PURPOSES } from './seed-data';

/**
 * Analytics computed from the audit trail and current consent states.
 * Everything is derived from data we already store, so the numbers always
 * agree with the audit chain that auditors verify.
 */

const DAY = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const CONSENT_ACTIONS = ['consent.granted', 'consent.withdrawn', 'consent.expired', 'consent.reconsent_required'];

function istDate(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export async function overview() {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [users, purposes, optionalPurposes, grantedOptional, withdrawalsWeek, policyVersion, chain, recent] = await Promise.all([
    prisma.user.count({ where: { role: 'USER', status: 'ACTIVE' } }),
    prisma.purpose.count({ where: { active: true } }),
    prisma.purpose.count({ where: { active: true, mandatory: false } }),
    prisma.consent.count({ where: { status: 'GRANTED', purpose: { mandatory: false, active: true } } }),
    prisma.auditLog.count({ where: { action: 'consent.withdrawn', createdAt: { gte: weekAgo } } }),
    currentPolicyVersion(),
    verifyAuditChain(),
    prisma.auditLog.findMany({ orderBy: { seq: 'desc' }, take: 12 }),
  ]);
  const eligible = users * optionalPurposes;
  return {
    users,
    activePurposes: purposes,
    consentRate: eligible ? Math.round((grantedOptional / eligible) * 1000) / 10 : 0,
    withdrawalsThisWeek: withdrawalsWeek,
    policyVersion,
    auditChain: { valid: chain.valid, checked: chain.checked, brokenAt: chain.brokenAt, headHash: chain.headHash },
    recentActivity: recent.map((r) => ({
      id: r.id,
      seq: r.seq,
      action: r.action,
      summary: r.summary,
      actorRole: r.actorRole,
      createdAt: r.createdAt,
    })),
  };
}

/** Daily series for the last `days` days: new grants, withdrawals and active grants at day end. */
export async function timeseries(days: number) {
  const now = new Date();
  const start = new Date(now.getTime() - days * DAY);
  // Replay every consent event so we know the state at each day's end.
  const events = await prisma.auditLog.findMany({
    where: { action: { in: CONSENT_ACTIONS }, createdAt: { lte: now } },
    orderBy: { seq: 'asc' },
    select: { action: true, subjectId: true, purposeId: true, createdAt: true },
  });
  const state = new Map<string, 'GRANTED' | 'OTHER'>();
  const perDay = new Map<string, { grants: number; withdrawals: number; active: number }>();
  const dayKeys: string[] = [];
  for (let d = days; d >= 0; d--) dayKeys.push(istDate(new Date(now.getTime() - d * DAY)));
  for (const k of dayKeys) perDay.set(k, { grants: 0, withdrawals: 0, active: 0 });

  let idx = 0;
  for (const key of dayKeys) {
    const endOfDay = new Date(new Date(`${key}T23:59:59+05:30`).getTime());
    while (idx < events.length && events[idx].createdAt <= endOfDay) {
      const e = events[idx++];
      const k = `${e.subjectId}:${e.purposeId}`;
      if (e.action === 'consent.granted') state.set(k, 'GRANTED');
      else state.set(k, 'OTHER');
      const bucket = perDay.get(istDate(e.createdAt));
      if (bucket && e.createdAt >= start) {
        if (e.action === 'consent.granted') bucket.grants++;
        if (e.action === 'consent.withdrawn') bucket.withdrawals++;
      }
    }
    const b = perDay.get(key)!;
    b.active = [...state.values()].filter((v) => v === 'GRANTED').length;
  }
  return dayKeys.map((date) => ({ date, ...perDay.get(date)! }));
}

export async function byPurpose() {
  const [purposes, consents, users] = await Promise.all([
    prisma.purpose.findMany({ orderBy: { position: 'asc' } }),
    prisma.consent.findMany({ select: { purposeId: true, status: true } }),
    prisma.user.count({ where: { role: 'USER', status: 'ACTIVE' } }),
  ]);
  return purposes.map((p) => {
    const mine = consents.filter((c) => c.purposeId === p.id);
    const granted = mine.filter((c) => c.status === 'GRANTED').length;
    const withdrawn = mine.filter((c) => c.status === 'WITHDRAWN').length;
    const pending = mine.filter((c) => c.status === 'PENDING').length;
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      tone: p.tone,
      mandatory: p.mandatory,
      granted,
      withdrawn,
      pending,
      rate: users ? Math.round((granted / users) * 1000) / 10 : 0,
    };
  });
}

export async function funnel(days: number) {
  const since = new Date(Date.now() - days * DAY);
  const rows = await prisma.auditLog.findMany({
    where: { action: { in: ['consent.viewed', 'consent.granted', 'consent.withdrawn'] }, createdAt: { gte: since } },
    select: { action: true, subjectId: true },
  });
  const distinct = (action: string) => new Set(rows.filter((r) => r.action === action).map((r) => r.subjectId)).size;
  const viewed = distinct('consent.viewed');
  const granted = distinct('consent.granted');
  const withdrawn = distinct('consent.withdrawn');
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  return {
    days,
    steps: [
      { label: 'Viewed consent centre', value: viewed, rate: 100 },
      { label: 'Granted at least one purpose', value: granted, rate: pct(granted, viewed) },
      { label: 'Later withdrew a purpose', value: withdrawn, rate: pct(withdrawn, granted) },
    ],
  };
}

/** Consent outcomes grouped by the policy version they were recorded under. */
export async function policyImpact() {
  const policies = await prisma.policyVersion.findMany({ where: { status: { not: 'DRAFT' } }, orderBy: { version: 'asc' } });
  const rows = await prisma.auditLog.findMany({
    where: { action: { in: ['consent.granted', 'consent.withdrawn', 'consent.reconsent_required'] } },
    select: { action: true, payload: true },
  });
  return policies.map((p) => {
    const under = rows.filter((r) => {
      try {
        return (JSON.parse(r.payload) as { policyVersion?: number }).policyVersion === p.version;
      } catch {
        return false;
      }
    });
    const grants = under.filter((r) => r.action === 'consent.granted').length;
    const withdrawals = under.filter((r) => r.action === 'consent.withdrawn').length;
    const reconsent = under.filter((r) => r.action === 'consent.reconsent_required').length;
    return { version: p.version, title: p.title, status: p.status, forceReconsent: p.forceReconsent, grants, withdrawals, reconsent, withdrawalRate: grants ? Math.round((withdrawals / grants) * 1000) / 10 : 0 };
  });
}

/** Activity heatmap: consent events by weekday (Mon=0) and hour, in IST. */
export async function heatmap(days = 60) {
  const since = new Date(Date.now() - days * DAY);
  const rows = await prisma.auditLog.findMany({
    where: { action: { startsWith: 'consent.' }, createdAt: { gte: since } },
    select: { createdAt: true },
  });
  const grid: number[][] = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  let max = 0;
  for (const r of rows) {
    const ist = new Date(r.createdAt.getTime() + IST_OFFSET_MS);
    const day = (ist.getUTCDay() + 6) % 7; // Monday = 0
    grid[day][ist.getUTCHours()]++;
    max = Math.max(max, grid[day][ist.getUTCHours()]);
  }
  return { grid, max, timezone: 'Asia/Kolkata' };
}

export function purposeCodes(): string[] {
  return SEED_PURPOSES.map((p) => p.code);
}
