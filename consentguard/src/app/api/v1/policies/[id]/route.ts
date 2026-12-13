import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';

type Ctx = { params: { id: string } };

export const GET = handle(async (req, ctx: Ctx) => {
  await requireCapability(req, 'policies:read');
  const row = await prisma.policyVersion.findUnique({ where: { id: ctx.params.id } });
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Policy not found.');
  return ok(row);
});

/** Only drafts can be edited. Published versions are part of the legal record. */
export const PATCH = handle(async (req, ctx: Ctx) => {
  await requireCapability(req, 'policies:write');
  const body = await parseBody(req, z.object({ title: z.string().trim().min(4).max(120).optional(), content: z.string().trim().min(20).max(20000).optional() }).strict());
  const row = await prisma.policyVersion.findUnique({ where: { id: ctx.params.id } });
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Policy not found.');
  if (row.status !== 'DRAFT') throw new ApiError(409, 'NOT_A_DRAFT', 'Published policies are locked. Create a new draft to make changes.');
  return ok(await prisma.policyVersion.update({ where: { id: row.id }, data: body }));
});
