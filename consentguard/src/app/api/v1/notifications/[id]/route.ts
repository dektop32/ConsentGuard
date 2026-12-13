import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireUser } from '@/lib/auth';

export const PATCH = handle(async (req, ctx: { params: { id: string } }) => {
  const p = await requireUser(req);
  const body = await parseBody(req, z.object({ read: z.boolean() }).strict());
  const n = await prisma.notification.findFirst({ where: { id: ctx.params.id, userId: p.id } });
  if (!n) throw new ApiError(404, 'NOT_FOUND', 'Notification not found.');
  return ok(await prisma.notification.update({ where: { id: n.id }, data: { read: body.read } }));
});
