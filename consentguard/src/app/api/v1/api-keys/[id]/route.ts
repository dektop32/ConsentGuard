import { prisma } from '@/lib/db';
import { ApiError, handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';

type Ctx = { params: { id: string } };

/** Revokes an API key. Revocation is permanent and recorded in the audit chain. */
export const DELETE = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'developer:manage');
  const row = await prisma.apiKey.findUnique({ where: { id: ctx.params.id } });
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'That API key does not exist.');
  if (row.revokedAt) throw new ApiError(409, 'ALREADY_REVOKED', 'This key was already revoked.');
  const updated = await prisma.apiKey.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  await appendAudit({ action: 'apikey.revoked', actorId: p.id, actorRole: p.role, summary: `API key ${row.prefix}… revoked`, payload: { keyId: row.id } });
  return ok({ id: updated.id, revokedAt: updated.revokedAt });
});
