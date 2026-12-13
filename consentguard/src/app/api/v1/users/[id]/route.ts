import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { toUserDto } from '@/lib/users';
import { cityString, nameSchema } from '@/lib/schemas';
import { ROLES } from '@/lib/constants';
import { consentHealthScore } from '@/lib/consent-rules';
import { toPurposeDto } from '@/lib/purpose-dto';

type Ctx = { params: { id: string } };

/** Full detail drawer: profile, consent state per purpose, receipts, requests and the consent timeline. */
export const GET = handle(async (req, ctx: Ctx) => {
  await requireCapability(req, 'users:read');
  const user = await prisma.user.findUnique({ where: { id: ctx.params.id } });
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
  const [purposes, consents, receipts, requests, timeline] = await Promise.all([
    prisma.purpose.findMany({ orderBy: { position: 'asc' } }),
    prisma.consent.findMany({ where: { userId: user.id } }),
    prisma.receipt.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.dataRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } }),
    prisma.auditLog.findMany({ where: { subjectId: user.id }, orderBy: { seq: 'desc' }, take: 60 }),
  ]);
  const byPurpose = new Map(consents.map((c) => [c.purposeId, c]));
  const now = new Date();
  return ok({
    user: toUserDto(user),
    healthScore: consentHealthScore(purposes.map((p) => {
      const c = byPurpose.get(p.id);
      return { mandatory: p.mandatory, now, state: c ? { status: c.status as 'GRANTED' | 'PENDING' | 'WITHDRAWN', policyVersion: c.policyVersion, expiresAt: c.expiresAt } : null };
    })),
    consents: purposes.map((p) => ({ purpose: toPurposeDto(p), consent: byPurpose.get(p.id) ?? null })),
    receipts,
    requests,
    timeline: timeline.map((t) => ({ id: t.id, seq: t.seq, action: t.action, summary: t.summary, actorRole: t.actorRole, createdAt: t.createdAt, hash: t.hash })),
  });
});

const Patch = z
  .object({
    name: nameSchema.optional(),
    city: cityString.optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
    role: z.enum(ROLES).optional(),
  })
  .strict();

export const PATCH = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'users:write');
  const body = await parseBody(req, Patch);
  const target = await prisma.user.findUnique({ where: { id: ctx.params.id } });
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
  if (target.id === p.id && (body.status || body.role)) throw new ApiError(409, 'SELF_CHANGE', 'You cannot change your own status or role.');
  if (body.role && p.role !== 'ADMIN') throw new ApiError(403, 'FORBIDDEN', 'Only admins can change roles.');
  if (target.status === 'ERASED') throw new ApiError(409, 'ERASED', 'Erased accounts cannot be edited.');
  const updated = await prisma.user.update({ where: { id: target.id }, data: body });
  const action = body.status && body.status !== target.status ? (body.status === 'SUSPENDED' ? 'user.suspended' : 'user.reactivated') : body.role && body.role !== target.role ? 'user.role_changed' : 'user.updated';
  await appendAudit({ action, actorId: p.id, actorRole: p.role, subjectId: target.id, summary: `${action.replace('.', ' ')}`, payload: { fields: Object.keys(body) } });
  return ok(toUserDto(updated));
});
