import { ok, handle, parseBody, rateLimit } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { ConsentActionBody } from '@/lib/schemas-consent';
import { changeConsent } from '@/lib/consent-service';

/** Grants a purpose for the signed-in data principal. Idempotent: repeating a grant is a no-op. */
export const POST = handle(async (req) => {
  const p = await requireUser(req);
  rateLimit(req, 'consent-write', 120);
  const body = await parseBody(req, ConsentActionBody);
  const result = await changeConsent(p.id, body.purposeId, 'grant', { id: p.id, role: p.role, name: p.name });
  return ok(result);
});
