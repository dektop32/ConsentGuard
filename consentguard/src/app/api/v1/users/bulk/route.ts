import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { notify } from '@/lib/consent-service';

const Body = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(100), action: z.enum(['suspend', 'activate', 'remind']) }).strict();

/** Bulk actions on the users table. "remind" sends an in-app consent reminder to each principal. */
export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'users:write');
  const body = await parseBody(req, Body);
  const users = await prisma.user.findMany({ where: { id: { in: body.ids }, role: 'USER', status: { not: 'ERASED' } }, select: { id: true, status: true } });
  let affected = 0;
  for (const u of users) {
    if (body.action === 'remind') {
      await notify(u.id, 'reminder', 'A quick consent check-in', 'Review your consent choices in the Consent Centre whenever suits you.');
      affected++;
      continue;
    }
    const status = body.action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    if (u.status === status) continue;
    await prisma.user.update({ where: { id: u.id }, data: { status } });
    await appendAudit({ action: status === 'SUSPENDED' ? 'user.suspended' : 'user.reactivated', actorId: p.id, actorRole: p.role, subjectId: u.id, summary: `Bulk ${body.action}` });
    affected++;
  }
  return ok({ affected, requested: body.ids.length });
});
