import { z } from 'zod';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { eraseUser } from '@/lib/erasure';

const Body = z.object({ confirm: z.literal('DELETE MY DATA') }).strict();

/** Erasure right: the data principal deletes their own account after typed confirmation. */
export const POST = handle(async (req) => {
  const p = await requireUser(req);
  const parsed = await parseBody(req, Body).catch(() => {
    throw new ApiError(422, 'CONFIRMATION_REQUIRED', 'Type DELETE MY DATA exactly to confirm.');
  });
  void parsed;
  await eraseUser(p.id, { id: p.id, role: p.role });
  return ok({ erased: true });
});
