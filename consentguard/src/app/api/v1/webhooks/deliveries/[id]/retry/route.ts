import { prisma } from '@/lib/db';
import { ApiError, handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { attemptDelivery } from '@/lib/webhooks';

/** Manually retries one failed or pending delivery. */
export const POST = handle(async (req, ctx: { params: { id: string } }) => {
  await requireCapability(req, 'webhooks:manage');
  const d = await prisma.webhookDelivery.findUnique({ where: { id: ctx.params.id } });
  if (!d) throw new ApiError(404, 'NOT_FOUND', 'Delivery not found.');
  if (d.status === 'DELIVERED') throw new ApiError(409, 'ALREADY_DELIVERED', 'This delivery already succeeded.');
  await prisma.webhookDelivery.update({ where: { id: d.id }, data: { status: 'PENDING', nextAttemptAt: new Date() } });
  const status = await attemptDelivery(d.id);
  return ok({ status });
});
