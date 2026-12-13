import { handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { runConsentMaintenance } from '@/lib/consent-service';
import { processDueDeliveries } from '@/lib/webhooks';

/** Scheduled job endpoint: expiry sweep, expiry reminders and webhook retries. Safe to call repeatedly. */
export const POST = handle(async (req) => {
  await requireCapability(req, 'users:write');
  const consent = await runConsentMaintenance();
  const webhooks = await processDueDeliveries();
  return ok({ ...consent, webhookRetries: webhooks, ranAt: new Date().toISOString() });
});
