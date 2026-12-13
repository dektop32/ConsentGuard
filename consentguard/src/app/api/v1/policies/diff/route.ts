import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseQuery } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { diffLines, diffStats } from '@/lib/policy-diff';

const Q = z.object({ from: z.coerce.number().int().min(1), to: z.coerce.number().int().min(1) });

/** Side-by-side diff between two policy versions. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'policies:read');
  const q = parseQuery(req, Q);
  const [a, b] = await Promise.all([
    prisma.policyVersion.findUnique({ where: { version: q.from } }),
    prisma.policyVersion.findUnique({ where: { version: q.to } }),
  ]);
  if (!a || !b) throw new ApiError(404, 'NOT_FOUND', 'One of those versions does not exist.');
  const ops = diffLines(a.content, b.content);
  return ok({ from: { version: a.version, title: a.title }, to: { version: b.version, title: b.title }, ops, stats: diffStats(ops) });
});
