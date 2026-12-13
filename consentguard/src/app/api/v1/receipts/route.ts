import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, paged, parseQuery, pageMeta } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { can } from '@/lib/constants';

const Q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  userId: z.string().optional(),
  action: z.enum(['GRANTED', 'WITHDRAWN', 'PENDING']).optional(),
});

/** Consent receipts: your own, or any principal's for compliance roles. */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const q = parseQuery(req, Q);
  const isStaff = can(p.role, 'receipts:read-all');
  if (q.userId && q.userId !== p.id && !isStaff) throw new ApiError(403, 'FORBIDDEN', 'Not allowed.');
  // Principals see only their own receipts; staff see all, or one principal when userId is given.
  const scope = !isStaff || !q.userId ? (isStaff ? {} : { userId: p.id }) : { userId: q.userId };
  const where = { ...scope, ...(q.action ? { action: q.action } : {}) };
  const [total, rows] = await Promise.all([
    prisma.receipt.count({ where }),
    prisma.receipt.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { user: { select: { name: true } } } }),
  ]);
  const purposes = new Map((await prisma.purpose.findMany({ select: { id: true, name: true } })).map((x) => [x.id, x.name]));
  return paged(
    rows.map((r) => ({
      id: r.id,
      action: r.action,
      purposeId: r.purposeId,
      purposeName: purposes.get(r.purposeId) ?? 'Purpose',
      policyVersion: r.policyVersion,
      hash: r.hash,
      auditSeq: r.auditSeq,
      createdAt: r.createdAt,
      subjectName: r.user.name,
      userId: r.userId,
    })),
    pageMeta(total, q.page, q.pageSize),
  );
});
