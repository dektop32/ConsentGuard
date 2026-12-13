import { z } from 'zod';
import { handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { publishPolicy } from '@/lib/consent-service';

type Ctx = { params: { id: string } };

/**
 * Publishes a draft. With forceReconsent=true, every principal's optional grants
 * move to PENDING and they see the re-consent modal on their next visit.
 */
export const POST = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'policies:write');
  const body = await parseBody(req, z.object({ forceReconsent: z.boolean().default(false) }).strict());
  const result = await publishPolicy(ctx.params.id, body.forceReconsent, { id: p.id, role: p.role, name: p.name });
  return ok(result);
});
