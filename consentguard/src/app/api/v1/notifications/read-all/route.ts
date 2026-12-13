import { prisma } from '@/lib/db';
import { handle, ok } from '@/lib/http';
import { requireUser } from '@/lib/auth';

export const POST = handle(async (req) => {
  const p = await requireUser(req);
  const r = await prisma.notification.updateMany({ where: { userId: p.id, read: false }, data: { read: true } });
  return ok({ updated: r.count });
});
