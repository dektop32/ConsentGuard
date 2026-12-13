import { randomBytes } from 'crypto';
import { prisma } from './db';
import { appendAudit } from './audit';
import { ApiError } from './http';
import { dispatchEvent } from './webhooks';
import { hashPassword } from './auth';

/**
 * Erasure (DPDP right to erasure). We do not hard-delete the account row, because
 * receipts and audit entries reference it. Instead the row becomes an anonymised
 * tombstone: PII is removed, the password is replaced with a random secret, and
 * consents, notifications and sessions are deleted. Audit entries and receipts keep
 * only the pseudonymous id, so the hash chain stays intact and verifiable.
 */
export async function eraseUser(userId: string, actor: { id: string; role: string }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'No such account.');
  if (user.status === 'ERASED') throw new ApiError(409, 'ALREADY_ERASED', 'This account has already been erased.');

  const junkPassword = await hashPassword(randomBytes(24).toString('hex'));
  await prisma.$transaction([
    prisma.consent.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { userId } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
    prisma.dataRequest.updateMany({ where: { userId, status: { not: 'COMPLETED' } }, data: { status: 'COMPLETED', completedAt: new Date(), note: 'Closed by erasure' } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        name: 'Erased principal',
        email: `erased+${userId.slice(-8)}@tombstone.invalid`,
        phone: '',
        city: '',
        passwordHash: junkPassword,
        status: 'ERASED',
        erasedAt: new Date(),
        failedLogins: 0,
        lockedUntil: null,
      },
    }),
  ]);

  await appendAudit({
    action: 'user.erased',
    actorId: actor.id,
    actorRole: actor.role,
    subjectId: userId,
    summary: 'Personal data erased; audit entries retained in anonymised form',
  });
  void dispatchEvent('user.erased', { subjectId: userId });
}
