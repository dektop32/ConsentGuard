import { handle, ok, ApiError } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { eraseUser } from '@/lib/erasure';

type Ctx = { params: { id: string } };

/** Admin-initiated erasure (e.g. on a verified request or court order). Irreversible. */
export const POST = handle(async (req, ctx: Ctx) => {
  const p = await requireCapability(req, 'users:erase');
  if (ctx.params.id === p.id) throw new ApiError(409, 'SELF_ERASE', 'Use your own account settings to erase your data.');
  await eraseUser(ctx.params.id, { id: p.id, role: p.role });
  return ok({ erased: true });
});
