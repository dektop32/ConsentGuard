import { ok, handle, parseBody, rateLimit } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { ConsentActionBody } from '@/lib/schemas-consent';
import { changeConsent } from '@/lib/consent-service';

/** Withdraws a purpose. Mandatory purposes are refused with a 409 explaining why. */
export const POST = handle(async (req) => {
  const p = await requireUser(req);
  rateLimit(req, 'consent-write', 120);
  const body = await parseBody(req, ConsentActionBody);
  const result = await changeConsent(p.id, body.purposeId, 'withdraw', { id: p.id, role: p.role, name: p.name });
  return ok(result);
});
