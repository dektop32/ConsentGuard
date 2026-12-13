import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { appBaseUrl } from '@/lib/receipts';
import { assertSafeWebhookUrl, newWebhookSecret } from '@/lib/webhook-signing';
import { builtInReceiverUrl, safeParseArray } from '@/lib/webhooks';
import { WEBHOOK_EVENTS } from '@/lib/constants';

/** Webhook endpoints with delivery counts. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'webhooks:manage');
  const hooks = await prisma.webhook.findMany({ orderBy: { createdAt: 'asc' } });
  const counts = await prisma.webhookDelivery.groupBy({ by: ['webhookId', 'status'], _count: { _all: true } });
  return ok(
    hooks.map((h) => {
      const c = counts.filter((x) => x.webhookId === h.id);
      const n = (s: string) => c.find((x) => x.status === s)?._count._all ?? 0;
      return { id: h.id, name: h.name, url: h.url, events: safeParseArray(h.events), active: h.active, createdAt: h.createdAt, delivered: n('DELIVERED'), failed: n('FAILED'), pending: n('PENDING') };
    }),
  );
});

const Create = z
  .object({
    name: z.string().trim().min(3).max(60),
    url: z.string().trim().max(500),
    events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
  })
  .strict();

/** Creates an endpoint. The signing secret is returned once. */
export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'webhooks:manage');
  const body = await parseBody(req, Create);
  const origin = new URL(appBaseUrl()).origin;
  const isBuiltIn = body.url === 'builtin' || body.url === builtInReceiverUrl();
  try {
    if (!isBuiltIn) assertSafeWebhookUrl(body.url, origin);
  } catch (err) {
    throw new ApiError(422, 'INVALID_URL', err instanceof Error ? err.message : 'Invalid URL.');
  }
  const secret = newWebhookSecret();
  const hook = await prisma.webhook.create({ data: { name: body.name, url: isBuiltIn ? 'pending' : body.url, secret, events: JSON.stringify(body.events) } });
  if (isBuiltIn) await prisma.webhook.update({ where: { id: hook.id }, data: { url: `${builtInReceiverUrl()}?hook=${hook.id}` } });
  await appendAudit({ action: 'webhook.created', actorId: p.id, actorRole: p.role, summary: `Webhook created: ${body.name}`, payload: { webhookId: hook.id } });
  return ok({ id: hook.id, name: body.name, secret, events: body.events }, { status: 201 });
});
