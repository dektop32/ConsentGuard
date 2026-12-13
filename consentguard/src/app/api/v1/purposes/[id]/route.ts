import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { toPurposeDto } from '@/lib/purpose-dto';
import { TONES } from '@/lib/constants';

type Ctx = { params: { id: string } };

export const GET = handle(async (req, ctx: Ctx) => {
  await requireCapability(req, 'purposes:read');
  const row = await prisma.purpose.findUnique({ where: { id: ctx.params.id } });
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Purpose not found.');
  const counts = await prisma.consent.groupBy({ by: ['status'], where: { purposeId: row.id }, _count: { _all: true } });
  return ok({ ...toPurposeDto(row), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) });
});

// Mandatory is intentionally not patchable: changing it would change the legal basis of existing consents.
const Patch = z
  .object({
    name: z.string().trim().min(3).max(80).optional(),
    description: z.string().trim().min(10).max(600).optional(),
    whyNeeded: z.string().trim().min(10).max(400).optional(),
    dataCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(12).optional(),
    retentionDays: z.number().int().min(1).max(3650).optional(),
    consentValidityDays: z.number().int().min(1).max(3650).optional(),
    active: z.boolean().optional(),
    icon: z.string().max(40).optional(),
    tone: z.enum(TONES).optional(),
  })
  .strict();

export const PATCH = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'purposes:write');
  const body = await parseBody(req, Patch);
  const existing = await prisma.purpose.findUnique({ where: { id: ctx.params.id } });
  if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Purpose not found.');
  if (existing.mandatory && body.active === false) {
    throw new ApiError(409, 'MANDATORY_PURPOSE', 'Essential purposes cannot be paused.');
  }
  const { dataCategories, ...rest } = body;
  const data = { ...rest, ...(dataCategories ? { dataCategories: JSON.stringify(dataCategories) } : {}) };
  const row = await prisma.purpose.update({ where: { id: existing.id }, data });
  const statusChanged = body.active !== undefined && body.active !== existing.active;
  await appendAudit({
    action: statusChanged ? (row.active ? 'purpose.activated' : 'purpose.deactivated') : 'purpose.updated',
    actorId: p.id,
    actorRole: p.role,
    purposeId: row.id,
    summary: statusChanged ? `${row.name} ${row.active ? 'activated' : 'deactivated'}` : `Purpose updated: ${row.name}`,
    payload: { fields: Object.keys(body) },
  });
  return ok(toPurposeDto(row));
});

export const DELETE = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'purposes:write');
  if (p.role !== 'ADMIN') throw new ApiError(403, 'FORBIDDEN', 'Only admins can delete purposes.');
  const existing = await prisma.purpose.findUnique({ where: { id: ctx.params.id } });
  if (!existing) throw new ApiError(404, 'NOT_FOUND', 'Purpose not found.');
  if (existing.mandatory) throw new ApiError(409, 'MANDATORY_PURPOSE', 'Essential purposes cannot be deleted.');
  const used = await prisma.consent.count({ where: { purposeId: existing.id } });
  if (used > 0) throw new ApiError(409, 'PURPOSE_IN_USE', 'This purpose has consent records. Deactivate it instead to keep the audit trail intact.');
  await prisma.purpose.delete({ where: { id: existing.id } });
  await appendAudit({ action: 'purpose.deleted', actorId: p.id, actorRole: p.role, summary: `Purpose deleted: ${existing.name}` });
  return ok({ deleted: true });
});
