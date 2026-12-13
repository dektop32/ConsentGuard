import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, paged, parseQuery, pageMeta } from '@/lib/http';
import { requireCapability } from '@/lib/auth';

const Q = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), status: z.enum(['PENDING', 'DELIVERED', 'FAILED']).optional() });

/** Delivery log for one endpoint, newest first. */
export const GET = handle(async (req, ctx: { params: { id: string } }) => {
  await requireCapability(req, 'webhooks:manage');
  const q = parseQuery(req, Q);
  const where = { webhookId: ctx.params.id, ...(q.status ? { status: q.status } : {}) };
  const [total, rows] = await Promise.all([
    prisma.webhookDelivery.count({ where }),
    prisma.webhookDelivery.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  return paged(rows, pageMeta(total, q.page, q.pageSize));
});
