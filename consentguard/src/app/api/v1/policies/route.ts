import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, ok, parseBody } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';

/** Policy version timeline, newest first. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'policies:read');
  const rows = await prisma.policyVersion.findMany({ orderBy: { version: 'desc' } });
  return ok(rows.map((r) => ({ ...r, contentPreview: r.content.slice(0, 180) })));
});

const Create = z.object({ title: z.string().trim().min(4).max(120), content: z.string().trim().min(20).max(20000) }).strict();

/** Creates a new DRAFT version. Drafts are editable; publishing makes them immutable. */
export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'policies:write');
  const body = await parseBody(req, Create);
  const last = await prisma.policyVersion.findFirst({ orderBy: { version: 'desc' }, select: { version: true } });
  const row = await prisma.policyVersion.create({
    data: { version: (last?.version ?? 0) + 1, title: body.title, content: body.content, status: 'DRAFT', createdBy: p.name || p.id },
  });
  await appendAudit({ action: 'policy.drafted', actorId: p.id, actorRole: p.role, summary: `Draft policy v${row.version} created` });
  return ok(row, { status: 201 });
});
