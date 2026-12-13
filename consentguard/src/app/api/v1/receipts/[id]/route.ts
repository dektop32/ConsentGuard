import { prisma } from '@/lib/db';
import { ApiError, handle, ok } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { can } from '@/lib/constants';
import { receiptHash } from '@/lib/receipts';

/** One receipt, with a recomputed integrity check. */
export const GET = handle(async (req, ctx: { params: { id: string } }) => {
  const p = await requireUser(req);
  const r = await prisma.receipt.findUnique({ where: { id: ctx.params.id }, include: { user: true } });
  if (!r) throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
  if (r.userId !== p.id && !can(p.role, 'receipts:read-all')) throw new ApiError(403, 'FORBIDDEN', 'Not allowed.');
  const purpose = await prisma.purpose.findUnique({ where: { id: r.purposeId } });
  const recomputed = receiptHash({ id: r.id, userId: r.userId, purposeId: r.purposeId, action: r.action, policyVersion: r.policyVersion, auditSeq: r.auditSeq, createdAt: r.createdAt });
  return ok({
    id: r.id,
    action: r.action,
    purposeName: purpose?.name ?? 'Purpose',
    policyVersion: r.policyVersion,
    summary: r.summary,
    hash: r.hash,
    auditSeq: r.auditSeq,
    createdAt: r.createdAt,
    subjectName: r.user.name,
    integrityValid: recomputed === r.hash,
  });
});
