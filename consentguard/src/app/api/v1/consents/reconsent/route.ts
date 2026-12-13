import { ok, handle } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { currentPolicyVersion, reconsentAll } from '@/lib/consent-service';

/** Re-confirms every purpose that needs it after a policy change (the re-consent modal's "Confirm" action). */
export const POST = handle(async (req) => {
  const p = await requireUser(req);
  const updated = await reconsentAll(p.id, { id: p.id, role: p.role, name: p.name });
  return ok({ updated, policyVersion: await currentPolicyVersion() });
});
