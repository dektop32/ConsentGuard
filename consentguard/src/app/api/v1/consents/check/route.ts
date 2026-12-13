import { z } from 'zod';
import { ok, handle, parseQuery, parseBody, rateLimit } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { checkSubjectAccess } from '@/lib/consent-service';

const Q = z.object({ subject: z.string().min(1).max(254), purpose: z.string().min(1).max(64) });
const Body = Q.strict();

/**
 * Consent-check API for other services (authenticate with an API key).
 * Answers "may I process this subject's data for this purpose right now?"
 */
export const GET = handle(async (req) => {
  await requireCapability(req, 'consent:check');
  rateLimit(req, 'consent-check', 600);
  const q = parseQuery(req, Q);
  return ok(await checkSubjectAccess(q.subject, q.purpose));
});

export const POST = handle(async (req) => {
  await requireCapability(req, 'consent:check');
  rateLimit(req, 'consent-check', 600);
  const b = await parseBody(req, Body);
  return ok(await checkSubjectAccess(b.subject, b.purpose));
});
