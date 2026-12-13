import { prisma } from '@/lib/db';
import { ok, handle } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { toUserDto } from '@/lib/users';
import { healthScoreFor } from '@/lib/consent-service';
import { ROLE_LABELS } from '@/lib/constants';

/** Current session: profile, unread notification count and consent health (data principals). */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const [user, unread, pendingReconsent] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: p.id } }),
    prisma.notification.count({ where: { userId: p.id, read: false } }),
    prisma.consent.count({ where: { userId: p.id, status: 'PENDING' } }),
  ]);
  const policyVersion = (await prisma.policyVersion.findFirst({ where: { status: 'PUBLISHED' }, orderBy: { version: 'desc' } }))?.version ?? 1;
  const outdated = await prisma.consent.count({ where: { userId: p.id, policyVersion: { lt: policyVersion }, status: 'GRANTED' } });
  return ok({
    user: toUserDto(user),
    roleLabel: ROLE_LABELS[user.role] ?? user.role,
    unreadNotifications: unread,
    healthScore: user.role === 'USER' ? await healthScoreFor(p.id) : null,
    reconsentRequired: pendingReconsent > 0 || outdated > 0,
    pendingCount: pendingReconsent,
    policyVersion,
  });
});
