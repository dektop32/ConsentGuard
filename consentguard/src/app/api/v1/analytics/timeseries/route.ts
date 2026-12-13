import { z } from 'zod';
import { handle, ok, parseQuery } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { timeseries } from '@/lib/analytics';

const Q = z.object({ days: z.coerce.number().refine((d) => [30, 60, 90].includes(d), 'Use 30, 60 or 90.').default(30) });

export const GET = handle(async (req) => {
  await requireCapability(req, 'analytics:read');
  const q = parseQuery(req, Q);
  return ok(await timeseries(q.days));
});
