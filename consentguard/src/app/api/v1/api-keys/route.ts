import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, ok, parseBody } from '@/lib/http';
import { generateApiKey, requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';

/** Lists API keys. Only prefixes are returned; full keys are shown once at creation. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'developer:manage');
  const rows = await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true, revokedAt: true } });
  return ok(rows);
});

export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'developer:manage');
  const body = await parseBody(req, z.object({ name: z.string().trim().min(3).max(60) }).strict());
  const key = generateApiKey();
  const row = await prisma.apiKey.create({ data: { name: body.name, prefix: key.prefix, keyHash: key.hash, createdById: p.id } });
  await appendAudit({ action: 'apikey.created', actorId: p.id, actorRole: p.role, summary: `API key created: ${body.name}`, payload: { keyId: row.id } });
  return ok({ id: row.id, name: row.name, prefix: row.prefix, key: key.raw, createdAt: row.createdAt }, { status: 201 });
});
