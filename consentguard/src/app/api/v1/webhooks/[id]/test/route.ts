import { prisma } from '@/lib/db';
import { ApiError, handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { attemptDelivery } from '@/lib/webhooks';

type Ctx = { params: { id: string } };

/** Sends a signed test event right now and reports the receiver's response. */
export const POST = handle(async (req, ctx: Ctx) => {
  await requireCapability(req, 'webhooks:manage');
  const hook = await prisma.webhook.findUnique({ where: { id: ctx.params.id } });
  if (!hook) throw new ApiError(404, 'NOT_FOUND', 'Webhook not found.');
  const body = JSON.stringify({ id: `evt_test_${Date.now()}`, event: 'webhook.test', createdAt: new Date().toISOString(), data: { message: 'This is a test event from ConsentGuard.' } });
  const delivery = await prisma.webhookDelivery.create({ data: { webhookId: hook.id, event: 'webhook.test', payload: body, status: 'PENDING', nextAttemptAt: new Date() } });
  const status = await attemptDelivery(delivery.id);
  const row = await prisma.webhookDelivery.findUniqueOrThrow({ where: { id: delivery.id } });
  return ok({ status, delivery: row });
});
