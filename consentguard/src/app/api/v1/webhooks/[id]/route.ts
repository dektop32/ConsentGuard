import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { WEBHOOK_EVENTS } from '@/lib/constants';

type Ctx = { params: { id: string } };

export const PATCH = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'webhooks:manage');
  const body = await parseBody(req, z.object({ name: z.string().trim().min(3).max(60).optional(), active: z.boolean().optional(), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).optional() }).strict());
  const hook = await prisma.webhook.findUnique({ where: { id: ctx.params.id } });
  if (!hook) throw new ApiError(404, 'NOT_FOUND', 'Webhook not found.');
  const { events, ...rest } = body;
  const row = await prisma.webhook.update({ where: { id: hook.id }, data: { ...rest, ...(events ? { events: JSON.stringify(events) } : {}) } });
  await appendAudit({ action: 'webhook.updated', actorId: p.id, actorRole: p.role, summary: `Webhook updated: ${row.name}` });
  return ok({ id: row.id, name: row.name, active: row.active });
});

export const DELETE = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'webhooks:manage');
  const hook = await prisma.webhook.findUnique({ where: { id: ctx.params.id } });
  if (!hook) throw new ApiError(404, 'NOT_FOUND', 'Webhook not found.');
  await prisma.webhook.delete({ where: { id: hook.id } });
  await appendAudit({ action: 'webhook.deleted', actorId: p.id, actorRole: p.role, summary: `Webhook deleted: ${hook.name}` });
  return ok({ deleted: true });
});

