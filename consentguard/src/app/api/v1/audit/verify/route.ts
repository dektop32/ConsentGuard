import { handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit, verifyAuditChain } from '@/lib/audit';
import { prisma } from '@/lib/db';

/**
 * Verifies the whole hash chain. Returns the first broken entry (brokenAt) and a
 * per-block validity list the UI uses to animate block-by-block verification.
 */
export const GET = handle(async (req) => {
  const p = await requireCapability(req, 'audit:verify');
  const result = await verifyAuditChain();
  const rows = await prisma.auditLog.findMany({ orderBy: { seq: 'asc' }, select: { seq: true, hash: true, action: true, createdAt: true }, take: 2000 });
  const blocks = rows.map((r) => ({
    seq: r.seq,
    hash: r.hash,
    action: r.action,
    createdAt: r.createdAt,
    valid: result.brokenAt === null || r.seq < result.brokenAt,
  }));
  await appendAudit({ action: 'audit.verified', actorId: p.id, actorRole: p.role, summary: result.valid ? `Chain verified: ${result.checked} entries intact` : `Chain BROKEN at entry #${result.brokenAt}`, payload: { valid: result.valid, checked: result.checked, brokenAt: result.brokenAt } });
  return ok({ ...result, blocks });
});
