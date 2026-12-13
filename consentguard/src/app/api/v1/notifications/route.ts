import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, paged, parseQuery, pageMeta } from '@/lib/http';
import { requireUser } from '@/lib/auth';

const Q = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), unread: z.enum(['true', 'false']).optional() });

/** Notifications for the signed-in user, with an unread count. */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const q = parseQuery(req, Q);
  const where = { userId: p.id, ...(q.unread === 'true' ? { read: false } : {}) };
  const [total, rows, unread] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.notification.count({ where: { userId: p.id, read: false } }),
  ]);
  const res = paged(rows, pageMeta(total, q.page, q.pageSize));
  const body = (await res.json()) as Record<string, unknown>;
  return new Response(JSON.stringify({ ...body, unread }), { headers: { 'content-type': 'application/json' } });
});
