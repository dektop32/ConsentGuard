import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ok, handle, parseBody } from '@/lib/http';
import { requireUser } from '@/lib/auth';

const Body = z.object({ type: z.enum(['ACCESS', 'CORRECTION', 'EXPORT']), note: z.string().trim().max(300).default('') }).strict();

/** Tracks data-rights requests raised by the data principal (access, correction, export). */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const rows = await prisma.dataRequest.findMany({ where: { userId: p.id }, orderBy: { createdAt: 'desc' } });
  return ok(rows);
});

export const POST = handle(async (req) => {
  const p = await requireUser(req);
  const body = await parseBody(req, Body);
  const row = await prisma.dataRequest.create({ data: { userId: p.id, type: body.type, note: body.note, status: 'OPEN' } });
  const { appendAudit } = await import('@/lib/audit');
  await appendAudit({ action: 'datarequest.created', actorId: p.id, actorRole: p.role, subjectId: p.id, summary: `${body.type} request opened` });
  return ok(row, { status: 201 });
});
