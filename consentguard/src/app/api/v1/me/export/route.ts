import { prisma } from '@/lib/db';
import { ApiError, handle, parseQuery } from '@/lib/http';
import { can } from '@/lib/constants';
import { requireUser } from '@/lib/auth';
import { z } from 'zod';
import { toUserDto } from '@/lib/users';
import { canonicalJson } from '@/lib/audit-chain';
import { appendAudit } from '@/lib/audit';

const Q = z.object({ format: z.enum(['json', 'csv']).default('json'), userId: z.string().optional() });

/**
 * Data-access right: exports everything we hold about a data principal.
 * Users export themselves; compliance roles may export any principal.
 */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const q = parseQuery(req, Q);
  const subjectId = q.userId && q.userId !== p.id ? q.userId : p.id;
  if (subjectId !== p.id && !can(p.role, 'users:read')) throw new ApiError(403, 'FORBIDDEN', 'You can only export your own data.');

  const user = await prisma.user.findUnique({ where: { id: subjectId } });
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'No such account.');
  const [consents, receipts, notifications, audit] = await Promise.all([
    prisma.consent.findMany({ where: { userId: subjectId }, include: { purpose: true } }),
    prisma.receipt.findMany({ where: { userId: subjectId }, orderBy: { createdAt: 'desc' } }),
    prisma.notification.findMany({ where: { userId: subjectId }, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.auditLog.findMany({ where: { subjectId }, orderBy: { seq: 'asc' } }),
  ]);
  const data = {
    exportedAt: new Date().toISOString(),
    profile: toUserDto(user),
    consents: consents.map((c) => ({
      purpose: c.purpose.name,
      purposeCode: c.purpose.code,
      status: c.status,
      policyVersion: c.policyVersion,
      grantedAt: c.grantedAt,
      withdrawnAt: c.withdrawnAt,
      expiresAt: c.expiresAt,
    })),
    receipts: receipts.map((r) => ({ id: r.id, action: r.action, policyVersion: r.policyVersion, hash: r.hash, createdAt: r.createdAt })),
    notifications: notifications.map((n) => ({ title: n.title, body: n.body, createdAt: n.createdAt })),
    auditTrail: audit.map((a) => ({ seq: a.seq, action: a.action, summary: a.summary, createdAt: a.createdAt, hash: a.hash })),
  };

  // Record the export itself in the audit trail (the exporter is accountable for it).
  await appendAudit({ action: 'data.exported', actorId: p.id, actorRole: p.role, subjectId, summary: `Data export (${q.format.toUpperCase()}) generated` });
  await prisma.dataRequest.create({ data: { userId: subjectId, type: 'EXPORT', status: 'COMPLETED', note: q.format.toUpperCase(), completedAt: new Date() } });

  if (q.format === 'csv') {
    const rows: string[][] = [['section', 'purpose', 'status', 'policy_version', 'granted_at', 'withdrawn_at', 'expires_at']];
    for (const c of data.consents) rows.push(['consent', c.purpose, c.status, String(c.policyVersion), iso(c.grantedAt), iso(c.withdrawnAt), iso(c.expiresAt)]);
    for (const r of data.receipts) rows.push(['receipt', r.id, r.action, String(r.policyVersion), iso(r.createdAt), '', r.hash]);
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    return new Response(csv, {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="consentguard-${user.id}.csv"` },
    });
  }
  return new Response(canonicalJson(data), {
    headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="consentguard-${user.id}.json"` },
  });
});

function iso(d: Date | null | undefined) {
  return d ? d.toISOString() : '';
}

/** RFC 4180 escaping, plus neutralising spreadsheet formula injection. */
function csvCell(v: string): string {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}
