import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, ok, parseBody, ApiError } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';

/** Drag-to-reorder: receives the full ordered list of purpose ids and renumbers positions. */
export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'purposes:write');
  const body = await parseBody(req, z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(100) }).strict());
  const existing = await prisma.purpose.findMany({ select: { id: true } });
  const known = new Set(existing.map((e) => e.id));
  if (body.ids.length !== existing.length || body.ids.some((id) => !known.has(id))) {
    throw new ApiError(422, 'INVALID_ORDER', 'The new order must include every purpose exactly once.');
  }
  await prisma.$transaction(body.ids.map((id, i) => prisma.purpose.update({ where: { id }, data: { position: i } })));
  await appendAudit({ action: 'purpose.reordered', actorId: p.id, actorRole: p.role, summary: 'Purpose display order changed', payload: { count: body.ids.length } });
  return ok({ reordered: body.ids.length });
});
