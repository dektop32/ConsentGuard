import { prisma } from '@/lib/db';
import { ok, handle, parseQuery } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { ApiError } from '@/lib/http';
import { can } from '@/lib/constants';
import { z } from 'zod';
import { currentPolicyVersion, healthScoreFor } from '@/lib/consent-service';
import { toPurposeDto } from '@/lib/purpose-dto';

const Q = z.object({ userId: z.string().optional() });

/**
 * Consent centre data: every active purpose merged with the subject's consent state.
 * Data principals see their own; compliance roles can pass ?userId=.
 */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const q = parseQuery(req, Q);
  const subjectId = q.userId && q.userId !== p.id ? q.userId : p.id;
  if (subjectId !== p.id && !can(p.role, 'users:read')) throw new ApiError(403, 'FORBIDDEN', 'Not allowed.');

  const includeInactive = subjectId !== p.id;
  const [purposes, consents, policyVersion] = await Promise.all([
    prisma.purpose.findMany({ where: includeInactive ? {} : { active: true }, orderBy: { position: 'asc' } }),
    prisma.consent.findMany({ where: { userId: subjectId } }),
    currentPolicyVersion(),
  ]);
  const byPurpose = new Map(consents.map((c) => [c.purposeId, c]));
  const now = new Date();
  return ok({
    policyVersion,
    healthScore: await healthScoreFor(subjectId, now),
    items: purposes.map((pu) => {
      const c = byPurpose.get(pu.id);
      return {
        ...toPurposeDto(pu),
        consent: c
          ? { status: c.status, policyVersion: c.policyVersion, grantedAt: c.grantedAt, withdrawnAt: c.withdrawnAt, expiresAt: c.expiresAt }
          : { status: pu.mandatory ? 'GRANTED' : 'PENDING', policyVersion, grantedAt: null, withdrawnAt: null, expiresAt: null },
        needsReconsent: !!c && c.status === 'PENDING' && !pu.mandatory,
      };
    }),
  });
});
