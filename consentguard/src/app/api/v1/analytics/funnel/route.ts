import { z } from 'zod';
import { handle, ok, parseQuery } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { funnel } from '@/lib/analytics';

const Q = z.object({ days: z.coerce.number().refine((d) => [30, 60, 90].includes(d), 'Use 30, 60 or 90.').default(30) });

export const GET = handle(async (req) => {
  await requireCapability(req, 'analytics:read');
  return ok(await funnel(parseQuery(req, Q).days));
});
