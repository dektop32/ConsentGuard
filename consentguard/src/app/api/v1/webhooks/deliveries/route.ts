import { handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { processDueDeliveries } from '@/lib/webhooks';

/** Runs the retry queue now (also invoked by the maintenance job). */
export const POST = handle(async (req) => {
  await requireCapability(req, 'webhooks:manage');
  return ok({ processed: await processDueDeliveries() });
});
