import { ok, handle, parseBody, ApiError } from '@/lib/http';
import { can } from '@/lib/constants';
import { requireUser } from '@/lib/auth';
import { BulkBody } from '@/lib/schemas-consent';
import { changeConsent } from '@/lib/consent-service';

/**
 * Applies several grant/withdraw actions in one call. Each item is processed
 * independently so one failure does not roll back the others; results report per item.
 */
export const POST = handle(async (req) => {
  const p = await requireUser(req);
  const body = await parseBody(req, BulkBody);
  const subjectId = body.userId ?? p.id;
  if (subjectId !== p.id && !can(p.role, 'users:write')) throw new ApiError(403, 'FORBIDDEN', 'Not allowed.');
  const results = [];
  for (const item of body.items) {
    try {
      const r = await changeConsent(subjectId, item.purposeId, item.action, { id: p.id, role: p.role, name: p.name });
      results.push({ purposeId: item.purposeId, ok: true, changed: r.changed, status: r.consent.status });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not update this purpose.';
      results.push({ purposeId: item.purposeId, ok: false, message });
    }
  }
  return ok({ results });
});
