import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, paged, parseQuery, pageMeta } from '@/lib/http';
import { requireCapability } from '@/lib/auth';

const Q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  action: z.string().max(60).optional(),
  subject: z.string().max(64).optional(),
  actorRole: z.string().max(20).optional(),
  q: z.string().trim().max(120).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  dir: z.enum(['asc', 'desc']).default('desc'),
});

/** Append-only audit trail with filters. Auditors have read-only access. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'audit:read');
  const q = parseQuery(req, Q);
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (q.from) createdAt.gte = new Date(q.from);
  if (q.to) createdAt.lte = new Date(q.to);
  const where = {
    ...(q.action ? { action: { startsWith: q.action } } : {}),
    ...(q.subject ? { subjectId: q.subject } : {}),
    ...(q.actorRole ? { actorRole: q.actorRole } : {}),
    ...(q.q ? { summary: { contains: q.q } } : {}),
    ...(Object.keys(createdAt).length ? { createdAt } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { seq: q.dir }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  return paged(rows, pageMeta(total, q.page, q.pageSize));
});
