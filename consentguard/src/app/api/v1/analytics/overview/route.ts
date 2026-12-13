import { handle, ok } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { overview } from '@/lib/analytics';

export const GET = handle(async (req) => {
  await requireCapability(req, 'analytics:read');
  return ok(await overview());
});
