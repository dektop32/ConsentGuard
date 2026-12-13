import { prisma } from '@/lib/db';
import { handle, ok, rateLimit } from '@/lib/http';
import { receiptHash } from '@/lib/receipts';

/**
 * PUBLIC verification endpoint (no login). Returns only non-personal facts:
 * whether the receipt exists, whether its hash matches, and what was recorded.
 * The subject's name and email are deliberately not returned.
 */
export const GET = handle(async (req, ctx: { params: { id: string } }) => {
  rateLimit(req, 'verify', 120);
  const hParam = new URL(req.url).searchParams.get('h') ?? '';
  const r = await prisma.receipt.findUnique({ where: { id: ctx.params.id } });
  if (!r) return ok({ found: false, valid: false });
  const purpose = await prisma.purpose.findUnique({ where: { id: r.purposeId }, select: { name: true } });
  const recomputed = receiptHash({ id: r.id, userId: r.userId, purposeId: r.purposeId, action: r.action, policyVersion: r.policyVersion, auditSeq: r.auditSeq, createdAt: r.createdAt });
  const audit = await prisma.auditLog.findUnique({ where: { seq: r.auditSeq }, select: { hash: true } });
  const valid = recomputed === r.hash && (!hParam || hParam === r.hash) && !!audit;
  return ok({
    found: true,
    valid,
    receiptId: r.id,
    purposeName: purpose?.name ?? 'Purpose',
    action: r.action,
    policyVersion: r.policyVersion,
    recordedAt: r.createdAt,
    hash: r.hash,
    auditSeq: r.auditSeq,
    auditLinked: !!audit,
  });
});
